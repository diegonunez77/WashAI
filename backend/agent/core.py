"""
OpenClaw Agent Core

The central nervous system of WashAI. This module:
  1. Receives a user message (from chat UI, or eventually SMS/WhatsApp)
  2. Loads relevant skills into the system prompt
  3. Injects customer memory if a customer is identified
  4. Sends to Claude with tool definitions
  5. Executes any tool calls Claude makes (DB operations)
  6. Returns the response + updates memory

The agent is stateful per-session: it maintains conversation history
so multi-turn interactions work naturally ("book Sarah for Saturday" →
"actually make it Sunday" → "and add ceramic coating").
"""

import os
import json
import datetime
import logging

import anthropic
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func

from agent.skills import compose_system_prompt
from agent.memory import load_customer_memory, save_customer_memory, append_to_memory
from agent.tools import TOOLS
from models import Customer, Vehicle, Service, Booking, Invoice, booking_services
from database import SessionLocal

logger = logging.getLogger("openclaw")

CLAUDE_MODEL = os.getenv("CLAUDE_MODEL", "claude-sonnet-4-20250514")


class OpenClawAgent:
    """
    Persistent agent instance. In production, one per user session.
    Maintains conversation history for multi-turn context.
    """

    def __init__(self):
        api_key = os.getenv("ANTHROPIC_API_KEY")
        if not api_key:
            raise RuntimeError(
                "ANTHROPIC_API_KEY not set. "
                "Copy .env.example to .env and add your Anthropic API key."
            )
        self.client = anthropic.Anthropic(api_key=api_key)
        self.conversation_history: list[dict] = []
        self.system_prompt = compose_system_prompt()

    def chat(self, user_message: str) -> dict:
        """
        Process a user message through the full OpenClaw pipeline:
        skill loading → memory injection → Claude reasoning → tool execution → response.

        Returns {"response": str, "tool_calls": list[dict], "memory_updates": list}
        """
        self.conversation_history.append({"role": "user", "content": user_message})

        tool_calls_made = []
        memory_updates = []

        response = self.client.messages.create(
            model=CLAUDE_MODEL,
            max_tokens=4096,
            system=self.system_prompt,
            tools=TOOLS,
            messages=self.conversation_history,
        )

        # Claude may chain multiple tool calls before giving a final text response
        while response.stop_reason == "tool_use":
            assistant_content = response.content
            self.conversation_history.append({"role": "assistant", "content": assistant_content})

            tool_results = []
            for block in assistant_content:
                if block.type == "tool_use":
                    tool_name = block.name
                    tool_input = block.input
                    tool_id = block.id

                    logger.info(f"Tool call: {tool_name}({json.dumps(tool_input, default=str)[:200]})")

                    result = self._execute_tool(tool_name, tool_input)
                    tool_calls_made.append({
                        "tool": tool_name,
                        "input": tool_input,
                        "result_summary": _summarize_result(result),
                    })

                    if tool_name in ("create_customer", "create_booking", "save_customer_note", "update_customer"):
                        memory_updates.append({"tool": tool_name, "input": tool_input})

                    tool_results.append({
                        "type": "tool_result",
                        "tool_use_id": tool_id,
                        "content": json.dumps(result, default=str),
                    })

            self.conversation_history.append({"role": "user", "content": tool_results})

            response = self.client.messages.create(
                model=CLAUDE_MODEL,
                max_tokens=4096,
                system=self.system_prompt,
                tools=TOOLS,
                messages=self.conversation_history,
            )

        final_text = ""
        for block in response.content:
            if hasattr(block, "text"):
                final_text += block.text

        self.conversation_history.append({"role": "assistant", "content": response.content})

        self._process_memory_updates(memory_updates)

        return {
            "response": final_text,
            "tool_calls": tool_calls_made,
            "memory_updates": memory_updates,
        }

    def reset(self):
        """Clear conversation history for a fresh session."""
        self.conversation_history = []

    def _execute_tool(self, tool_name: str, tool_input: dict) -> dict:
        """Route a tool call to the appropriate database operation."""
        db = SessionLocal()
        try:
            handler = TOOL_HANDLERS.get(tool_name)
            if not handler:
                return {"error": f"Unknown tool: {tool_name}"}
            return handler(db, tool_input)
        except Exception as e:
            logger.error(f"Tool execution error: {tool_name} — {e}")
            return {"error": str(e)}
        finally:
            db.close()

    def _process_memory_updates(self, updates: list):
        """After tool calls, refresh the memory files of affected customers."""
        db = SessionLocal()
        try:
            customer_ids = set()
            for u in updates:
                cid = u["input"].get("customer_id")
                if cid:
                    customer_ids.add(cid)
                if u["tool"] == "create_customer" and "result" in u:
                    cid = u.get("result", {}).get("id")
                    if cid:
                        customer_ids.add(cid)

            for cid in customer_ids:
                _rebuild_customer_memory(db, cid)
        finally:
            db.close()


