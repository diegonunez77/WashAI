"""
Pydantic schemas for request validation and response serialization.
Each entity has a Create schema (input) and a Read schema (output).
"""

from pydantic import BaseModel
from typing import Optional
from datetime import datetime, date, time


# ─── Customer ───

class CustomerCreate(BaseModel):
    first_name: str
    last_name: str
    email: Optional[str] = None
    phone: str
    address: Optional[str] = None
    city: Optional[str] = None
    state: Optional[str] = None
    zip_code: Optional[str] = None
    notes: Optional[str] = None
    lead_source: Optional[str] = None

class CustomerRead(CustomerCreate):
    id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


# ─── Vehicle ───

class VehicleCreate(BaseModel):
    customer_id: int
    year: Optional[int] = None
    make: str
    model: str
    color: Optional[str] = None
    vin: Optional[str] = None
    license_plate: Optional[str] = None
    notes: Optional[str] = None

class VehicleRead(VehicleCreate):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# ─── Service ───

class ServiceCreate(BaseModel):
    name: str
    description: Optional[str] = None
    category: Optional[str] = None
    base_price: float
    duration_minutes: int = 60
    is_active: bool = True

class ServiceRead(ServiceCreate):
    id: int
    created_at: datetime

    class Config:
        from_attributes = True


# ─── Booking ───

class BookingCreate(BaseModel):
    customer_id: int
    vehicle_id: int
    service_ids: list[int] = []
    booking_date: date
    booking_time: time
    status: str = "scheduled"
    address: Optional[str] = None
    notes: Optional[str] = None
    deposit_amount: float = 0.0
    total_amount: float = 0.0

class BookingRead(BaseModel):
    id: int
    customer_id: int
    vehicle_id: int
    booking_date: date
    booking_time: time
    status: str
    address: Optional[str] = None
    notes: Optional[str] = None
    deposit_amount: float
    total_amount: float
    created_at: datetime
    updated_at: datetime
    customer: Optional[CustomerRead] = None
    vehicle: Optional[VehicleRead] = None
    services: list[ServiceRead] = []

    class Config:
        from_attributes = True


class BookingStatusUpdate(BaseModel):
    status: str


# ─── Invoice ───

class InvoiceCreate(BaseModel):
    booking_id: int
    amount: float
    tax_amount: float = 0.0
    total_amount: float
    notes: Optional[str] = None

class InvoiceRead(BaseModel):
    id: int
    booking_id: int
    invoice_number: str
    amount: float
    tax_amount: float
    total_amount: float
    status: str
    issued_at: datetime
    paid_at: Optional[datetime] = None
    notes: Optional[str] = None
    booking: Optional[BookingRead] = None

    class Config:
        from_attributes = True


class InvoiceStatusUpdate(BaseModel):
    status: str


# ─── Dashboard ───

class DashboardStats(BaseModel):
    todays_jobs: int
    tomorrows_jobs: int = 0
    upcoming_bookings: int
    total_customers: int
    revenue_this_week: float
    revenue_this_month: float
    completed_jobs_this_week: int
    pending_invoices: int


class BookingConflict(BaseModel):
    booking_id: int
    customer_name: str
    time: str
    end_time: str
    services: list[str]


class AnalyticsResponse(BaseModel):
    avg_ticket_size: float
    revenue_by_category: dict[str, float]
    jobs_per_day: list[dict]
    top_services: list[dict]
    total_revenue_all_time: float
    total_jobs_completed: int


# ─── Message Gateway ───

class MessageLogRead(BaseModel):
    id: int
    customer_id: Optional[int] = None
    channel: str
    direction: str
    sender_id: Optional[str] = None
    content: str
    media_urls: list = []
    status: str = "delivered"
    created_at: datetime
    customer: Optional[CustomerRead] = None

    class Config:
        from_attributes = True


class GatewayHealthResponse(BaseModel):
    active_channels: list[str]
    adapters: dict[str, dict]
