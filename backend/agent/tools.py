"""
OpenClaw Tool Definitions

These are the "hands" of the agent — functions Claude can call to interact
with the business database. Each tool maps to a database operation. Claude
decides which tools to use based on the conversation and active skills.

Tool-use (function calling) is the mechanism that turns a conversational
AI into an operational AI that can actually run a business.
"""

TOOLS = [
    {
        "name": "search_customers",
        "description": "Search for customers by name, phone number, or email. Use this whenever the user mentions a customer or you need to look someone up.",
        "input_schema": {
            "type": "object",
            "properties": {
                "query": {"type": "string", "description": "Name, phone, or email to search for"}
            },
            "required": ["query"],
        },
    },
    {
        "name": "get_customer_profile",
        "description": "Get a customer's full profile including all vehicles, booking history, and memory notes. Use this to understand a customer before making recommendations.",
        "input_schema": {
            "type": "object",
            "properties": {
                "customer_id": {"type": "integer", "description": "The customer's database ID"}
            },
            "required": ["customer_id"],
        },
    },
    {
        "name": "create_customer",
        "description": "Register a new customer in the CRM. Requires at minimum first name, last name, and phone number.",
        "input_schema": {
            "type": "object",
            "properties": {
                "first_name": {"type": "string"},
                "last_name": {"type": "string"},
                "phone": {"type": "string"},
                "email": {"type": "string"},
                "address": {"type": "string"},
                "city": {"type": "string"},
                "state": {"type": "string"},
                "zip_code": {"type": "string"},
                "notes": {"type": "string", "description": "Preferences, gate codes, pet warnings, etc."},
                "lead_source": {"type": "string", "description": "Where this lead came from: google, referral, instagram, yelp, walk-in, etc."},
            },
            "required": ["first_name", "last_name", "phone"],
        },
    },
    {
        "name": "update_customer",
        "description": "Update an existing customer's information.",
        "input_schema": {
            "type": "object",
            "properties": {
                "customer_id": {"type": "integer"},
                "first_name": {"type": "string"},
                "last_name": {"type": "string"},
                "phone": {"type": "string"},
                "email": {"type": "string"},
                "address": {"type": "string"},
                "city": {"type": "string"},
                "state": {"type": "string"},
                "zip_code": {"type": "string"},
                "notes": {"type": "string"},
                "lead_source": {"type": "string", "description": "Where this lead came from"},
            },
            "required": ["customer_id"],
        },
    },
    {
        "name": "add_vehicle",
        "description": "Add a vehicle to a customer's profile.",
        "input_schema": {
            "type": "object",
            "properties": {
                "customer_id": {"type": "integer"},
                "year": {"type": "integer"},
                "make": {"type": "string", "description": "e.g. Toyota, Tesla, BMW"},
                "model": {"type": "string", "description": "e.g. Camry, Model 3, X5"},
                "color": {"type": "string"},
                "vin": {"type": "string"},
                "license_plate": {"type": "string"},
                "notes": {"type": "string", "description": "Paint type, PPF status, ceramic coating info, etc."},
            },
            "required": ["customer_id", "make", "model"],
        },
    },
    {
        "name": "list_services",
        "description": "List all available detailing services with pricing and duration. Use this to recommend services or build quotes.",
        "input_schema": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "get_schedule",
        "description": "Get the booking schedule for a specific date or date range. Use this to check availability or see what's on the calendar.",
        "input_schema": {
            "type": "object",
            "properties": {
                "date": {"type": "string", "description": "Date in YYYY-MM-DD format"},
                "date_to": {"type": "string", "description": "Optional end date for range query (YYYY-MM-DD)"},
            },
            "required": ["date"],
        },
    },
    {
        "name": "create_booking",
        "description": "Create a new booking/appointment. Calculates total from selected services automatically.",
        "input_schema": {
            "type": "object",
            "properties": {
                "customer_id": {"type": "integer"},
                "vehicle_id": {"type": "integer"},
                "service_ids": {
                    "type": "array",
                    "items": {"type": "integer"},
                    "description": "List of service IDs to include in this booking",
                },
                "booking_date": {"type": "string", "description": "Date in YYYY-MM-DD format"},
                "booking_time": {"type": "string", "description": "Time in HH:MM format (24h)"},
                "address": {"type": "string", "description": "Service location address (for mobile detailing)"},
                "notes": {"type": "string"},
            },
            "required": ["customer_id", "vehicle_id", "service_ids", "booking_date", "booking_time"],
        },
    },
    {
        "name": "update_booking_status",
        "description": "Transition a booking through its lifecycle: scheduled → confirmed → in_progress → completed. Can also set to cancelled or no_show.",
        "input_schema": {
            "type": "object",
            "properties": {
                "booking_id": {"type": "integer"},
                "status": {
                    "type": "string",
                    "enum": ["scheduled", "confirmed", "in_progress", "completed", "cancelled", "no_show"],
                },
            },
            "required": ["booking_id", "status"],
        },
    },
    {
        "name": "get_todays_jobs",
        "description": "Get all of today's bookings/jobs with full details. Use this for daily briefings and dispatch.",
        "input_schema": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "generate_invoice",
        "description": "Generate an invoice for a completed booking. Calculates subtotal, tax, and total automatically.",
        "input_schema": {
            "type": "object",
            "properties": {
                "booking_id": {"type": "integer"},
            },
            "required": ["booking_id"],
        },
    },
    {
        "name": "mark_invoice_paid",
        "description": "Mark an invoice as paid.",
        "input_schema": {
            "type": "object",
            "properties": {
                "invoice_id": {"type": "integer"},
            },
            "required": ["invoice_id"],
        },
    },
    {
        "name": "get_dashboard_stats",
        "description": "Get business performance metrics: today's jobs, revenue, upcoming bookings, etc. Use for daily reports and business health checks.",
        "input_schema": {
            "type": "object",
            "properties": {},
        },
    },
    {
        "name": "save_customer_note",
        "description": "Save an important note or preference to a customer's profile. Things like gate codes, pet warnings, preferred times, product sensitivities, etc.",
        "input_schema": {
            "type": "object",
            "properties": {
                "customer_id": {"type": "integer"},
                "note": {"type": "string", "description": "The note to save"},
            },
            "required": ["customer_id", "note"],
        },
    },
    {
        "name": "get_analytics",
        "description": "Get business performance analytics: average ticket size, revenue by service category, top services, jobs per day trend. Use this for business intelligence questions like 'what's my average ticket?' or 'which services make the most money?'",
        "input_schema": {
            "type": "object",
            "properties": {
                "days": {
                    "type": "integer",
                    "description": "Number of days to analyze (default 30). Use 7 for weekly, 30 for monthly, 90 for quarterly.",
                },
            },
        },
    },

    # ─── Integration Tools (external platform actions) ───

    {
        "name": "send_sms",
        "description": "Send an SMS text message to a customer via Twilio. Use this for reminders, confirmations, en-route alerts, review requests, and any direct customer communication. The message should be concise (under 160 chars preferred). Always check the customer's memory for communication preferences first.",
        "input_schema": {
            "type": "object",
            "properties": {
                "customer_id": {"type": "integer", "description": "Customer database ID"},
                "message": {"type": "string", "description": "The SMS message text to send"},
                "template": {
                    "type": "string",
                    "description": "Optional template name: booking_confirmation, reminder_24h, en_route, job_complete, review_request, invoice_payment, slow_day_promo, reengagement",
                },
                "template_vars": {
                    "type": "object",
                    "description": "Variables to fill into the template (customer_name, date, time, etc.)",
                },
            },
            "required": ["customer_id"],
        },
    },
    {
        "name": "create_payment_link",
        "description": "Create a Stripe payment link for a booking deposit or invoice payment. Returns a URL the customer can click to pay.",
        "input_schema": {
            "type": "object",
            "properties": {
                "amount_cents": {"type": "integer", "description": "Amount in cents (e.g. 5000 for $50.00)"},
                "description": {"type": "string", "description": "What the payment is for (shown to customer)"},
                "customer_id": {"type": "integer", "description": "Customer database ID"},
                "booking_id": {"type": "integer", "description": "Associated booking ID (optional)"},
                "invoice_id": {"type": "integer", "description": "Associated invoice ID (optional)"},
            },
            "required": ["amount_cents", "description"],
        },
    },
    {
        "name": "check_payment_status",
        "description": "Check whether a Stripe payment link has been paid.",
        "input_schema": {
            "type": "object",
            "properties": {
                "payment_link_id": {"type": "string", "description": "The Stripe payment link ID"},
            },
            "required": ["payment_link_id"],
        },
    },
    {
        "name": "request_review",
        "description": "Send a Google review request to a customer via SMS. Only use this after a completed job, and check the customer memory first — skip if the customer seemed unhappy.",
        "input_schema": {
            "type": "object",
            "properties": {
                "customer_id": {"type": "integer"},
                "booking_id": {"type": "integer", "description": "The completed booking this review is for"},
            },
            "required": ["customer_id", "booking_id"],
        },
    },
    {
        "name": "reply_to_review",
        "description": "Draft and post a reply to a Google Business review. Use a professional, grateful tone for positive reviews and an empathetic, solution-oriented tone for negative ones.",
        "input_schema": {
            "type": "object",
            "properties": {
                "review_id": {"type": "string", "description": "Google review ID"},
                "reply_text": {"type": "string", "description": "The reply text to post"},
            },
            "required": ["review_id", "reply_text"],
        },
    },
    {
        "name": "sync_booking_to_calendar",
        "description": "Push a booking to Google Calendar so it shows on the operator's phone. Includes customer name, address, services, and notes.",
        "input_schema": {
            "type": "object",
            "properties": {
                "booking_id": {"type": "integer"},
            },
            "required": ["booking_id"],
        },
    },
    {
        "name": "check_calendar_availability",
        "description": "Check Google Calendar for open time slots on a given date. Returns available windows based on existing calendar events.",
        "input_schema": {
            "type": "object",
            "properties": {
                "date": {"type": "string", "description": "Date in YYYY-MM-DD format"},
                "duration_minutes": {"type": "integer", "description": "How long the slot needs to be (default 60)"},
            },
            "required": ["date"],
        },
    },
    {
        "name": "get_message_history",
        "description": "Get the conversation history with a customer across all channels (SMS, web, etc.). Use this to understand prior communication before responding.",
        "input_schema": {
            "type": "object",
            "properties": {
                "customer_id": {"type": "integer"},
                "limit": {"type": "integer", "description": "Number of recent messages (default 20)"},
            },
            "required": ["customer_id"],
        },
    },

    # ─── Data Import Tools ───

    {
        "name": "get_import_status",
        "description": "Get a summary of imported customer data — total customers, recent imports, customers by lead source. Use this when the operator asks about their imported data or customer database size.",
        "input_schema": {
            "type": "object",
            "properties": {
                "lead_source_filter": {
                    "type": "string",
                    "description": "Optional filter by lead source (e.g. 'import_mobile_tech_rx', 'import_urable')",
                },
            },
        },
    },
    {
        "name": "find_duplicate_customers",
        "description": "Find potential duplicate customers in the database by matching phone numbers or similar names. Use this to help the operator clean up their customer list after importing data.",
        "input_schema": {
            "type": "object",
            "properties": {
                "threshold": {
                    "type": "integer",
                    "description": "Minimum number of matching fields to flag as duplicate (default 1)",
                },
            },
        },
    },
    {
        "name": "merge_customers",
        "description": "Merge two duplicate customer records — keeps the primary record and moves all vehicles, bookings, and messages from the secondary to the primary, then deletes the secondary. Use this when the operator confirms two records are the same person.",
        "input_schema": {
            "type": "object",
            "properties": {
                "primary_customer_id": {"type": "integer", "description": "The customer record to keep"},
                "secondary_customer_id": {"type": "integer", "description": "The duplicate to merge into primary and delete"},
            },
            "required": ["primary_customer_id", "secondary_customer_id"],
        },
    },
]