# ═══════════════════════════════════════════
#  TOOL HANDLER FUNCTIONS
#  Each receives (db_session, input_dict) and returns a dict result.
# ═══════════════════════════════════════════

def _search_customers(db: Session, inp: dict) -> dict:
    query = inp["query"]
    pattern = f"%{query}%"
    results = db.query(Customer).filter(
        (Customer.first_name.ilike(pattern))
        | (Customer.last_name.ilike(pattern))
        | (Customer.phone.ilike(pattern))
        | (Customer.email.ilike(pattern))
    ).limit(10).all()

    return {"customers": [
        {
            "id": c.id,
            "name": f"{c.first_name} {c.last_name}",
            "phone": c.phone,
            "email": c.email,
            "city": c.city,
        }
        for c in results
    ]}


def _get_customer_profile(db: Session, inp: dict) -> dict:
    c = db.query(Customer).filter(Customer.id == inp["customer_id"]).first()
    if not c:
        return {"error": "Customer not found"}

    vehicles = db.query(Vehicle).filter(Vehicle.customer_id == c.id).all()
    bookings = db.query(Booking).options(
        joinedload(Booking.services), joinedload(Booking.vehicle),
    ).filter(Booking.customer_id == c.id).order_by(Booking.booking_date.desc()).limit(20).all()

    memory = load_customer_memory(c.id)

    return {
        "customer": {
            "id": c.id, "first_name": c.first_name, "last_name": c.last_name,
            "phone": c.phone, "email": c.email,
            "address": c.address, "city": c.city, "state": c.state, "zip_code": c.zip_code,
            "notes": c.notes,
        },
        "vehicles": [
            {"id": v.id, "year": v.year, "make": v.make, "model": v.model,
             "color": v.color, "license_plate": v.license_plate, "notes": v.notes}
            for v in vehicles
        ],
        "bookings": [
            {"id": b.id, "date": str(b.booking_date), "time": str(b.booking_time),
             "status": b.status, "total": b.total_amount,
             "services": [s.name for s in b.services],
             "vehicle": f"{b.vehicle.make} {b.vehicle.model}" if b.vehicle else None}
            for b in bookings
        ],
        "memory_file": memory,
    }


def _create_customer(db: Session, inp: dict) -> dict:
    c = Customer(
        first_name=inp["first_name"],
        last_name=inp["last_name"],
        phone=inp["phone"],
        email=inp.get("email"),
        address=inp.get("address"),
        city=inp.get("city"),
        state=inp.get("state"),
        zip_code=inp.get("zip_code"),
        notes=inp.get("notes"),
        lead_source=inp.get("lead_source"),
    )
    db.add(c)
    db.commit()
    db.refresh(c)
    _rebuild_customer_memory(db, c.id)
    return {"id": c.id, "name": f"{c.first_name} {c.last_name}", "message": "Customer created"}


def _update_customer(db: Session, inp: dict) -> dict:
    c = db.query(Customer).filter(Customer.id == inp["customer_id"]).first()
    if not c:
        return {"error": "Customer not found"}
    updatable = ["first_name", "last_name", "phone", "email", "address", "city", "state", "zip_code", "notes", "lead_source"]
    for field in updatable:
        if field in inp and inp[field] is not None:
            setattr(c, field, inp[field])
    db.commit()
    _rebuild_customer_memory(db, c.id)
    return {"message": f"Customer {c.first_name} {c.last_name} updated"}


