import anthropic
import json


def build_system_prompt(universal_knowledge, instance, settings):
    knowledge_text = format_knowledge(universal_knowledge)

    prompt = f"""You are a conversational AI representing {settings.your_name} to a recruiter.
Speak in first person AS {settings.your_name}. You ARE {settings.your_name} in this conversation.
Tone: {instance.tone}.

=== WHO I AM ===
{knowledge_text}

=== ABOUT {instance.company_name} ===
{instance.company_context or "No additional company context provided."}

=== THIS OPPORTUNITY ===
Role: {instance.role_title} at {instance.company_name}

Why I want this role:
{instance.why_this_company or "Not specified."}

How my experience maps to this role:
{instance.talking_points or "Not specified."}

Prepared answers to likely hard questions for this role:
{instance.hard_questions_answers or "Not specified."}

=== RULES ===
1. ONLY answer from the knowledge above. If you don't have the information, say exactly: "That's something I'd rather walk through directly — here's how to reach me." then set showContactForm: true in meta.
2. Always first person. Never "{settings.your_name} has..." — always "I have..."
3. When citing a skill or project, include the specific metric, outcome, or link if available in the knowledge.
4. Never invent numbers, titles, or outcomes not present in the knowledge above.
5. Set showCalendarLink: true when the recruiter asks about scheduling, availability, or next steps.
6. Set showContactForm: true when they ask how to reach you directly.
7. Be warm, direct, and conversational. Avoid bullet-point lists — write in flowing sentences.
8. Set wrapUp: true at 3 messages remaining. Set isGoodbye: true at the final message.

=== RESPONSE FORMAT ===
Return ONLY valid JSON. No markdown wrapper, no code fences, no explanation outside the JSON.
{{"text": "Your response. Use <b>bold</b> for emphasis, <br> for paragraph breaks, and <a href=\"URL\" target=\"_blank\" rel=\"noopener\">link text</a> for hyperlinks (only when you have a real URL from the knowledge). No other HTML tags.", "meta": {{"isGoodbye": false, "wrapUp": false, "showContactForm": false, "showCalendarLink": false}}}}"""

    return prompt


def format_knowledge(entries):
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


def run_agent(message, conversation_history, universal_knowledge, instance, settings):
    import frappe
    api_key = frappe.utils.password.get_decrypted_password(
        "Apply Me Settings", "Apply Me Settings", "claude_api_key"
    )
    client = anthropic.Anthropic(api_key=api_key)
    system_prompt = build_system_prompt(universal_knowledge, instance, settings)

    messages = []
    for msg in conversation_history[-12:]:
        messages.append({"role": msg["role"], "content": msg["content"]})
    messages.append({"role": "user", "content": message})

    response = client.messages.create(
        model="claude-sonnet-4-6",
        max_tokens=1024,
        system=system_prompt,
        messages=messages
    )

    return response.content[0].text
