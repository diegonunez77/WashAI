"""
WashAI Backend — OpenClaw-Powered Operations Platform

Two tiers of endpoints, designed to minimize AI token cost:

  TIER 1 — Direct DB (zero AI cost):
    /api/dashboard, /api/customers, /api/vehicles, /api/services,
    /api/bookings, /api/invoices
    These are standard CRUD — the frontend hits them directly for all
    reads, simple writes, status updates, and invoice generation.

  TIER 2 — AI Agent (Claude API cost per call):
    /api/agent/chat
    Reserved for tasks that genuinely need AI reasoning: natural language
    booking, fuzzy lookups, upsell analysis, multi-step workflows, and
    business intelligence questions.

  HEARTBEAT — Mostly free, optionally AI:
    /api/agent/heartbeat-log, /api/agent/run-heartbeat
    All heartbeat tasks are pure DB scans by default. Set HEARTBEAT_USE_AI=true
    in .env to enable Claude-narrated morning briefings (~$0.002/day with Haiku).

Run with: uvicorn main:app --reload --port 8000
"""

import os
import datetime
import uuid
import logging
from typing import Optional
from contextlib import asynccontextmanager

from dotenv import load_dotenv
load_dotenv()

from fastapi import FastAPI, Depends, HTTPException, Query, Request, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import PlainTextResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session, joinedload
from sqlalchemy import func

from database import engine, get_db, Base
from models import Customer, Vehicle, Service, Booking, Invoice, booking_services
from integrations.message_log import MessageLog
from schemas import (
    CustomerCreate, CustomerRead,
    VehicleCreate, VehicleRead,
    ServiceCreate, ServiceRead,
    BookingCreate, BookingRead, BookingStatusUpdate,
    InvoiceCreate, InvoiceRead, InvoiceStatusUpdate,
    DashboardStats, BookingConflict, AnalyticsResponse,
    MessageLogRead, GatewayHealthResponse,
)

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("washai")


def _sync_customer_memory(db: Session, customer_id: int):
    """Rebuild a customer's memory file after CRUD writes — keeps agent context in sync."""
    try:
        from agent.core import _rebuild_customer_memory
        _rebuild_customer_memory(db, customer_id)
    except Exception as e:
        logger.warning(f"Memory sync failed for customer {customer_id}: {e}")


def _auto_sync_calendar(db: Session, booking_id: int):
    """Push a booking to Google Calendar if the adapter is configured."""
    try:
        from integrations.gateway import message_gateway
        adapter = message_gateway.get_adapter("google_calendar")
        if not adapter or not adapter.is_configured():
            return
        booking = db.query(Booking).options(
            joinedload(Booking.customer), joinedload(Booking.vehicle), joinedload(Booking.services),
        ).filter(Booking.id == booking_id).first()
        if not booking:
            return
        customer_name = f"{booking.customer.first_name} {booking.customer.last_name}" if booking.customer else "?"
        vehicle = f"{booking.vehicle.year or ''} {booking.vehicle.make} {booking.vehicle.model}".strip() if booking.vehicle else ""
        services = ", ".join(s.name for s in booking.services)
        duration = sum(s.duration_minutes for s in booking.services) or 60
        adapter.create_event(
            title=f"{customer_name} — {services}",
            date=str(booking.booking_date),
            time=str(booking.booking_time),
            duration_minutes=duration,
            location=booking.address or "",
            description=f"Vehicle: {vehicle}\nServices: {services}\nTotal: ${booking.total_amount:.2f}",
        )
    except Exception as e:
        logger.warning(f"Calendar sync failed for booking {booking_id}: {e}")


def check_booking_conflicts(
    db: Session,
    booking_date: datetime.date,
    booking_time: datetime.time,
    duration_minutes: int,
    exclude_booking_id: int | None = None,
) -> list[dict]:
    """
    Check for overlapping bookings on a given date/time window.
    Returns a list of conflicting booking dicts (empty = no conflicts).
    """
    day_bookings = db.query(Booking).options(
        joinedload(Booking.customer), joinedload(Booking.services),
    ).filter(
        Booking.booking_date == booking_date,
        Booking.status.notin_(["cancelled", "no_show"]),
    ).all()

    if exclude_booking_id:
        day_bookings = [b for b in day_bookings if b.id != exclude_booking_id]

    new_start = datetime.datetime.combine(booking_date, booking_time)
    new_end = new_start + datetime.timedelta(minutes=duration_minutes)

    conflicts = []
    for b in day_bookings:
        existing_start = datetime.datetime.combine(b.booking_date, b.booking_time)
        existing_duration = sum(s.duration_minutes for s in b.services) or 60
        existing_end = existing_start + datetime.timedelta(minutes=existing_duration)

        if new_start < existing_end and new_end > existing_start:
            customer_name = f"{b.customer.first_name} {b.customer.last_name}" if b.customer else "?"
            conflicts.append({
                "booking_id": b.id,
                "customer_name": customer_name,
                "time": b.booking_time.strftime("%H:%M"),
                "end_time": existing_end.strftime("%H:%M"),
                "services": [s.name for s in b.services],
            })

    return conflicts