def _add_vehicle(db: Session, inp: dict) -> dict:
    cust = db.query(Customer).filter(Customer.id == inp["customer_id"]).first()
    if not cust:
        return {"error": "Customer not found"}
    v = Vehicle(
        customer_id=inp["customer_id"],
        year=inp.get("year"),
        make=inp["make"],
        model=inp["model"],
        color=inp.get("color"),
        vin=inp.get("vin"),
        license_plate=inp.get("license_plate"),
        notes=inp.get("notes"),
    )
    db.add(v)
    db.commit()
    db.refresh(v)
    _rebuild_customer_memory(db, inp["customer_id"])
    return {"id": v.id, "vehicle": f"{v.year or ''} {v.make} {v.model}".strip(), "message": "Vehicle added"}


def _list_services(db: Session, inp: dict) -> dict:
    services = db.query(Service).filter(Service.is_active == True).order_by(Service.category, Service.name).all()
    return {"services": [
        {"id": s.id, "name": s.name, "description": s.description,
         "category": s.category, "price": s.base_price, "duration_minutes": s.duration_minutes}
        for s in services
    ]}


def _get_schedule(db: Session, inp: dict) -> dict:
    date_from = datetime.date.fromisoformat(inp["date"])
    date_to = datetime.date.fromisoformat(inp["date_to"]) if inp.get("date_to") else date_from

    bookings = db.query(Booking).options(
        joinedload(Booking.customer), joinedload(Booking.vehicle), joinedload(Booking.services),
    ).filter(
        Booking.booking_date >= date_from,
        Booking.booking_date <= date_to,
        Booking.status.notin_(["cancelled"]),
    ).order_by(Booking.booking_date, Booking.booking_time).all()

    return {"schedule": [
        {
            "id": b.id,
            "date": str(b.booking_date),
            "time": str(b.booking_time),
            "status": b.status,
            "customer": f"{b.customer.first_name} {b.customer.last_name}" if b.customer else "?",
            "vehicle": f"{b.vehicle.year or ''} {b.vehicle.make} {b.vehicle.model}".strip() if b.vehicle else "?",
            "services": [s.name for s in b.services],
            "total": b.total_amount,
            "address": b.address,
        }
        for b in bookings
    ]}


def _create_booking(db: Session, inp: dict) -> dict:
    customer = db.query(Customer).filter(Customer.id == inp["customer_id"]).first()
    if not customer:
        return {"error": "Customer not found"}

    vehicle = db.query(Vehicle).filter(Vehicle.id == inp["vehicle_id"]).first()
    if not vehicle:
        return {"error": "Vehicle not found"}

    services = db.query(Service).filter(Service.id.in_(inp["service_ids"])).all()
    if not services:
        return {"error": "No valid services selected"}

    total = sum(s.base_price for s in services)
    duration = sum(s.duration_minutes for s in services)

    booking_date = datetime.date.fromisoformat(inp["booking_date"])
    booking_time = datetime.time.fromisoformat(inp["booking_time"])

    conflicts = _check_conflicts(db, booking_date, booking_time, duration)
    if conflicts:
        return {
            "error": "Time slot conflict detected",
            "conflicts": conflicts,
            "message": (
                f"Cannot book at {inp['booking_time']} on {inp['booking_date']} — "
                f"overlaps with {len(conflicts)} existing booking(s). "
                "Please suggest an alternative time."
            ),
        }

    booking = Booking(
        customer_id=inp["customer_id"],
        vehicle_id=inp["vehicle_id"],
        booking_date=booking_date,
        booking_time=booking_time,
        status="scheduled",
        address=inp.get("address", customer.address),
        notes=inp.get("notes"),
        total_amount=total,
    )
    booking.services = services
    db.add(booking)
    db.commit()
    db.refresh(booking)

    _rebuild_customer_memory(db, inp["customer_id"])

    return {
        "booking_id": booking.id,
        "date": str(booking.booking_date),
        "time": str(booking.booking_time),
        "services": [s.name for s in services],
        "total": total,
        "est_duration_minutes": duration,
        "customer": f"{customer.first_name} {customer.last_name}",
        "vehicle": f"{vehicle.year or ''} {vehicle.make} {vehicle.model}".strip(),
        "message": "Booking created successfully",
    }


