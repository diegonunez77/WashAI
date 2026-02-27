"""
CRM-specific column mappings for data import.

Each mapping defines how columns in a CRM's CSV export correspond to
WashAI's Customer and Vehicle fields. The mapper handles full-name
splitting, combined vehicle parsing, phone normalization, etc.

When adding a new CRM, create a new dict entry in CRM_MAPPINGS with
the column name -> WashAI field mapping, and optionally a transform function.
"""

import re
from typing import Callable


# ─── WashAI target fields ───
# Customer: first_name, last_name, email, phone, address, city, state, zip_code, notes, lead_source
# Vehicle: year, make, model, color, vin, license_plate, notes

CRM_MAPPINGS: dict[str, dict] = {

    "mobile_tech_rx": {
        "label": "Mobile Tech RX",
        "description": "The industry standard for auto detailing businesses",
        "customer_columns": {
            "First Name": "first_name",
            "Last Name": "last_name",
            "Email": "email",
            "Phone": "phone",
            "Mobile": "phone",
            "Address": "address",
            "Street": "address",
            "City": "city",
            "State": "state",
            "Zip": "zip_code",
            "Zip Code": "zip_code",
            "Notes": "notes",
            "Customer Notes": "notes",
            "Source": "lead_source",
            "Lead Source": "lead_source",
        },
        "vehicle_columns": {
            "Vehicle Year": "year",
            "Year": "year",
            "Vehicle Make": "make",
            "Make": "make",
            "Vehicle Model": "model",
            "Model": "model",
            "Vehicle Color": "color",
            "Color": "color",
            "VIN": "vin",
            "VIN Number": "vin",
            "License Plate": "license_plate",
            "Plate": "license_plate",
            "Tag": "license_plate",
            "Vehicle Notes": "vehicle_notes",
        },
    },

    "urable": {
        "label": "Urable",
        "description": "Popular mobile detailing management platform",
        "customer_columns": {
            "Customer Name": "_full_name",
            "Name": "_full_name",
            "Client Name": "_full_name",
            "Email": "email",
            "Email Address": "email",
            "Phone Number": "phone",
            "Phone": "phone",
            "Cell Phone": "phone",
            "Address": "address",
            "Street Address": "address",
            "City": "city",
            "State": "state",
            "Province": "state",
            "Zip Code": "zip_code",
            "Postal Code": "zip_code",
            "Zip": "zip_code",
            "Notes": "notes",
            "Customer Notes": "notes",
        },
        "vehicle_columns": {
            "Vehicle": "_combined_vehicle",
            "Car": "_combined_vehicle",
            "Vehicle Year": "year",
            "Vehicle Make": "make",
            "Vehicle Model": "model",
            "Vehicle Color": "color",
            "Color": "color",
            "License Plate": "license_plate",
            "Plate Number": "license_plate",
        },
    },

    "jobber": {
        "label": "Jobber",
        "description": "Field service management for home service businesses",
        "customer_columns": {
            "First name": "first_name",
            "First Name": "first_name",
            "Last name": "last_name",
            "Last Name": "last_name",
            "Email address": "email",
            "Email": "email",
            "Phone number": "phone",
            "Phone": "phone",
            "Mobile phone": "phone",
            "Street address": "address",
            "Street 1": "address",
            "Address": "address",
            "City": "city",
            "State/Province": "state",
            "State": "state",
            "ZIP/Postal code": "zip_code",
            "Zip": "zip_code",
            "Postal Code": "zip_code",
            "Notes": "notes",
            "Internal Notes": "notes",
        },
        "vehicle_columns": {},
    },

    "housecall_pro": {
        "label": "Housecall Pro",
        "description": "Field service management platform",
        "customer_columns": {
            "First Name": "first_name",
            "Last Name": "last_name",
            "Email": "email",
            "Mobile Phone": "phone",
            "Phone": "phone",
            "Home Phone": "phone",
            "Street": "address",
            "Address": "address",
            "City": "city",
            "State": "state",
            "Zip": "zip_code",
            "Zipcode": "zip_code",
            "Notes": "notes",
            "Tags": "lead_source",
        },
        "vehicle_columns": {},
    },

    "square": {
        "label": "Square",
        "description": "Point of sale, payments, and appointment scheduling",
        "customer_columns": {
            "Given Name": "first_name",
            "First Name": "first_name",
            "Family Name": "last_name",
            "Last Name": "last_name",
            "Email Address": "email",
            "Email": "email",
            "Phone Number": "phone",
            "Phone": "phone",
            "Address Line 1": "address",
            "Address": "address",
            "Locality": "city",
            "City": "city",
            "Administrative District": "state",
            "State": "state",
            "Postal Code": "zip_code",
            "Zip": "zip_code",
            "Note": "notes",
            "Notes": "notes",
            "Reference ID": "lead_source",
        },
        "vehicle_columns": {},
    },

    "generic": {
        "label": "Generic CSV",
        "description": "Auto-detects columns — works with any spreadsheet export",
        "customer_columns": {
            "first_name": "first_name", "first name": "first_name", "fname": "first_name",
            "last_name": "last_name", "last name": "last_name", "lname": "last_name",
            "name": "_full_name", "full_name": "_full_name", "full name": "_full_name",
            "customer_name": "_full_name", "customer name": "_full_name", "client": "_full_name",
            "email": "email", "email_address": "email", "e-mail": "email",
            "phone": "phone", "phone_number": "phone", "mobile": "phone", "cell": "phone", "telephone": "phone",
            "address": "address", "street": "address", "street_address": "address", "address1": "address",
            "city": "city", "town": "city",
            "state": "state", "province": "state", "region": "state",
            "zip": "zip_code", "zip_code": "zip_code", "zipcode": "zip_code", "postal_code": "zip_code", "postal code": "zip_code",
            "notes": "notes", "note": "notes", "comments": "notes", "comment": "notes",
            "source": "lead_source", "lead_source": "lead_source", "referral": "lead_source",
        },
        "vehicle_columns": {
            "year": "year", "vehicle_year": "year", "car_year": "year",
            "make": "make", "vehicle_make": "make", "brand": "make", "manufacturer": "make",
            "model": "model", "vehicle_model": "model",
            "color": "color", "vehicle_color": "color",
            "vin": "vin", "vin_number": "vin",
            "license_plate": "license_plate", "plate": "license_plate", "tag": "license_plate", "plate_number": "license_plate",
            "vehicle": "_combined_vehicle", "car": "_combined_vehicle",
        },
    },
}


