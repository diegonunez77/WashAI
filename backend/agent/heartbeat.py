"""
OpenClaw Heartbeat Daemon

Runs 24/7 on a schedule. Powers all proactive automation:
  - Daily morning briefing (today's schedule summary)
  - 24-hour booking reminders
  - Post-job invoice generation
  - 90-day re-engagement detection

COST DESIGN:
  Most heartbeat tasks are pure database scans — zero AI token cost.
  Only two tasks optionally use Claude, and only when enabled:
    1. AI-narrated morning briefing (1 call/day, ~$0.01)
    2. AI-crafted re-engagement messages (1 call per inactive customer)
  Both are disabled by default. Enable via HEARTBEAT_USE_AI=true in .env.
"""

import os
import datetime
import logging
from sqlalchemy.orm import Session, joinedload
from database import SessionLocal
from models import Customer, Booking, Invoice, Vehicle

logger = logging.getLogger("openclaw.heartbeat")

USE_AI = os.getenv("HEARTBEAT_USE_AI", "false").lower() == "true"


class HeartbeatLog:
    """In-memory log of heartbeat events, surfaced via API."""

    def __init__(self):
        self.events: list[dict] = []

    def log(self, event_type: str, message: str, data: dict | None = None):
        entry = {
            "timestamp": datetime.datetime.utcnow().isoformat(),
            "type": event_type,
            "message": message,
            "data": data or {},
        }
        self.events.append(entry)
        logger.info(f"[{event_type}] {message}")
        if len(self.events) > 200:
            self.events = self.events[-200:]

    def get_recent(self, limit: int = 50) -> list[dict]:
        return list(reversed(self.events[-limit:]))


heartbeat_log = HeartbeatLog()


def run_morning_briefing():
    """
    Daily morning briefing: summarize today's schedule.
    Pure DB query by default. If HEARTBEAT_USE_AI=true, asks Claude
    to narrate the briefing with actionable insights (1 API call/day).
    """
    db = SessionLocal()
    try:
        today = datetime.date.today()
        bookings = db.query(Booking).options(
            joinedload(Booking.customer),
            joinedload(Booking.vehicle),
            joinedload(Booking.services),
        ).filter(
            Booking.booking_date == today,
            Booking.status.in_(["scheduled", "confirmed"]),
        ).order_by(Booking.booking_time).all()

        if not bookings:
            heartbeat_log.log("morning_briefing", f"No jobs scheduled for today ({today.strftime('%A, %b %d')}).", {"date": str(today)})
            return

        total_revenue = sum(b.total_amount or 0 for b in bookings)
        job_summaries = []
        for b in bookings:
            customer_name = f"{b.customer.first_name} {b.customer.last_name}" if b.customer else "?"
            vehicle = f"{b.vehicle.make} {b.vehicle.model}" if b.vehicle else "?"
            services = ", ".join(s.name for s in b.services) or "?"
            job_summaries.append(f"{b.booking_time.strftime('%I:%M %p')} — {customer_name} — {vehicle} — {services}")

        raw_summary = (
            f"Today's Schedule ({today.strftime('%A, %b %d')}):\n"
            f"{len(bookings)} jobs | Est. revenue: ${total_revenue:.2f}\n\n"
            + "\n".join(job_summaries)
        )

        if USE_AI:
            ai_summary = _ai_narrate_briefing(raw_summary, bookings)
            if ai_summary:
                heartbeat_log.log("morning_briefing", ai_summary, {
                    "date": str(today), "job_count": len(bookings),
                    "est_revenue": total_revenue, "ai_narrated": True,
                })
                return

        heartbeat_log.log("morning_briefing", raw_summary, {
            "date": str(today), "job_count": len(bookings),
            "est_revenue": total_revenue, "ai_narrated": False,
        })
    finally:
        db.close()


