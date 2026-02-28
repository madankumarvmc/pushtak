app_name = "apply_me"
app_title = "Apply Me"
app_publisher = "Madan Kumar"
app_description = "Recruiter Chat Agent"
app_email = "madan@meridianmind.in"
app_license = "mit"

# CORS validation before every request
before_request = ["apply_me.api.cors.validate_cors"]

# Dynamic web route: /apply/<slug> → apply/index template
website_route_rules = [
    {"from_route": "/apply/<slug>", "to_route": "apply/index"}
]

# Monthly quota reset
scheduler_events = {
    "monthly": ["apply_me.api.scheduled_tasks.reset_monthly_quotas"]
}