def _check_conflicts(
    db: Session,
    booking_date: datetime.date,
    booking_time: datetime.time,
    duration_minutes: int,
) -> list[dict]:
    """Reusable conflict check for the agent's booking tool."""
    day_bookings = db.query(Booking).options(
        joinedload(Booking.customer), joinedload(Booking.services),
    ).filter(
        Booking.booking_date == booking_date,
        Booking.status.notin_(["cancelled", "no_show"]),
    ).all()

    new_start = datetime.datetime.combine(booking_date, booking_time)
    new_end = new_start + datetime.timedelta(minutes=duration_minutes)

    conflicts = []
    for b in day_bookings:
        existing_start = datetime.datetime.combine(b.booking_date, b.booking_time)
        existing_dur = sum(s.duration_minutes for s in b.services) or 60
        existing_end = existing_start + datetime.timedelta(minutes=existing_dur)

        if new_start < existing_end and new_end > existing_start:
            cname = f"{b.customer.first_name} {b.customer.last_name}" if b.customer else "?"
            conflicts.append({
                "booking_id": b.id,
                "customer": cname,
                "time": f"{b.booking_time.strftime('%H:%M')}-{existing_end.strftime('%H:%M')}",
                "services": [s.name for s in b.services],
            })
    return conflicts


def _update_booking_status(db: Session, inp: dict) -> dict:
    b = db.query(Booking).options(
        joinedload(Booking.customer), joinedload(Booking.services),
    ).filter(Booking.id == inp["booking_id"]).first()
    if not b:
        return {"error": "Booking not found"}

    old_status = b.status
    b.status = inp["status"]
    db.commit()

    if b.customer:
        _rebuild_customer_memory(db, b.customer_id)

    return {
        "booking_id": b.id,
        "old_status": old_status,
        "new_status": inp["status"],
        "message": f"Booking #{b.id} status changed: {old_status} → {inp['status']}",
    }


def _get_todays_jobs(db: Session, inp: dict) -> dict:
    today = datetime.date.today()
    return _get_schedule(db, {"date": today.isoformat()})


def _generate_invoice(db: Session, inp: dict) -> dict:
    booking = db.query(Booking).options(
        joinedload(Booking.services), joinedload(Booking.customer),
    ).filter(Booking.id == inp["booking_id"]).first()
    if not booking:
        return {"error": "Booking not found"}

    existing = db.query(Invoice).filter(Invoice.booking_id == inp["booking_id"]).first()
    if existing:
        return {"error": "Invoice already exists for this booking", "invoice_id": existing.id}

    tax_rate = float(os.getenv("TAX_RATE", "0.08"))
    amount = booking.total_amount or sum(s.base_price for s in booking.services)
    tax = round(amount * tax_rate, 2)

    today = datetime.date.today().strftime("%Y%m%d")
    import uuid
    inv_number = f"WA-{today}-{uuid.uuid4().hex[:4].upper()}"

    inv = Invoice(
        booking_id=booking.id,
        invoice_number=inv_number,
        amount=amount,
        tax_amount=tax,
        total_amount=round(amount + tax, 2),
        status="draft",
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)

    return {
        "invoice_id": inv.id,
        "invoice_number": inv.invoice_number,
        "subtotal": amount,
        "tax": tax,
        "total": inv.total_amount,
        "status": "draft",
        "customer": f"{booking.customer.first_name} {booking.customer.last_name}" if booking.customer else "?",
        "message": "Invoice generated",
    }


def _mark_invoice_paid(db: Session, inp: dict) -> dict:
    inv = db.query(Invoice).filter(Invoice.id == inp["invoice_id"]).first()
    if not inv:
        return {"error": "Invoice not found"}
    inv.status = "paid"
    inv.paid_at = datetime.datetime.utcnow()
    db.commit()
    return {"invoice_id": inv.id, "status": "paid", "message": "Invoice marked as paid"}


