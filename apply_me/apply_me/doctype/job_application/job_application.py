import secrets
import frappe


class JobApplication(frappe.model.document.Document):
    def before_save(self):
        if not self.token:
            self.token = secrets.token_hex(16)
