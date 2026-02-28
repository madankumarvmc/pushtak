import frappe


def validate_cors():
    """before_request hook — validates CORS for apply_me API endpoints."""
    path = frappe.request.path or ""

    # Only run for apply_me API endpoints
    if "apply_me.api." not in path:
        return

    # Get token from header or query param
    token = (
        frappe.request.headers.get("X-Apply-Token")
        or frappe.form_dict.get("token")
        or ""
    )
    if not token:
        return

    # Fetch allowed_domains for this token (use raw SQL to bypass permissions in guest context)
    result = frappe.db.sql(
        "SELECT allowed_domains FROM `tabJob Application` WHERE token = %s LIMIT 1",
        (token,)
    )
    allowed_domains = result[0][0] if result else None

    if not allowed_domains:
        # Blank = allow all origins
        return

    origin = frappe.request.headers.get("Origin") or ""
    allowed = [d.strip() for d in allowed_domains.split(",") if d.strip()]

    if origin and allowed and origin not in allowed:
        frappe.throw("Origin not allowed", frappe.PermissionError)