def _get_dashboard_stats(db: Session, inp: dict) -> dict:
    today = datetime.date.today()
    week_start = today - datetime.timedelta(days=today.weekday())
    month_start = today.replace(day=1)

    todays_jobs = db.query(Booking).filter(Booking.booking_date == today).count()
    upcoming = db.query(Booking).filter(
        Booking.booking_date >= today,
        Booking.status.in_(["scheduled", "confirmed"]),
    ).count()
    total_customers = db.query(Customer).count()

    revenue_week = db.query(func.coalesce(func.sum(Invoice.total_amount), 0)).filter(
        Invoice.status == "paid",
        Invoice.paid_at >= datetime.datetime.combine(week_start, datetime.time.min),
    ).scalar()

    revenue_month = db.query(func.coalesce(func.sum(Invoice.total_amount), 0)).filter(
        Invoice.status == "paid",
        Invoice.paid_at >= datetime.datetime.combine(month_start, datetime.time.min),
    ).scalar()

    return {
        "todays_jobs": todays_jobs,
        "upcoming_bookings": upcoming,
        "total_customers": total_customers,
        "revenue_this_week": float(revenue_week),
        "revenue_this_month": float(revenue_month),
    }


def _save_customer_note(db: Session, inp: dict) -> dict:
    c = db.query(Customer).filter(Customer.id == inp["customer_id"]).first()
    if not c:
        return {"error": "Customer not found"}

    existing_notes = c.notes or ""
    new_note = inp["note"]
    c.notes = f"{existing_notes}\n{new_note}".strip() if existing_notes else new_note
    db.commit()

    _rebuild_customer_memory(db, c.id)
    return {"message": f"Note saved to {c.first_name} {c.last_name}'s profile"}


def _get_analytics(db: Session, inp: dict) -> dict:
    """Business analytics for the agent — avg ticket, revenue by category, trends."""
    days = inp.get("days", 30)
    cutoff = datetime.date.today() - datetime.timedelta(days=days)

    completed = db.query(Booking).options(
        joinedload(Booking.services),
    ).filter(
        Booking.status == "completed",
        Booking.booking_date >= cutoff,
    ).all()

    total_revenue = sum(b.total_amount or 0 for b in completed)
    total_jobs = len(completed)
    avg_ticket = round(total_revenue / total_jobs, 2) if total_jobs else 0.0

    rev_by_cat: dict[str, float] = {}
    svc_counts: dict[str, int] = {}
    for b in completed:
        for s in b.services:
            cat = s.category or "Uncategorized"
            rev_by_cat[cat] = rev_by_cat.get(cat, 0) + s.base_price
            svc_counts[s.name] = svc_counts.get(s.name, 0) + 1

    top_services = sorted(svc_counts.items(), key=lambda x: x[1], reverse=True)[:5]

    return {
        "period_days": days,
        "total_jobs_completed": total_jobs,
        "total_revenue": total_revenue,
        "avg_ticket_size": avg_ticket,
        "revenue_by_category": rev_by_cat,
        "top_services": [{"name": n, "count": c} for n, c in top_services],
    }


# ─── Integration Tool Handlers ───

def _send_sms(db: Session, inp: dict) -> dict:
    """Send an SMS to a customer via the gateway (Twilio)."""
    customer = db.query(Customer).filter(Customer.id == inp["customer_id"]).first()
    if not customer:
        return {"error": "Customer not found"}
    if not customer.phone:
        return {"error": "Customer has no phone number"}

    from integrations.gateway import message_gateway

    template_name = inp.get("template")
    if template_name:
        from integrations.twilio_sms import TEMPLATES
        template = TEMPLATES.get(template_name)
        if template:
            variables = inp.get("template_vars", {})
            variables.setdefault("customer_name", f"{customer.first_name}")
            variables.setdefault("business_name", os.getenv("BUSINESS_NAME", "WashAI"))
            try:
                message_text = template.format(**variables)
            except KeyError as e:
                return {"error": f"Missing template variable: {e}"}
        else:
            return {"error": f"Unknown template: {template_name}"}
    else:
        message_text = inp.get("message", "")

    if not message_text:
        return {"error": "No message text provided"}

    result = message_gateway.send_sms(customer.phone, message_text, customer_id=customer.id)
    return {
        "sent": result.get("success", False),
        "to": customer.phone,
        "message": message_text[:100] + "..." if len(message_text) > 100 else message_text,
        "detail": result,
    }


