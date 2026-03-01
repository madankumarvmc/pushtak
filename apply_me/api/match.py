import json

import frappe


@frappe.whitelist(allow_guest=True)
def generate():
    token = frappe.form_dict.get("token") or frappe.request.headers.get("X-Apply-Token")
    if not token:
        frappe.throw("Missing token", frappe.AuthenticationError)

    results = frappe.get_all(
        "Job Application",
        filters={"token": token},
        fields=[
            "name", "status", "company_name", "role_title",
            "jd_text", "talking_points", "why_this_company",
            "hard_questions_answers", "company_context"
        ],
        limit=1,
        ignore_permissions=True
    )
    instance = results[0] if results else None

    if not instance:
        frappe.throw("Invalid token", frappe.AuthenticationError)

    if instance.status != "Active":
        frappe.throw("This application is not active", frappe.PermissionError)

    # Load universal knowledge
    knowledge_entries = frappe.get_all(
        "Universal Knowledge",
        filters={"enabled": 1},
        fields=["topic", "title", "content", "source_url"],
        ignore_permissions=True
    )

    settings = frappe.get_single("Apply Me Settings")
    your_name = settings.your_name or "Madan"

    # Format knowledge for the prompt
    knowledge_text = _format_knowledge(knowledge_entries)

    prompt = f"""You are analyzing how well {your_name}'s profile matches a specific job description.

=== CANDIDATE PROFILE ===
{knowledge_text}

=== JD-SPECIFIC CONTEXT ===
Role: {instance.role_title} at {instance.company_name}

Why {your_name} wants this role:
{instance.why_this_company or "Not specified."}

How experience maps to the role:
{instance.talking_points or "Not specified."}

Company context:
{instance.company_context or "Not specified."}

=== JOB DESCRIPTION ===
{instance.jd_text or "Not provided."}

=== INSTRUCTIONS ===
Generate a structured fit analysis. Be honest — acknowledge genuine gaps, don't over-sell.
For each dimension, base your assessment ONLY on facts in the profile above.

Return ONLY valid JSON in this exact structure:
{{
  "headline": "One punchy sentence summarising the fit (max 15 words)",
  "summary": "2-3 sentence overall fit paragraph — honest, evidence-based",
  "sections": [
    {{
      "label": "Dimension name (e.g. Program Leadership, AI Domain Knowledge)",
      "status": "strong",
      "evidence": "1-2 sentences citing specific experience, metrics, or projects from the profile"
    }}
  ],
  "gap": "1 sentence naming the clearest genuine gap, or null if none",
  "bottom_line": "One direct sentence — is this a strong fit, a good fit with caveats, or a stretch?"
}}

Status values: "strong" | "moderate" | "gap"
Include 4-6 sections covering the key JD requirements.
Use "strong" sparingly — only when the evidence is clear and directly relevant.
"""

    import anthropic
    api_key = frappe.utils.password.get_decrypted_password(
        "Apply Me Settings", "Apply Me Settings", "claude_api_key"
    )
    client = anthropic.Anthropic(api_key=api_key)

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1200,
        messages=[{"role": "user", "content": prompt}]
    )

    raw = response.content[0].text.strip()

    # Strip markdown fences if present
    if "```" in raw:
        for part in raw.split("```"):
            part = part.strip().lstrip("json").strip()
            try:
                return json.loads(part)
            except (json.JSONDecodeError, ValueError):
                continue

    try:
        return json.loads(raw)
    except (json.JSONDecodeError, ValueError):
        import re
        match = re.search(r'\{.*\}', raw, re.DOTALL)
        if match:
            try:
                return json.loads(match.group())
            except (json.JSONDecodeError, ValueError):
                pass

    frappe.throw("Failed to generate fit summary. Please try again.")


def _format_knowledge(entries):
    if not entries:
        return "No knowledge entries loaded."

    grouped = {}
    for entry in entries:
        topic = entry.get("topic", "Other")
        if topic not in grouped:
            grouped[topic] = []
        grouped[topic].append(entry)

    lines = []
    for topic, items in grouped.items():
        lines.append(f"[{topic.upper()}]")
        for item in items:
            lines.append(f"  {item['title']}")
            lines.append(f"  {item['content']}")
            if item.get("source_url"):
                lines.append(f"  Reference: {item['source_url']}")
            lines.append("")

    return "\n".join(lines)