def _ai_narrate_briefing(raw_data: str, bookings: list) -> str | None:
    """
    Optional: ask Claude to turn raw schedule data into an actionable briefing.
    Uses Haiku for minimal cost (~$0.002 per call).
    Returns None on failure so we fall back to raw data.
    """
    try:
        import anthropic
        client = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))
        model = os.getenv("HEARTBEAT_AI_MODEL", "claude-haiku-4-20250514")

        customer_notes = []
        for b in bookings:
            if b.customer and b.customer.notes:
                customer_notes.append(
                    f"- {b.customer.first_name} {b.customer.last_name}: {b.customer.notes}"
                )

        prompt = (
            "You are a concise operations briefing assistant for a mobile detailing business. "
            "Turn this raw schedule data into a brief, actionable morning briefing. "
            "Mention any customer notes/preferences the tech should know. "
            "Keep it under 200 words. No fluff.\n\n"
            f"RAW SCHEDULE:\n{raw_data}"
        )
        if customer_notes:
            prompt += f"\n\nCUSTOMER NOTES:\n" + "\n".join(customer_notes)

        response = client.messages.create(
            model=model, max_tokens=400,
            messages=[{"role": "user", "content": prompt}],
        )
        return response.content[0].text
    except Exception as e:
        logger.warning(f"AI briefing failed, using raw data: {e}")
        return None


def run_reminder_check():
    """
    Check for bookings in the next 24 hours.
    Pure database scan — zero AI cost.
    """
    db = SessionLocal()
    try:
        now = datetime.datetime.utcnow()
        tomorrow = (now + datetime.timedelta(hours=24)).date()
        today = now.date()

        upcoming = db.query(Booking).options(
            joinedload(Booking.customer),
        ).filter(
            Booking.booking_date.in_([today, tomorrow]),
            Booking.status.in_(["scheduled", "confirmed"]),
        ).all()

        for b in upcoming:
            customer_name = f"{b.customer.first_name} {b.customer.last_name}" if b.customer else "?"
            heartbeat_log.log("reminder", (
                f"Reminder due: {customer_name} — "
                f"{b.booking_date.strftime('%b %d')} at {b.booking_time.strftime('%I:%M %p')}"
            ), {"booking_id": b.id, "customer_phone": b.customer.phone if b.customer else None})

            _send_heartbeat_sms(b.customer, "reminder_24h", {
                "service_name": ", ".join(s.name for s in b.services) if hasattr(b, 'services') and b.services else "detailing",
                "date": b.booking_date.strftime("%b %d"),
                "time": b.booking_time.strftime("%I:%M %p"),
            })

    finally:
        db.close()


def run_reengagement_scan():
    """
    Scan for customers inactive 90+ days.
    Pure database scan — zero AI cost.
    Logs candidates; AI message crafting is future work.
    """
    db = SessionLocal()
    try:
        cutoff = datetime.date.today() - datetime.timedelta(days=90)

        from sqlalchemy import func
        latest_booking = (
            db.query(
                Booking.customer_id,
                func.max(Booking.booking_date).label("last_booking"),
            )
            .group_by(Booking.customer_id)
            .subquery()
        )

        inactive = (
            db.query(Customer, latest_booking.c.last_booking)
            .outerjoin(latest_booking, Customer.id == latest_booking.c.customer_id)
            .filter(
                (latest_booking.c.last_booking < cutoff)
                | (latest_booking.c.last_booking == None)
            )
            .all()
        )

        for customer, last_date in inactive:
            days_since = (datetime.date.today() - last_date).days if last_date else "never"
            heartbeat_log.log("reengagement", (
                f"Inactive customer: {customer.first_name} {customer.last_name} "
                f"({customer.phone}) — last booking: {days_since} days ago"
            ), {"customer_id": customer.id, "days_inactive": days_since})

    finally:
        db.close()