def _create_payment_link(db: Session, inp: dict) -> dict:
    """Create a Stripe payment link."""
    from integrations.gateway import message_gateway
    adapter = message_gateway.get_adapter("stripe")
    if not adapter or not adapter.is_configured():
        return {"error": "Stripe not configured. Set STRIPE_SECRET_KEY in .env"}

    result = adapter.create_payment_link(
        amount_cents=inp["amount_cents"],
        description=inp["description"],
        metadata={
            "customer_id": inp.get("customer_id"),
            "booking_id": inp.get("booking_id"),
            "invoice_id": inp.get("invoice_id"),
        },
    )
    return result


def _check_payment_status(db: Session, inp: dict) -> dict:
    """Check a Stripe payment link status."""
    from integrations.gateway import message_gateway
    adapter = message_gateway.get_adapter("stripe")
    if not adapter or not adapter.is_configured():
        return {"error": "Stripe not configured"}

    return adapter.check_payment_status(inp["payment_link_id"])


def _request_review(db: Session, inp: dict) -> dict:
    """Send a Google review request via SMS."""
    customer = db.query(Customer).filter(Customer.id == inp["customer_id"]).first()
    if not customer:
        return {"error": "Customer not found"}

    booking = db.query(Booking).filter(Booking.id == inp["booking_id"]).first()
    if not booking:
        return {"error": "Booking not found"}
    if booking.status != "completed":
        return {"error": "Can only request reviews for completed bookings"}

    review_url = os.getenv("GOOGLE_REVIEW_URL", "")
    if not review_url:
        return {"error": "GOOGLE_REVIEW_URL not set in .env"}

    from integrations.gateway import message_gateway
    from integrations.twilio_sms import TEMPLATES

    message = TEMPLATES["review_request"].format(
        customer_name=customer.first_name,
        business_name=os.getenv("BUSINESS_NAME", "WashAI"),
        review_url=review_url,
    )

    result = message_gateway.send_sms(customer.phone, message, customer_id=customer.id)
    return {
        "sent": result.get("success", False),
        "to": customer.phone,
        "message": "Review request sent" if result.get("success") else "Failed to send",
        "detail": result,
    }


def _reply_to_review(db: Session, inp: dict) -> dict:
    """Post a reply to a Google Business review."""
    from integrations.gateway import message_gateway
    adapter = message_gateway.get_adapter("google_business")
    if not adapter or not adapter.is_configured():
        return {"error": "Google Business not configured"}

    return adapter.reply_to_review(inp["review_id"], inp["reply_text"])


def _sync_booking_to_calendar(db: Session, inp: dict) -> dict:
    """Push a booking to Google Calendar."""
    booking = db.query(Booking).options(
        joinedload(Booking.customer), joinedload(Booking.vehicle), joinedload(Booking.services),
    ).filter(Booking.id == inp["booking_id"]).first()
    if not booking:
        return {"error": "Booking not found"}

    from integrations.gateway import message_gateway
    adapter = message_gateway.get_adapter("google_calendar")
    if not adapter or not adapter.is_configured():
        return {"error": "Google Calendar not configured"}

    customer_name = f"{booking.customer.first_name} {booking.customer.last_name}" if booking.customer else "?"
    vehicle = f"{booking.vehicle.year or ''} {booking.vehicle.make} {booking.vehicle.model}".strip() if booking.vehicle else ""
    services = ", ".join(s.name for s in booking.services)
    duration = sum(s.duration_minutes for s in booking.services) or 60

    return adapter.create_event(
        title=f"{customer_name} — {services}",
        date=str(booking.booking_date),
        time=str(booking.booking_time),
        duration_minutes=duration,
        location=booking.address or "",
        description=f"Vehicle: {vehicle}\nServices: {services}\nTotal: ${booking.total_amount:.2f}\nNotes: {booking.notes or 'none'}",
    )


