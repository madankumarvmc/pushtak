import frappe
from frappe.model.document import Document


class ApplyMeSettings(Document):
    pass


def get_settings():
    return frappe.get_single("Apply Me Settings")
