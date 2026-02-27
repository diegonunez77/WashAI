"""
Import Engine — Parses CSV data using CRM-specific column mappings,
validates records, detects duplicates, and commits to the database.

Three-step flow:
  1. parse()    — Read CSV, apply column mapping, return structured preview
  2. validate() — Check required fields, detect duplicates, flag issues
  3. commit()   — Insert validated records into the database + build memory files
"""

import csv
import io
import logging
from typing import Optional

from sqlalchemy.orm import Session

from imports.crm_mappings import (
    CRM_MAPPINGS, split_full_name, parse_combined_vehicle, normalize_phone,
)
from models import Customer, Vehicle

logger = logging.getLogger("washai.import")


def parse_csv(
    file_content: str | bytes,
    crm_source: str = "generic",
) -> dict:
    """
    Parse a CSV file using the specified CRM column mapping.
    Returns a preview dict with parsed customers, vehicles, and any warnings.

    Args:
        file_content: Raw CSV text or bytes
        crm_source: CRM identifier (e.g. "mobile_tech_rx", "urable", "generic")

    Returns:
        {
            "customers": [{"first_name": ..., "last_name": ..., ...}, ...],
            "vehicles": [{"_customer_index": 0, "make": ..., ...}, ...],
            "warnings": ["Row 3: missing phone number", ...],
            "column_mapping": {"CSV Column": "washai_field", ...},
            "total_rows": int,
            "crm_source": str,
        }
    """
    if isinstance(file_content, bytes):
        for encoding in ("utf-8", "utf-8-sig", "latin-1", "cp1252"):
            try:
                file_content = file_content.decode(encoding)
                break
            except UnicodeDecodeError:
                continue

    mapping = CRM_MAPPINGS.get(crm_source, CRM_MAPPINGS["generic"])
    customer_cols = mapping["customer_columns"]
    vehicle_cols = mapping.get("vehicle_columns", {})

    reader = csv.DictReader(io.StringIO(file_content))
    headers = reader.fieldnames or []

    used_mapping = {}
    for header in headers:
        header_clean = header.strip()
        if header_clean in customer_cols:
            used_mapping[header_clean] = customer_cols[header_clean]
        elif header_clean in vehicle_cols:
            used_mapping[header_clean] = f"vehicle.{vehicle_cols[header_clean]}"
        else:
            lower = header_clean.lower()
            for col_name, field in customer_cols.items():
                if col_name.lower() == lower:
                    used_mapping[header_clean] = field
                    break
            else:
                for col_name, field in vehicle_cols.items():
                    if col_name.lower() == lower:
                        used_mapping[header_clean] = f"vehicle.{vehicle_cols[col_name]}"
                        break

    customers = []
    vehicles = []
    warnings = []

    for row_num, row in enumerate(reader, start=2):
        customer_data = {}
        vehicle_data = {}

        for header, value in row.items():
            if not value or not value.strip():
                continue
            value = value.strip()
            header_clean = header.strip()
            target = used_mapping.get(header_clean)
            if not target:
                continue

            if target.startswith("vehicle."):
                vehicle_data[target.replace("vehicle.", "")] = value
            elif target == "_full_name":
                first, last = split_full_name(value)
                customer_data["first_name"] = first
                customer_data["last_name"] = last
            elif target == "_combined_vehicle":
                parsed = parse_combined_vehicle(value)
                vehicle_data.update(parsed)
            else:
                customer_data[target] = value

        if "phone" in customer_data:
            customer_data["phone"] = normalize_phone(customer_data["phone"])

        if not customer_data.get("first_name") and not customer_data.get("last_name"):
            if customer_data.get("phone") or customer_data.get("email"):
                customer_data.setdefault("first_name", "Unknown")
                customer_data.setdefault("last_name", "")
                warnings.append(f"Row {row_num}: no name found, using 'Unknown'")
            else:
                warnings.append(f"Row {row_num}: skipped — no name, phone, or email")
                continue

        if not customer_data.get("phone") and not customer_data.get("email"):
            warnings.append(f"Row {row_num}: {customer_data.get('first_name', '?')} {customer_data.get('last_name', '?')} has no phone or email")

        customer_data.setdefault("lead_source", f"import_{crm_source}")
        customer_index = len(customers)
        customers.append(customer_data)

        if vehicle_data.get("make") or vehicle_data.get("_combined_vehicle"):
            if "year" in vehicle_data:
                try:
                    vehicle_data["year"] = int(vehicle_data["year"])
                except (ValueError, TypeError):
                    vehicle_data.pop("year", None)
            vehicle_data["_customer_index"] = customer_index
            vehicles.append(vehicle_data)

    return {
        "customers": customers,
        "vehicles": vehicles,
        "warnings": warnings,
        "column_mapping": used_mapping,
        "total_rows": len(customers),
        "crm_source": crm_source,
        "unmapped_columns": [h for h in headers if h.strip() not in used_mapping],
    }