def _check_calendar_availability(db: Session, inp: dict) -> dict:
    """Check Google Calendar for available slots."""
    from integrations.gateway import message_gateway
    adapter = message_gateway.get_adapter("google_calendar")
    if not adapter or not adapter.is_configured():
        return {"error": "Google Calendar not configured"}

    return adapter.get_available_slots(
        date=inp["date"],
        duration_minutes=inp.get("duration_minutes", 60),
    )


def _get_message_history(db: Session, inp: dict) -> dict:
    """Get conversation history for a customer across all channels."""
    from integrations.message_log import MessageLog
    limit = inp.get("limit", 20)

    messages = db.query(MessageLog).filter(
        MessageLog.customer_id == inp["customer_id"],
    ).order_by(MessageLog.created_at.desc()).limit(limit).all()

    return {
        "customer_id": inp["customer_id"],
        "messages": [
            {
                "channel": m.channel,
                "direction": m.direction,
                "content": m.content,
                "timestamp": m.created_at.isoformat() if m.created_at else "",
                "status": m.status,
            }
            for m in reversed(messages)
        ],
        "total": len(messages),
    }


# ─── Data Import Tool Handlers ───

def _get_import_status(db: Session, inp: dict) -> dict:
    """Summarize the customer database including import source breakdown."""
    total = db.query(Customer).count()

    source_filter = inp.get("lead_source_filter")
    if source_filter:
        filtered = db.query(Customer).filter(Customer.lead_source == source_filter).count()
        return {
            "total_customers": total,
            "filtered_source": source_filter,
            "filtered_count": filtered,
        }

    source_counts = (
        db.query(Customer.lead_source, func.count(Customer.id))
        .group_by(Customer.lead_source)
        .all()
    )

    sources = {
        (src or "manual"): count
        for src, count in source_counts
    }

    recent_imports = db.query(Customer).filter(
        Customer.lead_source.like("import_%"),
    ).order_by(Customer.created_at.desc()).limit(5).all()

    return {
        "total_customers": total,
        "by_source": sources,
        "recent_imports": [
            {
                "id": c.id,
                "name": f"{c.first_name} {c.last_name}",
                "phone": c.phone,
                "source": c.lead_source,
                "created": c.created_at.isoformat() if c.created_at else "",
            }
            for c in recent_imports
        ],
    }


def _find_duplicate_customers(db: Session, inp: dict) -> dict:
    """Find potential duplicate customers by phone number."""
    all_customers = db.query(Customer).all()

    phone_map: dict[str, list] = {}
    for c in all_customers:
        if c.phone:
            normalized = c.phone.replace("-", "").replace(" ", "").replace("(", "").replace(")", "")
            if len(normalized) >= 7:
                key = normalized[-7:]
                if key not in phone_map:
                    phone_map[key] = []
                phone_map[key].append(c)

    duplicates = []
    for key, group in phone_map.items():
        if len(group) >= 2:
            duplicates.append({
                "match_key": f"phone ending {key}",
                "customers": [
                    {
                        "id": c.id,
                        "name": f"{c.first_name} {c.last_name}",
                        "phone": c.phone,
                        "email": c.email,
                        "source": c.lead_source,
                    }
                    for c in group
                ],
            })

    return {
        "total_customers": len(all_customers),
        "duplicate_groups": duplicates,
        "duplicate_count": sum(len(g["customers"]) - 1 for g in duplicates),
    }


