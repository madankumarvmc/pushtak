import frappe


@frappe.whitelist(allow_guest=True)
def capture():
    token = frappe.request.headers.get("X-Apply-Token")
    if not token:
        frappe.throw("Missing token", frappe.AuthenticationError)

    results = frappe.get_all(
        "Job Application",
        filters={"token": token},
        fields=["name", "company_name", "role_title"],
        limit=1,
        ignore_permissions=True
    )
    instance = results[0] if results else None

    if not instance:
        frappe.throw("Invalid token", frappe.AuthenticationError)

    req = frappe.request.get_json() or {}
    recruiter_name = (req.get("name") or "").strip()
    recruiter_email = (req.get("email") or "").strip()
    recruiter_message = (req.get("message") or "").strip()
    session_id = req.get("sessionId") or ""

    if not recruiter_email:
        frappe.throw("Email is required")

    # Create lead record
    lead = frappe.new_doc("Recruiter Lead")
    lead.instance = instance.name
    lead.company_name = instance.company_name
    lead.role_title = instance.role_title
    lead.recruiter_name = recruiter_name
    lead.recruiter_email = recruiter_email
    lead.recruiter_message = recruiter_message
    lead.session_id = session_id
    lead.notified = 0
    lead.insert(ignore_permissions=True)

    # Mark session lead_captured = 1
    if session_id:
        session_results = frappe.get_all(
            "Recruiter Session",
            filters={"session_id": session_id, "instance": instance.name},
            fields=["name"],
            limit=1,
            ignore_permissions=True
        )
        if session_results:
            frappe.db.set_value("Recruiter Session", session_results[0].name, "lead_captured", 1)

    frappe.db.commit()

    return {"success": True}