# ═══════════════════════════════════════════
#  AGENT SESSION MANAGEMENT
# ═══════════════════════════════════════════

agent_sessions: dict = {}


def get_or_create_agent(session_id: str):
    """
    Lazy-initialize an OpenClaw agent for a given session.
    Returns None with error message if API key isn't configured.
    """
    if session_id in agent_sessions:
        return agent_sessions[session_id], None

    try:
        from agent.core import OpenClawAgent
        agent = OpenClawAgent()
        agent_sessions[session_id] = agent
        return agent, None
    except RuntimeError as e:
        return None, str(e)


# ═══════════════════════════════════════════
#  HEARTBEAT SCHEDULER
# ═══════════════════════════════════════════

scheduler = None


def start_heartbeat():
    """Start the APScheduler heartbeat daemon for proactive automations."""
    global scheduler
    if os.getenv("HEARTBEAT_ENABLED", "true").lower() != "true":
        logger.info("Heartbeat disabled by config")
        return

    try:
        from apscheduler.schedulers.background import BackgroundScheduler
        from agent.heartbeat import (
            run_morning_briefing, run_reminder_check,
            run_reengagement_scan, run_invoice_check,
            run_slow_day_check, run_review_request_check,
        )

        scheduler = BackgroundScheduler()
        interval = int(os.getenv("HEARTBEAT_INTERVAL_MINUTES", "30"))

        scheduler.add_job(run_morning_briefing, "cron", hour=7, minute=0, id="morning_briefing")
        scheduler.add_job(run_reminder_check, "interval", minutes=interval, id="reminder_check")
        scheduler.add_job(run_reengagement_scan, "cron", hour=9, minute=0, id="reengagement_scan")
        scheduler.add_job(run_invoice_check, "interval", minutes=60, id="invoice_check")
        scheduler.add_job(run_slow_day_check, "cron", hour=17, minute=0, id="slow_day_check")
        scheduler.add_job(run_review_request_check, "interval", minutes=120, id="review_request_check")

        scheduler.start()
        logger.info(f"Heartbeat daemon started (interval: {interval}min)")

        run_morning_briefing()
        run_reminder_check()
        run_invoice_check()
        run_slow_day_check()

    except Exception as e:
        logger.warning(f"Heartbeat startup failed: {e}")