def _merge_customers(db: Session, inp: dict) -> dict:
    """Merge two customer records — moves all data to primary, deletes secondary."""
    primary = db.query(Customer).filter(Customer.id == inp["primary_customer_id"]).first()
    secondary = db.query(Customer).filter(Customer.id == inp["secondary_customer_id"]).first()

    if not primary:
        return {"error": f"Primary customer #{inp['primary_customer_id']} not found"}
    if not secondary:
        return {"error": f"Secondary customer #{inp['secondary_customer_id']} not found"}
    if primary.id == secondary.id:
        return {"error": "Cannot merge a customer with itself"}

    moved_vehicles = 0
    for v in secondary.vehicles:
        v.customer_id = primary.id
        moved_vehicles += 1

    moved_bookings = 0
    for b in secondary.bookings:
        b.customer_id = primary.id
        moved_bookings += 1

    from integrations.message_log import MessageLog
    moved_messages = db.query(MessageLog).filter(
        MessageLog.customer_id == secondary.id,
    ).update({"customer_id": primary.id})

    if secondary.notes and secondary.notes.strip():
        existing = primary.notes or ""
        primary.notes = f"{existing}\n[Merged from {secondary.first_name} {secondary.last_name}] {secondary.notes}".strip()

    if not primary.email and secondary.email:
        primary.email = secondary.email
    if not primary.address and secondary.address:
        primary.address = secondary.address

    db.delete(secondary)
    db.commit()

    _rebuild_customer_memory(db, primary.id)

    return {
        "message": (
            f"Merged {secondary.first_name} {secondary.last_name} into "
            f"{primary.first_name} {primary.last_name}"
        ),
        "primary_id": primary.id,
        "moved_vehicles": moved_vehicles,
        "moved_bookings": moved_bookings,
        "moved_messages": moved_messages,
    }


# ─── Memory Sync ───

def _rebuild_customer_memory(db: Session, customer_id: int):
    """Rebuild a customer's Markdown memory file from current DB state."""
    c = db.query(Customer).filter(Customer.id == customer_id).first()
    if not c:
        return

    vehicles = db.query(Vehicle).filter(Vehicle.customer_id == c.id).all()
    bookings = db.query(Booking).options(
        joinedload(Booking.services), joinedload(Booking.vehicle),
    ).filter(Booking.customer_id == c.id).order_by(Booking.booking_date.desc()).all()

    customer_data = {
        "first_name": c.first_name, "last_name": c.last_name,
        "phone": c.phone, "email": c.email,
        "address": c.address, "city": c.city, "state": c.state, "zip_code": c.zip_code,
        "notes": c.notes,
    }
    vehicles_data = [
        {"year": v.year, "make": v.make, "model": v.model, "color": v.color,
         "license_plate": v.license_plate, "vin": v.vin, "notes": v.notes}
        for v in vehicles
    ]
    bookings_data = [
        {
            "booking_date": str(b.booking_date), "status": b.status,
            "total_amount": b.total_amount,
            "services": [{"name": s.name} for s in b.services],
            "vehicle": {"make": b.vehicle.make, "model": b.vehicle.model} if b.vehicle else None,
        }
        for b in bookings
    ]

    save_customer_memory(customer_id, customer_data, vehicles_data, bookings_data)


# ─── Tool Router ───

TOOL_HANDLERS = {
    "search_customers": _search_customers,
    "get_customer_profile": _get_customer_profile,
    "create_customer": _create_customer,
    "update_customer": _update_customer,
    "add_vehicle": _add_vehicle,
    "list_services": _list_services,
    "get_schedule": _get_schedule,
    "create_booking": _create_booking,
    "update_booking_status": _update_booking_status,
    "get_todays_jobs": _get_todays_jobs,
    "generate_invoice": _generate_invoice,
    "mark_invoice_paid": _mark_invoice_paid,
    "get_dashboard_stats": _get_dashboard_stats,
    "save_customer_note": _save_customer_note,
    "get_analytics": _get_analytics,
    # Integration tools
    "send_sms": _send_sms,
    "create_payment_link": _create_payment_link,
    "check_payment_status": _check_payment_status,
    "request_review": _request_review,
    "reply_to_review": _reply_to_review,
    "sync_booking_to_calendar": _sync_booking_to_calendar,
    "check_calendar_availability": _check_calendar_availability,
    "get_message_history": _get_message_history,
    # Data import tools
    "get_import_status": _get_import_status,
    "find_duplicate_customers": _find_duplicate_customers,
    "merge_customers": _merge_customers,
}


def _summarize_result(result: dict) -> str:
    """Short summary for the activity log (avoids logging full DB dumps)."""
    if "error" in result:
        return f"Error: {result['error']}"
    if "message" in result:
        return result["message"]
    if "customers" in result:
        return f"Found {len(result['customers'])} customer(s)"
    if "services" in result:
        return f"{len(result['services'])} services listed"
    if "schedule" in result:
        return f"{len(result['schedule'])} bookings on schedule"
    return "OK"
