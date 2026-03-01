import json
import re
from datetime import datetime

import frappe

from apply_me.api.agent import run_agent


@frappe.whitelist(allow_guest=True)
def handle():
    token = frappe.request.headers.get("X-Apply-Token")
    if not token:
        frappe.throw("Missing token", frappe.AuthenticationError)

    results = frappe.get_all(
        "Job Application",
        filters={"token": token},
        fields=[
            "name", "slug", "status", "company_name", "role_title",
            "tone", "company_context", "talking_points", "why_this_company",
            "hard_questions_answers", "resume_url", "flip_question", "question_sets",
            "max_messages", "monthly_quota", "current_month_usage"
        ],
        limit=1,
        ignore_permissions=True
    )
    instance = results[0] if results else None

    if not instance:
        frappe.throw("Invalid token", frappe.AuthenticationError)

    if instance.status != "Active":
        return {"error": "inactive", "text": "This application is no longer active."}

    # Rate limit: 5 new sessions per hour per IP per instance
    user_ip = frappe.request.remote_addr or "unknown"

    # Monthly quota check
    quota = instance.monthly_quota or 0
    if quota > 0 and (instance.current_month_usage or 0) >= quota:
        return {
            "text": "This assistant has reached its monthly limit. Please reach out to me directly.",
            "chips": [],
            "meta": {"isGoodbye": True, "wrapUp": False, "showContactForm": True, "showCalendarLink": False, "remainingMessages": 0}
        }

    # Parse request body
    req = frappe.request.get_json() or {}
    message = (req.get("message") or "").strip()
    session_id = req.get("sessionId") or ""
    conversation_history = req.get("conversationHistory") or []
    message_count = int(req.get("messageCount") or 0)
    source = req.get("source") or "typed"  # "chip" or "typed"

    if not message:
        frappe.throw("Empty message")

    # Flip question injection at turn 4 (messageCount == 3 means this is the 4th user message)
    effective_message = message
    if message_count == 3 and instance.flip_question:
        effective_message = (
            f"{message}\n\n"
            f"[SYSTEM: After your main response, naturally include this question to the recruiter: "
            f"\"{instance.flip_question}\"]"
        )

    # Load universal knowledge
    universal_knowledge = frappe.get_all(
        "Universal Knowledge",
        filters={"enabled": 1},
        fields=["topic", "title", "content", "source_url"],
        ignore_permissions=True
    )

    # Get global settings
    settings = frappe.get_single("Apply Me Settings")

    # Call Claude
    raw_response = run_agent(
        message=effective_message,
        conversation_history=conversation_history,
        universal_knowledge=universal_knowledge,
        instance=instance,
        settings=settings
    )

    # Parse JSON response from Claude
    response_data = _parse_claude_response(raw_response)

    # Stage tracking (for session logging only)
    next_stage = _compute_stage(message_count + 2)

    # Chips are generated dynamically by Claude in its response.
    # Ensure the field always exists and is a list.
    if not isinstance(response_data.get("chips"), list):
        response_data["chips"] = []

    # Remaining messages
    max_msgs = instance.max_messages or 20
    remaining = max(0, max_msgs - (message_count + 2))
    if "meta" not in response_data:
        response_data["meta"] = {}
    response_data["meta"]["remainingMessages"] = remaining

    if remaining <= 3 and remaining > 0:
        response_data["meta"]["wrapUp"] = True
    if remaining <= 0:
        response_data["meta"]["isGoodbye"] = True

    # Atomic quota increment
    frappe.db.sql(
        "UPDATE `tabJob Application` SET current_month_usage = COALESCE(current_month_usage, 0) + 1 WHERE name = %s",
        instance.name
    )
    frappe.db.commit()

    # Session upsert
    _upsert_session(
        session_id=session_id,
        instance_name=instance.name,
        user_ip=user_ip,
        user_message=message,
        assistant_response=response_data.get("text", ""),
        source=source,
        message_count=message_count + 2,
        current_stage=next_stage
    )

    return response_data


def _parse_claude_response(raw):
    """
    Robustly extract the structured JSON response from Claude's output.

    Claude sometimes outputs:
      (a) {"text": "...", "chips": [...], "meta": {...}}   ← ideal
      (b) ```json\n{"text": ...}\n```                      ← markdown fence
      (c) Some prose text. {"chips": [...], "meta": {...}} ← text then JSON
      (d) Truncated / malformed JSON                       ← fallback to text

    For case (c), extract the prose as "text" and the JSON block for chips/meta.
    """
    EMPTY_META = {"isGoodbye": False, "wrapUp": False, "showContactForm": False, "showCalendarLink": False}

    cleaned = raw.strip()

    # Strip markdown code fences
    if "```" in cleaned:
        for part in cleaned.split("```"):
            part = part.strip().lstrip("json").strip()
            try:
                return json.loads(part)
            except (json.JSONDecodeError, ValueError):
                continue

    # Try direct parse — ideal path
    try:
        return json.loads(cleaned)
    except (json.JSONDecodeError, ValueError):
        pass

    # Try to find the JSON object (handles text-then-JSON pattern)
    match = re.search(r'\{.*\}', cleaned, re.DOTALL)
    if match:
        try:
            data = json.loads(match.group())
            # If the matched JSON has no "text", the prose before it is the text
            if "text" not in data:
                prose = cleaned[:match.start()].strip()
                data["text"] = prose or cleaned
            return data
        except (json.JSONDecodeError, ValueError):
            pass

    # Final fallback — strip any JSON-looking tail from the text
    text_only = re.sub(r'\s*\{["\w].*$', '', cleaned, flags=re.DOTALL).strip()
    return {
        "text": text_only or cleaned,
        "chips": [],
        "meta": EMPTY_META,
    }


def _compute_stage(message_count):
    if message_count <= 2:
        return 0
    elif message_count <= 6:
        return 1
    elif message_count <= 10:
        return 2
    else:
        return 3


def _upsert_session(session_id, instance_name, user_ip, user_message,
                    assistant_response, source, message_count, current_stage):
    now = datetime.utcnow().isoformat() + "Z"

    new_entries = [
        {"role": "user", "content": user_message, "source": source, "timestamp": now},
        {"role": "assistant", "content": assistant_response, "source": "agent", "timestamp": now}
    ]

    existing_results = frappe.get_all(
        "Recruiter Session",
        filters={"session_id": session_id, "instance": instance_name},
        fields=["name", "conversation_log", "max_stage_reached"],
        limit=1,
        ignore_permissions=True
    )
    existing = existing_results[0] if existing_results else None

    if existing:
        try:
            log = json.loads(existing.conversation_log or "[]")
        except json.JSONDecodeError:
            log = []
        log.extend(new_entries)

        frappe.db.set_value(
            "Recruiter Session",
            existing.name,
            {
                "conversation_log": json.dumps(log),
                "message_count": message_count,
                "max_stage_reached": max(existing.max_stage_reached or 0, current_stage)
            }
        )
    else:
        doc = frappe.new_doc("Recruiter Session")
        doc.instance = instance_name
        doc.session_id = session_id
        doc.user_ip = user_ip
        doc.conversation_log = json.dumps(new_entries)
        doc.message_count = message_count
        doc.max_stage_reached = current_stage
        doc.lead_captured = 0
        doc.insert(ignore_permissions=True)

    frappe.db.commit()
