import frappe


def get_context(context):
    slug = frappe.form_dict.get("slug") or ""

    results = frappe.get_all(
        "Job Application",
        filters={"slug": slug},
        fields=["name", "company_name", "role_title", "token", "status"],
        limit=1,
        ignore_permissions=True
    )
    instance = results[0] if results else None

    if not instance or instance.status != "Active":
        context.inactive = True
        context.slug = slug
        context.title = "Link Not Available"

        settings = frappe.get_single("Apply Me Settings")
        context.your_name = settings.your_name or "Madan"
        context.contact_email = settings.contact_email or ""
        context.linkedin_url = settings.linkedin_url or ""
        return

    context.inactive = False
    context.token = instance.token
    context.company_name = instance.company_name
    context.role_title = instance.role_title
    context.your_name = frappe.db.get_single_value("Apply Me Settings", "your_name") or "Madan"
    context.host = frappe.utils.get_url().replace("http://", "https://")
    context.title = f"Chat with {context.your_name} — {instance.role_title} at {instance.company_name}"
    context.no_cache = 1
