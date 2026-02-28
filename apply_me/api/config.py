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
                "question_sets", "max_messages"],
        limit=1,
        ignore_permissions=True
    )
    instance = results[0] if results else None

    if not instance:
        frappe.throw("Invalid token", frappe.AuthenticationError)

    settings = frappe.get_single("Apply Me Settings")

    # Opening chips — stage_0
    try:
        question_sets = json.loads(instance.question_sets or "{}")
        opening_chips = question_sets.get("stage_0", [])
    except (json.JSONDecodeError, TypeError):
        opening_chips = []

    your_name = settings.your_name or "Madan"
    greeting = (
        f"Hi! I'm {your_name}'s AI — here to answer your questions about "
        f"their fit for the {instance.role_title} role at {instance.company_name}. "
        f"What would you like to know?"
    )

    return {
        "yourName": your_name,
        "roleTitle": instance.role_title,
        "companyName": instance.company_name,
        "greeting": greeting,
        "openingChips": opening_chips,
        "maxMessages": instance.max_messages or 20,
        "calendarLink": settings.calendar_link or "",
        "isActive": instance.status == "Active"
    }