def validate_import(
    parsed: dict,
    db: Session,
) -> dict:
    """
    Validate parsed import data against the existing database.
    Checks for duplicates (by phone or email) and missing required fields.

    Returns the parsed dict augmented with:
      - "duplicates": list of indices that match existing customers
      - "valid_count": number of records ready to import
      - "duplicate_count": number of duplicates found
      - "error_count": number of rows with critical issues
    """
    customers = parsed["customers"]

    existing_phones = set()
    existing_emails = set()

    all_customers = db.query(Customer.phone, Customer.email).all()
    for c in all_customers:
        if c.phone:
            existing_phones.add(normalize_phone(c.phone))
        if c.email:
            existing_emails.add(c.email.lower().strip())

    duplicates = []
    errors = []

    for i, cust in enumerate(customers):
        phone = normalize_phone(cust.get("phone", ""))
        email = (cust.get("email") or "").lower().strip()

        is_dup = False
        if phone and phone in existing_phones:
            duplicates.append({"index": i, "reason": f"phone {phone} already exists"})
            is_dup = True
        if email and email in existing_emails:
            duplicates.append({"index": i, "reason": f"email {email} already exists"})
            is_dup = True

        cust["_is_duplicate"] = is_dup

        if not cust.get("first_name"):
            errors.append({"index": i, "reason": "missing first name"})
        if not cust.get("phone") and not cust.get("email"):
            errors.append({"index": i, "reason": "no phone or email"})

    dup_indices = {d["index"] for d in duplicates}
    err_indices = {e["index"] for e in errors}
    valid_count = sum(
        1 for i in range(len(customers))
        if i not in dup_indices and i not in err_indices
    )

    parsed["duplicates"] = duplicates
    parsed["errors"] = errors
    parsed["valid_count"] = valid_count
    parsed["duplicate_count"] = len(dup_indices)
    parsed["error_count"] = len(err_indices)

    return parsed


def commit_import(
    parsed: dict,
    db: Session,
    skip_duplicates: bool = True,
) -> dict:
    """
    Insert validated customers and vehicles into the database.
    Builds memory files for each imported customer.

    Args:
        parsed: Output from validate_import()
        db: SQLAlchemy session
        skip_duplicates: If True, skip rows flagged as duplicates

    Returns:
        {"imported_customers": int, "imported_vehicles": int, "skipped": int}
    """
    customers = parsed["customers"]
    vehicles = parsed["vehicles"]
    dup_indices = {d["index"] for d in parsed.get("duplicates", [])}
    err_indices = {e["index"] for e in parsed.get("errors", [])}

    imported_customers = 0
    imported_vehicles = 0
    skipped = 0
    customer_id_map: dict[int, int] = {}

    for i, cust_data in enumerate(customers):
        if i in err_indices:
            skipped += 1
            continue
        if skip_duplicates and i in dup_indices:
            skipped += 1
            continue

        clean = {
            k: v for k, v in cust_data.items()
            if not k.startswith("_") and k in (
                "first_name", "last_name", "email", "phone",
                "address", "city", "state", "zip_code", "notes", "lead_source",
            )
        }

        clean.setdefault("first_name", "Unknown")
        clean.setdefault("last_name", "")
        clean.setdefault("phone", "")

        customer = Customer(**clean)
        db.add(customer)
        db.flush()
        customer_id_map[i] = customer.id
        imported_customers += 1

    for veh_data in vehicles:
        customer_index = veh_data.get("_customer_index")
        if customer_index not in customer_id_map:
            continue

        clean = {
            k: v for k, v in veh_data.items()
            if not k.startswith("_") and k in (
                "year", "make", "model", "color", "vin", "license_plate", "notes",
            )
        }

        if not clean.get("make"):
            continue

        clean.setdefault("model", "")
        clean["customer_id"] = customer_id_map[customer_index]

        vehicle = Vehicle(**clean)
        db.add(vehicle)
        imported_vehicles += 1

    db.commit()

    for customer_id in customer_id_map.values():
        try:
            from agent.core import _rebuild_customer_memory
            _rebuild_customer_memory(db, customer_id)
        except Exception:
            pass

    logger.info(
        f"Import complete: {imported_customers} customers, "
        f"{imported_vehicles} vehicles, {skipped} skipped"
    )

    return {
        "imported_customers": imported_customers,
        "imported_vehicles": imported_vehicles,
        "skipped": skipped,
        "customer_ids": list(customer_id_map.values()),
    }