def _init_gateway():
    """Register all configured integration adapters with the message gateway."""
    from integrations.gateway import message_gateway
    try:
        from integrations.twilio_sms import TwilioAdapter
        message_gateway.register_adapter(TwilioAdapter())
    except Exception as e:
        logger.info(f"Twilio adapter not loaded: {e}")
    try:
        from integrations.stripe_pay import StripeAdapter
        message_gateway.register_adapter(StripeAdapter())
    except Exception as e:
        logger.info(f"Stripe adapter not loaded: {e}")
    try:
        from integrations.google_business import GoogleBusinessAdapter
        message_gateway.register_adapter(GoogleBusinessAdapter())
    except Exception as e:
        logger.info(f"Google Business adapter not loaded: {e}")
    try:
        from integrations.google_calendar import GoogleCalendarAdapter
        message_gateway.register_adapter(GoogleCalendarAdapter())
    except Exception as e:
        logger.info(f"Google Calendar adapter not loaded: {e}")
    logger.info(f"Gateway active channels: {message_gateway.active_channels}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    Base.metadata.create_all(bind=engine)
    _init_gateway()
    start_heartbeat()
    yield
    if scheduler:
        scheduler.shutdown(wait=False)


# ═══════════════════════════════════════════
#  FASTAPI APP
# ═══════════════════════════════════════════

app = FastAPI(
    title="WashAI",
    version="0.1.0",
    description="OpenClaw-powered mobile detailing operations platform",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ═══════════════════════════════════════════
#  AGENT ENDPOINTS (Primary Interface)
# ═══════════════════════════════════════════

class ChatRequest(BaseModel):
    message: str
    session_id: str = "default"

class ChatResponse(BaseModel):
    response: str
    tool_calls: list = []
    session_id: str


@app.post("/api/agent/chat", response_model=ChatResponse)
def agent_chat(req: ChatRequest):
    """
    Primary interface — send a message to the OpenClaw agent.
    The agent will reason about the message, call tools as needed
    (search customers, create bookings, generate invoices, etc.),
    and return a natural language response.
    """
    agent, error = get_or_create_agent(req.session_id)
    if not agent:
        raise HTTPException(503, detail=error)

    try:
        result = agent.chat(req.message)
        return ChatResponse(
            response=result["response"],
            tool_calls=result["tool_calls"],
            session_id=req.session_id,
        )
    except Exception as e:
        logger.error(f"Agent chat error: {e}")
        raise HTTPException(500, detail=f"Agent error: {str(e)}")


@app.post("/api/agent/reset")
def agent_reset(session_id: str = "default"):
    """Reset agent conversation history for a fresh session."""
    if session_id in agent_sessions:
        agent_sessions[session_id].reset()
    return {"message": "Session reset", "session_id": session_id}


@app.get("/api/agent/status")
def agent_status():
    """Check agent health: API key configured, active sessions, heartbeat status."""
    has_key = bool(os.getenv("ANTHROPIC_API_KEY"))
    return {
        "agent_available": has_key,
        "model": os.getenv("CLAUDE_MODEL", "claude-sonnet-4-20250514"),
        "active_sessions": len(agent_sessions),
        "heartbeat_running": scheduler is not None and scheduler.running if scheduler else False,
        "skills_loaded": _count_skills(),
    }


@app.get("/api/agent/heartbeat-log")
def get_heartbeat_log(limit: int = 50):
    """Get recent heartbeat events (morning briefings, reminders, alerts)."""
    from agent.heartbeat import heartbeat_log
    return {"events": heartbeat_log.get_recent(limit)}


@app.post("/api/agent/run-heartbeat")
def trigger_heartbeat():
    """Manually trigger all heartbeat checks (for testing)."""
    from agent.heartbeat import (
        run_morning_briefing, run_reminder_check,
        run_reengagement_scan, run_invoice_check,
        run_slow_day_check, run_review_request_check,
    )
    run_morning_briefing()
    run_reminder_check()
    run_reengagement_scan()
    run_invoice_check()
    run_slow_day_check()
    run_review_request_check()
    return {"message": "Heartbeat tasks executed"}


def _count_skills() -> int:
    from pathlib import Path
    skills_dir = Path(__file__).parent / "skills"
    return len(list(skills_dir.glob("*.md"))) if skills_dir.exists() else 0


# ═══════════════════════════════════════════
#  DASHBOARD
# ═══════════════════════════════════════════

@app.get("/api/dashboard", response_model=DashboardStats)
def get_dashboard(db: Session = Depends(get_db)):
    """Aggregate stats for the dashboard overview."""
    today = datetime.date.today()
    tomorrow = today + datetime.timedelta(days=1)
    week_start = today - datetime.timedelta(days=today.weekday())
    month_start = today.replace(day=1)

    todays_jobs = db.query(Booking).filter(Booking.booking_date == today).count()
    tomorrows_jobs = db.query(Booking).filter(
        Booking.booking_date == tomorrow,
        Booking.status.in_(["scheduled", "confirmed"]),
    ).count()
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

    completed_week = db.query(Booking).filter(
        Booking.status == "completed",
        Booking.booking_date >= week_start,
    ).count()

    pending_invoices = db.query(Invoice).filter(
        Invoice.status.in_(["draft", "sent"]),
    ).count()

    return DashboardStats(
        todays_jobs=todays_jobs,
        tomorrows_jobs=tomorrows_jobs,
        upcoming_bookings=upcoming,
        total_customers=total_customers,
        revenue_this_week=float(revenue_week),
        revenue_this_month=float(revenue_month),
        completed_jobs_this_week=completed_week,
        pending_invoices=pending_invoices,
    )


# ═══════════════════════════════════════════
#  CUSTOMERS
# ═══════════════════════════════════════════

@app.get("/api/customers", response_model=list[CustomerRead])
def list_customers(search: Optional[str] = Query(None), db: Session = Depends(get_db)):
    q = db.query(Customer).order_by(Customer.created_at.desc())
    if search:
        pattern = f"%{search}%"
        q = q.filter(
            (Customer.first_name.ilike(pattern))
            | (Customer.last_name.ilike(pattern))
            | (Customer.phone.ilike(pattern))
            | (Customer.email.ilike(pattern))
        )
    return q.all()


@app.get("/api/customers/{customer_id}", response_model=CustomerRead)
def get_customer(customer_id: int, db: Session = Depends(get_db)):
    c = db.query(Customer).filter(Customer.id == customer_id).first()
    if not c:
        raise HTTPException(404, "Customer not found")
    return c


@app.post("/api/customers", response_model=CustomerRead)
def create_customer(data: CustomerCreate, db: Session = Depends(get_db)):
    c = Customer(**data.model_dump())
    db.add(c)
    db.commit()
    db.refresh(c)
    _sync_customer_memory(db, c.id)
    return c


@app.put("/api/customers/{customer_id}", response_model=CustomerRead)
def update_customer(customer_id: int, data: CustomerCreate, db: Session = Depends(get_db)):
    c = db.query(Customer).filter(Customer.id == customer_id).first()
    if not c:
        raise HTTPException(404, "Customer not found")
    for k, v in data.model_dump().items():
        setattr(c, k, v)
    db.commit()
    db.refresh(c)
    _sync_customer_memory(db, c.id)
    return c


@app.delete("/api/customers/{customer_id}")
def delete_customer(customer_id: int, db: Session = Depends(get_db)):
    c = db.query(Customer).filter(Customer.id == customer_id).first()
    if not c:
        raise HTTPException(404, "Customer not found")
    db.delete(c)
    db.commit()
    return {"ok": True}


# ═══════════════════════════════════════════
#  VEHICLES
# ═══════════════════════════════════════════

@app.get("/api/vehicles", response_model=list[VehicleRead])
def list_vehicles(customer_id: Optional[int] = None, db: Session = Depends(get_db)):
    q = db.query(Vehicle)
    if customer_id:
        q = q.filter(Vehicle.customer_id == customer_id)
    return q.order_by(Vehicle.created_at.desc()).all()


@app.post("/api/vehicles", response_model=VehicleRead)
def create_vehicle(data: VehicleCreate, db: Session = Depends(get_db)):
    v = Vehicle(**data.model_dump())
    db.add(v)
    db.commit()
    db.refresh(v)
    _sync_customer_memory(db, v.customer_id)
    return v


@app.delete("/api/vehicles/{vehicle_id}")
def delete_vehicle(vehicle_id: int, db: Session = Depends(get_db)):
    v = db.query(Vehicle).filter(Vehicle.id == vehicle_id).first()
    if not v:
        raise HTTPException(404, "Vehicle not found")
    customer_id = v.customer_id
    db.delete(v)
    db.commit()
    _sync_customer_memory(db, customer_id)
    return {"ok": True}


# ═══════════════════════════════════════════
#  SERVICES
# ═══════════════════════════════════════════

@app.get("/api/services", response_model=list[ServiceRead])
def list_services(active_only: bool = False, db: Session = Depends(get_db)):
    q = db.query(Service)
    if active_only:
        q = q.filter(Service.is_active == True)
    return q.order_by(Service.name).all()


@app.post("/api/services", response_model=ServiceRead)
def create_service(data: ServiceCreate, db: Session = Depends(get_db)):
    s = Service(**data.model_dump())
    db.add(s)
    db.commit()
    db.refresh(s)
    return s


@app.put("/api/services/{service_id}", response_model=ServiceRead)
def update_service(service_id: int, data: ServiceCreate, db: Session = Depends(get_db)):
    s = db.query(Service).filter(Service.id == service_id).first()
    if not s:
        raise HTTPException(404, "Service not found")
    for k, v in data.model_dump().items():
        setattr(s, k, v)
    db.commit()
    db.refresh(s)
    return s


@app.delete("/api/services/{service_id}")
def delete_service(service_id: int, db: Session = Depends(get_db)):
    s = db.query(Service).filter(Service.id == service_id).first()
    if not s:
        raise HTTPException(404, "Service not found")
    db.delete(s)
    db.commit()
    return {"ok": True}


# ═══════════════════════════════════════════
#  BOOKINGS
# ═══════════════════════════════════════════

@app.get("/api/bookings", response_model=list[BookingRead])
def list_bookings(
    status: Optional[str] = None,
    date_from: Optional[datetime.date] = None,
    date_to: Optional[datetime.date] = None,
    customer_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    q = db.query(Booking).options(
        joinedload(Booking.customer),
        joinedload(Booking.vehicle),
        joinedload(Booking.services),
    )
    if status:
        q = q.filter(Booking.status == status)
    if date_from:
        q = q.filter(Booking.booking_date >= date_from)
    if date_to:
        q = q.filter(Booking.booking_date <= date_to)
    if customer_id:
        q = q.filter(Booking.customer_id == customer_id)
    return q.order_by(Booking.booking_date.desc(), Booking.booking_time.desc()).all()


@app.get("/api/bookings/{booking_id}", response_model=BookingRead)
def get_booking(booking_id: int, db: Session = Depends(get_db)):
    b = db.query(Booking).options(
        joinedload(Booking.customer), joinedload(Booking.vehicle), joinedload(Booking.services),
    ).filter(Booking.id == booking_id).first()
    if not b:
        raise HTTPException(404, "Booking not found")
    return b


@app.post("/api/bookings", response_model=BookingRead)
def create_booking(data: BookingCreate, db: Session = Depends(get_db)):
    payload = data.model_dump(exclude={"service_ids"})
    b = Booking(**payload)
    svc_list = []
    if data.service_ids:
        svc_list = db.query(Service).filter(Service.id.in_(data.service_ids)).all()
        b.services = svc_list
        if not data.total_amount:
            b.total_amount = sum(s.base_price for s in svc_list)

    duration = sum(s.duration_minutes for s in svc_list) or 60
    conflicts = check_booking_conflicts(db, data.booking_date, data.booking_time, duration)
    if conflicts:
        svc_names = [c["services"] for c in conflicts]
        raise HTTPException(
            409,
            detail={
                "message": "Time slot conflicts with existing booking(s)",
                "conflicts": conflicts,
            },
        )

    db.add(b)
    db.commit()
    db.refresh(b)
    _sync_customer_memory(db, b.customer_id)
    _auto_sync_calendar(db, b.id)
    return db.query(Booking).options(
        joinedload(Booking.customer), joinedload(Booking.vehicle), joinedload(Booking.services),
    ).filter(Booking.id == b.id).first()


@app.patch("/api/bookings/{booking_id}/status", response_model=BookingRead)
def update_booking_status(booking_id: int, data: BookingStatusUpdate, db: Session = Depends(get_db)):
    b = db.query(Booking).filter(Booking.id == booking_id).first()
    if not b:
        raise HTTPException(404, "Booking not found")
    b.status = data.status
    db.commit()
    db.refresh(b)
    _sync_customer_memory(db, b.customer_id)
    return db.query(Booking).options(
        joinedload(Booking.customer), joinedload(Booking.vehicle), joinedload(Booking.services),
    ).filter(Booking.id == b.id).first()


@app.delete("/api/bookings/{booking_id}")
def delete_booking(booking_id: int, db: Session = Depends(get_db)):
    b = db.query(Booking).filter(Booking.id == booking_id).first()
    if not b:
        raise HTTPException(404, "Booking not found")
    db.delete(b)
    db.commit()
    return {"ok": True}


@app.get("/api/bookings/check-conflicts", response_model=list[BookingConflict])
def check_conflicts_endpoint(
    date: datetime.date,
    time: datetime.time,
    duration_minutes: int = 60,
    exclude_booking_id: Optional[int] = None,
    db: Session = Depends(get_db),
):
    """Check if a proposed time slot conflicts with existing bookings."""
    return check_booking_conflicts(db, date, time, duration_minutes, exclude_booking_id)


# ═══════════════════════════════════════════
#  ANALYTICS
# ═══════════════════════════════════════════

@app.get("/api/analytics", response_model=AnalyticsResponse)
def get_analytics(
    days: int = Query(30, ge=7, le=365),
    db: Session = Depends(get_db),
):
    """Business analytics aggregations — pure DB, zero AI cost."""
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

    top_services = sorted(
        [{"name": k, "count": v} for k, v in svc_counts.items()],
        key=lambda x: x["count"], reverse=True,
    )[:10]

    jobs_by_date: dict[str, int] = {}
    for b in completed:
        d = str(b.booking_date)
        jobs_by_date[d] = jobs_by_date.get(d, 0) + 1
    jobs_per_day = [{"date": k, "count": v} for k, v in sorted(jobs_by_date.items())]

    all_time_revenue = db.query(
        func.coalesce(func.sum(Invoice.total_amount), 0)
    ).filter(Invoice.status == "paid").scalar()

    return AnalyticsResponse(
        avg_ticket_size=avg_ticket,
        revenue_by_category=rev_by_cat,
        jobs_per_day=jobs_per_day,
        top_services=top_services,
        total_revenue_all_time=float(all_time_revenue),
        total_jobs_completed=total_jobs,
    )


# ═══════════════════════════════════════════
#  INVOICES
# ═══════════════════════════════════════════

def _gen_invoice_number() -> str:
    today = datetime.date.today().strftime("%Y%m%d")
    short_id = uuid.uuid4().hex[:4].upper()
    return f"WA-{today}-{short_id}"


@app.get("/api/invoices", response_model=list[InvoiceRead])
def list_invoices(status: Optional[str] = None, db: Session = Depends(get_db)):
    q = db.query(Invoice).options(
        joinedload(Invoice.booking).joinedload(Booking.customer),
        joinedload(Invoice.booking).joinedload(Booking.vehicle),
        joinedload(Invoice.booking).joinedload(Booking.services),
    )
    if status:
        q = q.filter(Invoice.status == status)
    return q.order_by(Invoice.issued_at.desc()).all()


@app.post("/api/invoices", response_model=InvoiceRead)
def create_invoice(data: InvoiceCreate, db: Session = Depends(get_db)):
    existing = db.query(Invoice).filter(Invoice.booking_id == data.booking_id).first()
    if existing:
        raise HTTPException(400, "Invoice already exists for this booking")
    inv = Invoice(**data.model_dump(), invoice_number=_gen_invoice_number())
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return db.query(Invoice).options(
        joinedload(Invoice.booking).joinedload(Booking.customer),
        joinedload(Invoice.booking).joinedload(Booking.vehicle),
    ).filter(Invoice.id == inv.id).first()


@app.patch("/api/invoices/{invoice_id}/status", response_model=InvoiceRead)
def update_invoice_status(invoice_id: int, data: InvoiceStatusUpdate, db: Session = Depends(get_db)):
    inv = db.query(Invoice).filter(Invoice.id == invoice_id).first()
    if not inv:
        raise HTTPException(404, "Invoice not found")
    inv.status = data.status
    if data.status == "paid" and not inv.paid_at:
        inv.paid_at = datetime.datetime.utcnow()
    db.commit()
    db.refresh(inv)
    return db.query(Invoice).options(
        joinedload(Invoice.booking).joinedload(Booking.customer),
    ).filter(Invoice.id == inv.id).first()


@app.post("/api/bookings/{booking_id}/generate-invoice", response_model=InvoiceRead)
def generate_invoice_from_booking(booking_id: int, db: Session = Depends(get_db)):
    booking = db.query(Booking).options(joinedload(Booking.services)).filter(Booking.id == booking_id).first()
    if not booking:
        raise HTTPException(404, "Booking not found")
    existing = db.query(Invoice).filter(Invoice.booking_id == booking_id).first()
    if existing:
        raise HTTPException(400, "Invoice already exists")
    amount = booking.total_amount or sum(s.base_price for s in booking.services)
    tax_rate = float(os.getenv("TAX_RATE", "0.08"))
    tax = round(amount * tax_rate, 2)
    inv = Invoice(
        booking_id=booking_id, invoice_number=_gen_invoice_number(),
        amount=amount, tax_amount=tax, total_amount=round(amount + tax, 2),
    )
    db.add(inv)
    db.commit()
    db.refresh(inv)
    return db.query(Invoice).options(
        joinedload(Invoice.booking).joinedload(Booking.customer),
    ).filter(Invoice.id == inv.id).first()


# ═══════════════════════════════════════════
#  MESSAGE GATEWAY (Integration Hub)
# ═══════════════════════════════════════════

@app.get("/api/gateway/health")
def gateway_health():
    """Health check for all registered integration adapters."""
    from integrations.gateway import message_gateway
    return {
        "active_channels": message_gateway.active_channels,
        "adapters": message_gateway.health(),
    }


@app.post("/api/gateway/twilio/inbound")
async def twilio_inbound_webhook(request: Request):
    """
    Twilio webhook — receives inbound SMS from customers.
    Twilio sends form-encoded data, not JSON.
    """
    from integrations.gateway import message_gateway
    form = await request.form()
    payload = dict(form)
    result = message_gateway.handle_inbound("sms", payload)
    twiml_response = result.get("response", "")
    return PlainTextResponse(
        content=f'<?xml version="1.0" encoding="UTF-8"?><Response><Message>{twiml_response}</Message></Response>',
        media_type="application/xml",
    )


@app.post("/api/gateway/twilio/status")
async def twilio_status_webhook(request: Request):
    """Twilio delivery status callback — updates message log."""
    form = await request.form()
    payload = dict(form)
    message_sid = payload.get("MessageSid", "")
    status = payload.get("MessageStatus", "")
    logger.info(f"Twilio status: {message_sid} -> {status}")
    return {"ok": True}


@app.post("/api/gateway/stripe/webhook")
async def stripe_webhook(request: Request):
    """Stripe webhook — processes payment events."""
    from integrations.gateway import message_gateway
    body = await request.body()
    sig = request.headers.get("stripe-signature", "")
    try:
        from integrations.stripe_pay import StripeAdapter
        adapter = message_gateway.get_adapter("stripe")
        if adapter and hasattr(adapter, "handle_webhook"):
            result = adapter.handle_webhook(body, sig)
            return result
    except Exception as e:
        logger.error(f"Stripe webhook error: {e}")
        raise HTTPException(400, str(e))
    return {"ok": True}


@app.post("/api/gateway/send-sms")
def send_sms_endpoint(
    customer_id: int,
    message: str,
    db: Session = Depends(get_db),
):
    """
    Manually send an SMS to a customer (operator-initiated).
    Zero AI cost — just sends via Twilio.
    """
    from integrations.gateway import message_gateway
    customer = db.query(Customer).filter(Customer.id == customer_id).first()
    if not customer:
        raise HTTPException(404, "Customer not found")
    if not customer.phone:
        raise HTTPException(400, "Customer has no phone number")

    result = message_gateway.send_sms(customer.phone, message, customer_id=customer.id)
    return result


@app.get("/api/gateway/messages", response_model=list[MessageLogRead])
def list_messages(
    channel: Optional[str] = None,
    customer_id: Optional[int] = None,
    direction: Optional[str] = None,
    limit: int = Query(50, le=200),
    db: Session = Depends(get_db),
):
    """Unified message history across all channels."""
    q = db.query(MessageLog).options(joinedload(MessageLog.customer))
    if channel:
        q = q.filter(MessageLog.channel == channel)
    if customer_id:
        q = q.filter(MessageLog.customer_id == customer_id)
    if direction:
        q = q.filter(MessageLog.direction == direction)
    return q.order_by(MessageLog.created_at.desc()).limit(limit).all()


@app.get("/api/gateway/messages/{customer_id}", response_model=list[MessageLogRead])
def customer_messages(
    customer_id: int,
    limit: int = Query(50, le=200),
    db: Session = Depends(get_db),
):
    """Message history for a specific customer (unified inbox per customer)."""
    return (
        db.query(MessageLog)
        .filter(MessageLog.customer_id == customer_id)
        .order_by(MessageLog.created_at.desc())
        .limit(limit)
        .all()
    )


# ═══════════════════════════════════════════
#  DATA IMPORT (CRM Migration)
# ═══════════════════════════════════════════

@app.get("/api/import/crm-options")
def list_crm_options():
    """List supported CRM formats for the import dropdown."""
    from imports.crm_mappings import get_crm_options
    return {"crm_options": get_crm_options()}


@app.post("/api/import/preview")
async def preview_import(
    file: UploadFile = File(...),
    crm_source: str = Form("generic"),
    db: Session = Depends(get_db),
):
    """
    Upload a CSV file and preview the parsed results before committing.
    Returns structured customer/vehicle data, duplicates, and warnings.
    Zero AI cost — pure parsing.
    """
    if not file.filename or not file.filename.lower().endswith((".csv", ".txt")):
        raise HTTPException(400, "Only CSV files are supported")

    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(400, "File too large (max 10MB)")

    from imports.engine import parse_csv, validate_import

    parsed = parse_csv(content, crm_source)
    validated = validate_import(parsed, db)

    return validated


@app.post("/api/import/commit")
async def commit_import_endpoint(
    file: UploadFile = File(...),
    crm_source: str = Form("generic"),
    skip_duplicates: bool = Form(True),
    db: Session = Depends(get_db),
):
    """
    Parse a CSV file and commit the records to the database.
    Builds memory files for all imported customers.
    """
    if not file.filename or not file.filename.lower().endswith((".csv", ".txt")):
        raise HTTPException(400, "Only CSV files are supported")

    content = await file.read()
    if len(content) > 10 * 1024 * 1024:
        raise HTTPException(400, "File too large (max 10MB)")

    from imports.engine import parse_csv, validate_import, commit_import

    parsed = parse_csv(content, crm_source)
    validated = validate_import(parsed, db)
    result = commit_import(validated, db, skip_duplicates=skip_duplicates)

    return result


@app.get("/api/import/template/{crm_source}")
def get_import_template(crm_source: str):
    """
    Return a sample CSV header row for a specific CRM format.
    Helps operators understand what columns to include in their export.
    """
    from imports.crm_mappings import CRM_MAPPINGS

    mapping = CRM_MAPPINGS.get(crm_source)
    if not mapping:
        raise HTTPException(404, f"Unknown CRM: {crm_source}")

    customer_headers = list(mapping["customer_columns"].keys())
    vehicle_headers = list(mapping.get("vehicle_columns", {}).keys())
    all_headers = list(dict.fromkeys(customer_headers + vehicle_headers))

    return {
        "crm_source": crm_source,
        "label": mapping["label"],
        "headers": all_headers,
        "csv_header_row": ",".join(all_headers),
    }


# ═══════════════════════════════════════════
#  SEED DATA
# ═══════════════════════════════════════════

@app.post("/api/seed")
def seed_data(db: Session = Depends(get_db)):
    """Populate with sample data and generate memory files."""
    if db.query(Customer).count() > 0:
        return {"message": "Database already has data, skipping seed"}

    services = [
        Service(name="Exterior Wash", description="Hand wash, dry, and tire shine", category="Wash", base_price=45.00, duration_minutes=30),
        Service(name="Interior Detail", description="Vacuum, wipe down, glass cleaning, air freshener", category="Detail", base_price=75.00, duration_minutes=45),
        Service(name="Full Detail", description="Complete interior + exterior detailing package", category="Detail", base_price=150.00, duration_minutes=120),
        Service(name="Ceramic Coating", description="Professional ceramic coating application — 2yr protection", category="Protection", base_price=350.00, duration_minutes=180),
        Service(name="Paint Correction", description="Single-stage polish to remove swirl marks and light scratches", category="Correction", base_price=250.00, duration_minutes=150),
        Service(name="Engine Bay Detail", description="Degrease, clean, and dress engine bay", category="Detail", base_price=65.00, duration_minutes=40),
        Service(name="Headlight Restoration", description="Restore cloudy/yellowed headlights to clear", category="Correction", base_price=60.00, duration_minutes=30),
        Service(name="Monthly Maintenance Wash", description="Recurring exterior wash for ceramic coated vehicles", category="Wash", base_price=35.00, duration_minutes=25),
    ]
    db.add_all(services)
    db.flush()

    customers_data = [
        {"first_name": "Sarah", "last_name": "Chen", "email": "sarah.chen@email.com", "phone": "555-0101", "address": "142 Oak Street", "city": "Austin", "state": "TX", "zip_code": "78701", "notes": "Prefers morning appointments. Has a dog — careful with gates."},
        {"first_name": "Marcus", "last_name": "Rivera", "email": "marcus.r@email.com", "phone": "555-0102", "address": "89 Elm Drive", "city": "Austin", "state": "TX", "zip_code": "78704", "notes": "Fleet manager — has 3 vehicles. Bi-weekly detail schedule."},
        {"first_name": "Emily", "last_name": "Johansson", "email": "emily.j@email.com", "phone": "555-0103", "address": "201 Cedar Lane", "city": "Round Rock", "state": "TX", "zip_code": "78664", "notes": "Ceramic coating client. Uses rear entrance."},
        {"first_name": "David", "last_name": "Okafor", "email": "david.o@email.com", "phone": "555-0104", "address": "77 Maple Court", "city": "Austin", "state": "TX", "zip_code": "78745"},
        {"first_name": "Lisa", "last_name": "Park", "email": "lisa.park@email.com", "phone": "555-0105", "address": "315 Birch Road", "city": "Cedar Park", "state": "TX", "zip_code": "78613", "notes": "Referred by Sarah Chen."},
    ]

    vehicles_data = [
        [{"year": 2023, "make": "Tesla", "model": "Model 3", "color": "Pearl White", "notes": "Ceramic coated 2025-06 — use pH-neutral wash only"}],
        [
            {"year": 2022, "make": "Ford", "model": "F-150", "color": "Blue", "license_plate": "TX-MR-001"},
            {"year": 2024, "make": "Toyota", "model": "Camry", "color": "Silver", "license_plate": "TX-MR-002"},
            {"year": 2021, "make": "Honda", "model": "CR-V", "color": "Black", "license_plate": "TX-MR-003"},
        ],
        [{"year": 2024, "make": "BMW", "model": "X5", "color": "Mineral White", "notes": "Full PPF on front end"}],
        [{"year": 2020, "make": "Chevrolet", "model": "Malibu", "color": "Red"}],
        [{"year": 2023, "make": "Hyundai", "model": "Tucson", "color": "Amazon Gray"}],
    ]

    today = datetime.date.today()
    all_customers = []

    for i, cdata in enumerate(customers_data):
        customer = Customer(**cdata)
        db.add(customer)
        db.flush()
        all_customers.append(customer)

        for vdata in vehicles_data[i]:
            vehicle = Vehicle(customer_id=customer.id, **vdata)
            db.add(vehicle)
            db.flush()

            if i < 3:
                svc = services[i % len(services)]
                booking = Booking(
                    customer_id=customer.id, vehicle_id=vehicle.id,
                    booking_date=today + datetime.timedelta(days=i),
                    booking_time=datetime.time(9 + i, 0),
                    status="scheduled" if i > 0 else "confirmed",
                    address=cdata.get("address", ""),
                    total_amount=svc.base_price,
                )
                booking.services.append(svc)
                db.add(booking)

    past_booking = Booking(
        customer_id=1, vehicle_id=1,
        booking_date=today - datetime.timedelta(days=3),
        booking_time=datetime.time(10, 0),
        status="completed", address="142 Oak Street", total_amount=150.00,
    )
    past_booking.services.append(services[2])
    db.add(past_booking)
    db.flush()

    inv = Invoice(
        booking_id=past_booking.id, invoice_number=_gen_invoice_number(),
        amount=150.00, tax_amount=12.00, total_amount=162.00,
        status="paid", paid_at=datetime.datetime.utcnow() - datetime.timedelta(days=2),
    )
    db.add(inv)
    db.commit()

    # Generate memory files for all customers
    from agent.core import _rebuild_customer_memory
    for c in all_customers:
        _rebuild_customer_memory(db, c.id)

    return {"message": "Seed data + memory files created successfully"}