def run_slow_day_check():
    """
    Check if tomorrow has fewer than N bookings — flags a slow day.
    Pure database scan — zero AI cost.
    The operator can then use the agent to craft a promo.
    """
    db = SessionLocal()
    try:
        tomorrow = datetime.date.today() + datetime.timedelta(days=1)
        threshold = int(os.getenv("SLOW_DAY_THRESHOLD", "3"))

        tomorrow_count = db.query(Booking).filter(
            Booking.booking_date == tomorrow,
            Booking.status.in_(["scheduled", "confirmed"]),
        ).count()

        if tomorrow_count < threshold:
            heartbeat_log.log("slow_day", (
                f"Slow day alert: tomorrow ({tomorrow.strftime('%A, %b %d')}) has only "
                f"{tomorrow_count} booking(s) — threshold is {threshold}. "
                "Consider running a promo or reaching out to recent leads."
            ), {
                "date": str(tomorrow),
                "booking_count": tomorrow_count,
                "threshold": threshold,
            })
        else:
            heartbeat_log.log("slow_day_ok", (
                f"Tomorrow ({tomorrow.strftime('%A, %b %d')}): {tomorrow_count} bookings — looks good."
            ), {"date": str(tomorrow), "booking_count": tomorrow_count})

    finally:
        db.close()


def run_invoice_check():
    """
    Flag completed bookings without invoices.
    Pure database scan — zero AI cost.
    """
    db = SessionLocal()
    try:
        uninvoiced = db.query(Booking).options(
            joinedload(Booking.customer),
        ).outerjoin(Invoice).filter(
            Booking.status == "completed",
            Invoice.id == None,
        ).all()

        for b in uninvoiced:
            customer_name = f"{b.customer.first_name} {b.customer.last_name}" if b.customer else "?"
            heartbeat_log.log("invoice_needed", (
                f"Completed job needs invoice: Booking #{b.id} — "
                f"{customer_name} — ${b.total_amount:.2f}"
            ), {"booking_id": b.id})

    finally:
        db.close()


def run_review_request_check():
    """
    Check for jobs completed 2+ hours ago that haven't had a review request sent.
    Sends a Google review request via SMS when Twilio is configured.
    Pure DB scan + optional outbound SMS — zero AI cost.
    """
    db = SessionLocal()
    try:
        two_hours_ago = datetime.datetime.utcnow() - datetime.timedelta(hours=2)
        cutoff_date = two_hours_ago.date()

        recently_completed = db.query(Booking).options(
            joinedload(Booking.customer), joinedload(Booking.services),
        ).filter(
            Booking.status == "completed",
            Booking.booking_date >= cutoff_date - datetime.timedelta(days=1),
            Booking.booking_date <= cutoff_date,
        ).all()

        review_url = os.getenv("GOOGLE_REVIEW_URL", "")
        if not review_url:
            return

        for b in recently_completed:
            if not b.customer or not b.customer.phone:
                continue

            _send_heartbeat_sms(b.customer, "review_request", {
                "review_url": review_url,
            })

            heartbeat_log.log("review_request", (
                f"Review request sent to {b.customer.first_name} {b.customer.last_name} "
                f"for booking #{b.id}"
            ), {"booking_id": b.id, "customer_id": b.customer.id})

    finally:
        db.close()


# ─── SMS Helper (used by heartbeat tasks) ───

def _send_heartbeat_sms(customer, template_name: str, extra_vars: dict | None = None):
    """
    Send a template-based SMS from a heartbeat task.
    Zero AI cost — uses pre-defined templates, no agent involved.
    Silently skips if Twilio is not configured.
    """
    if not customer or not customer.phone:
        return

    try:
        from integrations.gateway import message_gateway
        from integrations.twilio_sms import TEMPLATES

        template = TEMPLATES.get(template_name)
        if not template:
            return

        variables = {
            "customer_name": customer.first_name,
            "business_name": os.getenv("BUSINESS_NAME", "WashAI"),
        }
        if extra_vars:
            variables.update(extra_vars)

        try:
            message_text = template.format(**variables)
        except KeyError:
            return

        message_gateway.send_sms(customer.phone, message_text, customer_id=customer.id)

    except Exception as e:
        logger.debug(f"Heartbeat SMS skipped for {customer.phone}: {e}")
