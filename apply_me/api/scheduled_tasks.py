import frappe


def reset_monthly_quotas():
    """Reset current_month_usage to 0 for all Job Application records. Runs monthly."""
    frappe.db.sql(
        "UPDATE `tabJob Application` SET current_month_usage = 0"
    )
    frappe.db.commit()
