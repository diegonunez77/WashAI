"""
OpenClaw Memory Manager

Customer knowledge is stored as Markdown files — one per customer.
These files are the agent's "memory": injected into context on every
interaction so the AI greets returning customers by name, remembers
their vehicles, preferences, and full service history.

Files live in memory/customers/{customer_id}.md and are auto-updated
after every interaction or job completion.
"""

import os
import datetime
from pathlib import Path

MEMORY_DIR = Path(__file__).parent.parent / "memory" / "customers"


def ensure_memory_dir():
    MEMORY_DIR.mkdir(parents=True, exist_ok=True)


def get_memory_path(customer_id: int) -> Path:
    return MEMORY_DIR / f"{customer_id}.md"


def load_customer_memory(customer_id: int) -> str | None:
    """Load a customer's memory file for context injection."""
    path = get_memory_path(customer_id)
    if path.exists():
        return path.read_text()
    return None


def save_customer_memory(customer_id: int, customer_data: dict, vehicles: list, bookings: list):
    """
    Write/overwrite a customer's memory file from structured data.
    Called after any CRM update, booking, or job completion.
    """
    ensure_memory_dir()

    name = f"{customer_data.get('first_name', '')} {customer_data.get('last_name', '')}".strip()
    lines = [f"# {name}", ""]

    contact_fields = [
        ("Phone", customer_data.get("phone")),
        ("Email", customer_data.get("email")),
        ("Address", _format_address(customer_data)),
    ]
    for label, val in contact_fields:
        if val:
            lines.append(f"- **{label}**: {val}")

    if customer_data.get("notes"):
        lines.extend(["", "## Preferences & Notes", ""])
        for note in customer_data["notes"].split("\n"):
            note = note.strip()
            if note:
                lines.append(f"- {note}")

    if vehicles:
        lines.extend(["", "## Vehicles", ""])
        for v in vehicles:
            label = f"{v.get('year', '?')} {v.get('make', '')} {v.get('model', '')}"
            if v.get("color"):
                label += f" ({v['color']})"
            lines.append(f"### {label}")
            if v.get("license_plate"):
                lines.append(f"- Plate: {v['license_plate']}")
            if v.get("vin"):
                lines.append(f"- VIN: {v['vin']}")
            if v.get("notes"):
                lines.append(f"- Notes: {v['notes']}")
            lines.append("")

    if bookings:
        lines.extend(["## Service History", ""])
        for b in sorted(bookings, key=lambda x: x.get("booking_date", ""), reverse=True):
            date_str = b.get("booking_date", "?")
            services_str = ", ".join(s["name"] for s in b.get("services", [])) or "Service"
            vehicle_str = ""
            if b.get("vehicle"):
                v = b["vehicle"]
                vehicle_str = f" ({v.get('make', '')} {v.get('model', '')})"
            amount = b.get("total_amount", 0)
            status = b.get("status", "unknown")
            lines.append(f"- {date_str}: {services_str}{vehicle_str} — ${amount:.2f} — {status.title()}")

    lines.extend(["", f"*Last updated: {datetime.datetime.utcnow().strftime('%Y-%m-%d %H:%M UTC')}*"])

    path = get_memory_path(customer_id)
    path.write_text("\n".join(lines))


def append_to_memory(customer_id: int, section: str, content: str):
    """Append a note or event to an existing memory file without full rewrite."""
    ensure_memory_dir()
    path = get_memory_path(customer_id)

    if path.exists():
        existing = path.read_text()
    else:
        existing = f"# Customer {customer_id}\n"

    timestamp = datetime.datetime.utcnow().strftime("%Y-%m-%d %H:%M")
    entry = f"\n\n## {section}\n- [{timestamp}] {content}"
    path.write_text(existing + entry)


def list_all_memories() -> list[dict]:
    """List all customer memory files (for heartbeat scans)."""
    ensure_memory_dir()
    results = []
    for f in MEMORY_DIR.glob("*.md"):
        try:
            customer_id = int(f.stem)
            results.append({
                "customer_id": customer_id,
                "path": str(f),
                "size": f.stat().st_size,
                "modified": datetime.datetime.fromtimestamp(f.stat().st_mtime),
            })
        except ValueError:
            continue
    return results


def _format_address(data: dict) -> str:
    parts = [data.get("address", ""), data.get("city", ""), data.get("state", ""), data.get("zip_code", "")]
    return ", ".join(p for p in parts if p)
