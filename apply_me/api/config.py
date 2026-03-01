import json

import frappe


@frappe.whitelist(allow_guest=True)
def get_config():
    token = frappe.form_dict.get("token") or frappe.request.headers.get("X-Apply-Token")
    if not token:
        frappe.throw("Missing token", frappe.AuthenticationError)

    results = frappe.get_all(
        "Job Application",
        filters={"token": token},
        fields=["name", "slug", "status", "company_name", "role_title",
                "question_sets", "max_messages", "resume_url"],
        limit=1,
        ignore_permissions=True
    )
    instance = results[0] if results else None

    if not instance:
        frappe.throw("Invalid token", frappe.AuthenticationError)

    settings = frappe.get_single("Apply Me Settings")

    # Opening chips — stage_0 from question_sets, or sensible defaults
    DEFAULT_OPENING_CHIPS = [
        {"text": "Walk me through your most recent work", "icon": "💼"},
        {"text": "What makes you a fit for this role?",   "icon": "✨"},
        {"text": "What's your standout project?",         "icon": "🏆"},
    ]
    try:
        question_sets = json.loads(instance.question_sets or "{}")
        opening_chips = question_sets.get("stage_0") or DEFAULT_OPENING_CHIPS
    except (json.JSONDecodeError, TypeError):
        opening_chips = DEFAULT_OPENING_CHIPS

    your_name = settings.your_name or "Madan"
    greeting = (
        f"Hi! I'm {your_name}'s AI — here to answer your questions about "
        f"their fit for the {instance.role_title} role at {instance.company_name}. "
        f"What would you like to know?"
    )

    return {
        "yourName": your_name,
        "yourCurrentTitle":   settings.your_current_title or "",
        "yourCurrentCompany": settings.your_current_company or "",
        "roleTitle": instance.role_title,
        "companyName": instance.company_name,
        "greeting": greeting,
        "openingChips": opening_chips,
        "maxMessages": instance.max_messages or 20,
        "calendarLink": settings.calendar_link or "",
        "resumeUrl": frappe.utils.get_url(instance.resume_url) if instance.resume_url else "",
        "isActive": instance.status == "Active"
    }