def get_crm_options() -> list[dict]:
    """Return the list of supported CRM formats for the frontend dropdown."""
    return [
        {"id": crm_id, "label": mapping["label"], "description": mapping["description"]}
        for crm_id, mapping in CRM_MAPPINGS.items()
    ]


# ─── Transform Functions ───

def split_full_name(full_name: str) -> tuple[str, str]:
    """Split 'John Smith' into ('John', 'Smith'). Handles edge cases."""
    if not full_name or not full_name.strip():
        return ("Unknown", "Unknown")
    parts = full_name.strip().split(None, 1)
    if len(parts) == 1:
        return (parts[0], "")
    return (parts[0], parts[1])


def parse_combined_vehicle(text: str) -> dict:
    """
    Parse a combined vehicle string like '2023 Tesla Model 3 White' or
    'White 2023 Tesla Model 3' into structured fields.
    Returns a dict with year, make, model, color (best effort).
    """
    if not text or not text.strip():
        return {}

    result = {}
    text = text.strip()

    year_match = re.search(r'\b(19|20)\d{2}\b', text)
    if year_match:
        result["year"] = int(year_match.group())
        text = text[:year_match.start()] + text[year_match.end():]

    common_colors = [
        "black", "white", "silver", "gray", "grey", "red", "blue", "green",
        "yellow", "orange", "brown", "gold", "beige", "tan", "purple",
        "pearl white", "mineral white", "pearl black", "jet black",
    ]
    text_lower = text.lower()
    for color in sorted(common_colors, key=len, reverse=True):
        if color in text_lower:
            result["color"] = text_lower[text_lower.index(color):text_lower.index(color) + len(color)].title()
            text = text[:text_lower.index(color)] + text[text_lower.index(color) + len(color):]
            break

    parts = text.strip().split()
    parts = [p for p in parts if p.strip()]
    if len(parts) >= 2:
        result["make"] = parts[0]
        result["model"] = " ".join(parts[1:])
    elif len(parts) == 1:
        result["make"] = parts[0]
        result["model"] = ""

    return result


def normalize_phone(phone: str) -> str:
    """Strip a phone number to digits, keeping the + prefix if present."""
    if not phone:
        return ""
    digits = re.sub(r'[^\d+]', '', phone)
    if digits.startswith("+"):
        return digits
    if len(digits) == 10:
        return digits
    if len(digits) == 11 and digits.startswith("1"):
        return digits[1:]
    return digits
