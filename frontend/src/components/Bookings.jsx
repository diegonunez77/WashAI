import { useState, useEffect } from "react";
import {
  bookings as bookingsApi,
  customers as customersApi,
  vehicles as vehiclesApi,
  services as servicesApi,
} from "../api";

/**
 * Bookings view — job board with direct CRUD.
 *
 * All operations here hit the REST API directly — zero AI cost.
 * Status transitions, booking creation, and invoice generation
 * are all simple database operations.
 *
 * Use the agent chat only when you need natural language booking
 * ("book Sarah for Saturday") or multi-step reasoning.
 */

const STATUS_FLOW = {
  scheduled: ["confirmed", "cancelled"],
  confirmed: ["in_progress", "cancelled"],
  in_progress: ["completed"],
  completed: [],
  cancelled: [],
  no_show: [],
};

const STATUS_COLORS = {
  scheduled: "var(--blue)",
  confirmed: "var(--yellow)",
  in_progress: "var(--accent)",
  completed: "var(--green)",
  cancelled: "var(--text-dim)",
  no_show: "#FF3333",
};

export default function Bookings() {
  const [bookingList, setBookingList] = useState([]);
  const [filter, setFilter] = useState("upcoming");
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);

  const loadBookings = () => {
    setLoading(true);
    const today = new Date().toISOString().split("T")[0];
    let filters = {};

    if (filter === "upcoming") {
      filters = { date_from: today };
    } else if (filter === "today") {
      filters = { date_from: today, date_to: today };
    } else if (filter !== "all") {
      filters = { status: filter };
    }

    bookingsApi
      .list(filters)
      .then(setBookingList)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(loadBookings, [filter]);

  const handleStatusChange = async (bookingId, newStatus) => {
    await bookingsApi.updateStatus(bookingId, newStatus);
    loadBookings();
  };

  const handleGenerateInvoice = async (bookingId) => {
    try {
      await bookingsApi.generateInvoice(bookingId);
      loadBookings();
    } catch (e) {
      alert(e.message);
    }
  };

  const handleDelete = async (bookingId) => {
    if (!confirm("Delete this booking?")) return;
    await bookingsApi.delete(bookingId);
    loadBookings();
  };

  const handleBookingCreated = () => {
    setShowForm(false);
    loadBookings();
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Bookings</h2>
          <p className="page-subtitle">
            Job board — {bookingList.length} bookings · direct DB, no AI cost
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setShowForm(true)}>
          + New Booking
        </button>
      </div>

      {/* Filters */}
      <div
        style={{ display: "flex", gap: 4, marginBottom: 20, flexWrap: "wrap" }}
      >
        {[
          "upcoming",
          "today",
          "all",
          "scheduled",
          "confirmed",
          "in_progress",
          "completed",
        ].map((f) => (
          <button
            key={f}
            className={`btn btn-sm ${filter === f ? "btn-primary" : ""}`}
            onClick={() => setFilter(f)}
          >
            {f.replace("_", " ")}
          </button>
        ))}
      </div>

      {loading ? (
        <p style={{ color: "var(--text-dim)", fontSize: 12 }}>Loading...</p>
      ) : bookingList.length === 0 ? (
        <div className="empty-state">
          <div className="icon">📅</div>
          <p>No bookings match this filter</p>
          <button
            className="btn btn-primary"
            style={{ marginTop: 16 }}
            onClick={() => setShowForm(true)}
          >
            + Create a Booking
          </button>
        </div>
      ) : (
        <table className="data-table">
          <thead>
            <tr>
              <th>#</th>
              <th>Date</th>
              <th>Time</th>
              <th>Customer</th>
              <th>Vehicle</th>
              <th>Services</th>
              <th>Total</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {bookingList.map((b) => (
              <tr key={b.id}>
                <td style={{ color: "var(--text-dim)" }}>{b.id}</td>
                <td>{b.booking_date}</td>
                <td style={{ color: "var(--accent)" }}>
                  {formatTime(b.booking_time)}
                </td>
                <td style={{ color: "var(--text-primary)" }}>
                  {b.customer
                    ? `${b.customer.first_name} ${b.customer.last_name}`
                    : "—"}
                </td>
                <td style={{ color: "var(--text-muted)", fontSize: 11 }}>
                  {b.vehicle
                    ? `${b.vehicle.year || ""} ${b.vehicle.make} ${b.vehicle.model}`
                    : "—"}
                </td>
                <td>
                  {b.services.map((s) => (
                    <span key={s.id} className="tag">
                      {s.name}
                    </span>
                  ))}
                </td>
                <td style={{ color: "var(--green)" }}>
                  ${b.total_amount.toFixed(2)}
                </td>
                <td>
                  <span
                    className={`badge badge-${b.status}`}
                    style={{ cursor: "default" }}
                  >
                    {b.status}
                  </span>
                </td>
                <td>
                  <div style={{ display: "flex", gap: 4, flexWrap: "wrap" }}>
                    {(STATUS_FLOW[b.status] || []).map((next) => (
                      <button
                        key={next}
                        className="btn btn-sm"
                        style={{
                          borderColor: STATUS_COLORS[next],
                          color: STATUS_COLORS[next],
                          fontSize: 9,
                          padding: "4px 8px",
                        }}
                        onClick={() => handleStatusChange(b.id, next)}
                      >
                        {next.replace("_", " ")}
                      </button>
                    ))}
                    {b.status === "completed" && (
                      <button
                        className="btn btn-sm btn-success"
                        style={{ fontSize: 9, padding: "4px 8px" }}
                        onClick={() => handleGenerateInvoice(b.id)}
                      >
                        Invoice
                      </button>
                    )}
                    {["scheduled", "cancelled"].includes(b.status) && (
                      <button
                        className="btn btn-sm btn-danger"
                        style={{ fontSize: 9, padding: "4px 8px" }}
                        onClick={() => handleDelete(b.id)}
                      >
                        Del
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {/* Booking Form Modal */}
      {showForm && (
        <BookingForm
          onSave={handleBookingCreated}
          onCancel={() => setShowForm(false)}
        />
      )}
    </div>
  );
}

/**
 * Booking creation form — picks customer, vehicle, services, date/time.
 * All direct database calls, no AI involved.
 */
function BookingForm({ onSave, onCancel }) {
  const [customerList, setCustomerList] = useState([]);
  const [vehicleList, setVehicleList] = useState([]);
  const [serviceList, setServiceList] = useState([]);
  const [customerSearch, setCustomerSearch] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [dateBookings, setDateBookings] = useState([]);
  const [conflictWarning, setConflictWarning] = useState(null);

  const [form, setForm] = useState({
    customer_id: null,
    vehicle_id: null,
    service_ids: [],
    booking_date: "",
    booking_time: "09:00",
    address: "",
    notes: "",
  });

  useEffect(() => {
    servicesApi.list(true).then(setServiceList).catch(console.error);
  }, []);

  useEffect(() => {
    if (form.booking_date) {
      bookingsApi
        .list({ date_from: form.booking_date, date_to: form.booking_date })
        .then(setDateBookings)
        .catch(console.error);
    } else {
      setDateBookings([]);
    }
    setConflictWarning(null);
  }, [form.booking_date]);

  useEffect(() => {
    if (customerSearch.length >= 2) {
      const timer = setTimeout(() => {
        customersApi.list(customerSearch).then(setCustomerList);
      }, 250);
      return () => clearTimeout(timer);
    } else {
      setCustomerList([]);
    }
  }, [customerSearch]);

  const selectCustomer = (c) => {
    setForm((f) => ({
      ...f,
      customer_id: c.id,
      vehicle_id: null,
      address: c.address
        ? [c.address, c.city, c.state, c.zip_code].filter(Boolean).join(", ")
        : "",
    }));
    setCustomerSearch(`${c.first_name} ${c.last_name}`);
    setCustomerList([]);
    vehiclesApi.list(c.id).then(setVehicleList);
  };

  const toggleService = (id) => {
    setForm((f) => ({
      ...f,
      service_ids: f.service_ids.includes(id)
        ? f.service_ids.filter((s) => s !== id)
        : [...f.service_ids, id],
    }));
  };

  const selectedTotal = serviceList
    .filter((s) => form.service_ids.includes(s.id))
    .reduce((sum, s) => sum + s.base_price, 0);

  const selectedDuration = serviceList
    .filter((s) => form.service_ids.includes(s.id))
    .reduce((sum, s) => sum + s.duration_minutes, 0);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.customer_id || !form.vehicle_id || form.service_ids.length === 0) {
      alert("Please select a customer, vehicle, and at least one service.");
      return;
    }
    setSubmitting(true);
    setConflictWarning(null);
    try {
      await bookingsApi.create({
        ...form,
        total_amount: selectedTotal,
      });
      onSave();
    } catch (err) {
      try {
        const detail = JSON.parse(err.message);
        if (detail.conflicts) {
          setConflictWarning(detail);
        } else {
          alert(err.message);
        }
      } catch {
        alert(err.message);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div
        className="modal"
        onClick={(e) => e.stopPropagation()}
        style={{ minWidth: 600 }}
      >
        <h3 className="modal-title">New Booking</h3>
        <form onSubmit={handleSubmit}>
          {/* Customer Search */}
          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label">Customer *</label>
            <input
              className="form-input"
              value={customerSearch}
              onChange={(e) => {
                setCustomerSearch(e.target.value);
                if (form.customer_id) {
                  setForm((f) => ({
                    ...f,
                    customer_id: null,
                    vehicle_id: null,
                  }));
                  setVehicleList([]);
                }
              }}
              placeholder="Start typing a name or phone..."
              style={{ width: "100%" }}
            />
            {customerList.length > 0 && !form.customer_id && (
              <div
                style={{
                  border: "1px solid var(--border)",
                  background: "var(--bg-primary)",
                  maxHeight: 150,
                  overflowY: "auto",
                }}
              >
                {customerList.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => selectCustomer(c)}
                    style={{
                      padding: "8px 12px",
                      cursor: "pointer",
                      fontSize: 12,
                      borderBottom: "1px solid var(--border)",
                    }}
                    onMouseEnter={(e) =>
                      (e.target.style.background = "var(--bg-hover)")
                    }
                    onMouseLeave={(e) =>
                      (e.target.style.background = "transparent")
                    }
                  >
                    <span style={{ color: "var(--text-primary)" }}>
                      {c.first_name} {c.last_name}
                    </span>
                    <span
                      style={{
                        color: "var(--text-dim)",
                        marginLeft: 8,
                        fontSize: 11,
                      }}
                    >
                      {c.phone}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Vehicle Select */}
          {form.customer_id && (
            <div className="form-group" style={{ marginBottom: 16 }}>
              <label className="form-label">Vehicle *</label>
              <select
                className="form-select"
                value={form.vehicle_id || ""}
                onChange={(e) =>
                  setForm((f) => ({
                    ...f,
                    vehicle_id: parseInt(e.target.value),
                  }))
                }
                style={{ width: "100%" }}
              >
                <option value="">Select a vehicle...</option>
                {vehicleList.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.year} {v.make} {v.model}
                    {v.color ? ` (${v.color})` : ""}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Services */}
          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label">Services *</label>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 4,
              }}
            >
              {serviceList.map((s) => {
                const isSelected = form.service_ids.includes(s.id);
                return (
                  <div
                    key={s.id}
                    onClick={() => toggleService(s.id)}
                    style={{
                      padding: "10px 12px",
                      border: `1px solid ${isSelected ? "var(--accent)" : "var(--border)"}`,
                      background: isSelected
                        ? "rgba(255, 77, 28, 0.08)"
                        : "var(--bg-primary)",
                      cursor: "pointer",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          color: isSelected
                            ? "var(--accent)"
                            : "var(--text-secondary)",
                        }}
                      >
                        {s.name}
                      </div>
                      <div
                        style={{
                          fontSize: 10,
                          color: "var(--text-dim)",
                        }}
                      >
                        {s.duration_minutes} min
                      </div>
                    </div>
                    <span
                      style={{
                        fontFamily: "var(--font-display)",
                        fontSize: 16,
                        fontWeight: 700,
                        color: isSelected
                          ? "var(--green)"
                          : "var(--text-muted)",
                      }}
                    >
                      ${s.base_price.toFixed(0)}
                    </span>
                  </div>
                );
              })}
            </div>
            {form.service_ids.length > 0 && (
              <div
                style={{
                  marginTop: 8,
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "8px 12px",
                  background: "var(--bg-primary)",
                  border: "1px solid var(--green)",
                }}
              >
                <span
                  style={{
                    fontSize: 11,
                    color: "var(--text-secondary)",
                    letterSpacing: 1,
                  }}
                >
                  {form.service_ids.length} service(s) · ~{selectedDuration} min
                </span>
                <span
                  style={{
                    fontFamily: "var(--font-display)",
                    fontSize: 18,
                    fontWeight: 800,
                    color: "var(--green)",
                  }}
                >
                  ${selectedTotal.toFixed(2)}
                </span>
              </div>
            )}
          </div>

          {/* Date/Time + Address */}
          <div className="form-grid" style={{ marginBottom: 16 }}>
            <div className="form-group">
              <label className="form-label">Date *</label>
              <input
                className="form-input"
                type="date"
                value={form.booking_date}
                onChange={(e) =>
                  setForm((f) => ({ ...f, booking_date: e.target.value }))
                }
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Time *</label>
              <input
                className="form-input"
                type="time"
                value={form.booking_time}
                onChange={(e) =>
                  setForm((f) => ({ ...f, booking_time: e.target.value }))
                }
                required
              />
            </div>

            {/* Existing bookings for selected date */}
            {form.booking_date && dateBookings.length > 0 && (
              <div className="full-width" style={{
                padding: "10px 12px",
                background: "rgba(0,0,0,0.15)",
                border: "1px solid var(--border)",
                fontSize: 11,
              }}>
                <div style={{ color: "var(--text-muted)", marginBottom: 6, letterSpacing: 1, textTransform: "uppercase", fontSize: 9 }}>
                  {dateBookings.length} existing booking(s) on this date
                </div>
                {dateBookings
                  .filter((b) => !["cancelled", "no_show"].includes(b.status))
                  .sort((a, b) => a.booking_time.localeCompare(b.booking_time))
                  .map((b) => (
                    <div key={b.id} style={{ display: "flex", justifyContent: "space-between", padding: "3px 0", borderBottom: "1px solid var(--border)" }}>
                      <span>
                        <span style={{ color: "var(--accent)", fontWeight: 500 }}>{formatTime(b.booking_time)}</span>
                        {" — "}
                        {b.customer ? `${b.customer.first_name} ${b.customer.last_name}` : "?"}
                      </span>
                      <span style={{ color: "var(--text-dim)" }}>
                        {b.services.map((s) => s.name).join(", ")}
                      </span>
                    </div>
                  ))}
              </div>
            )}

            {/* Conflict warning */}
            {conflictWarning && (
              <div className="full-width" style={{
                padding: "10px 12px",
                background: "rgba(255, 51, 51, 0.08)",
                border: "1px solid #FF3333",
                color: "#FF3333",
                fontSize: 11,
              }}>
                <strong>Conflict:</strong> {conflictWarning.message}
                {conflictWarning.conflicts?.map((c, i) => (
                  <div key={i} style={{ marginTop: 4 }}>
                    {c.time} — {c.end_time}: {c.customer_name} ({c.services.join(", ")})
                  </div>
                ))}
              </div>
            )}

            <div className="form-group full-width">
              <label className="form-label">Service Address</label>
              <input
                className="form-input"
                value={form.address}
                onChange={(e) =>
                  setForm((f) => ({ ...f, address: e.target.value }))
                }
                placeholder="Auto-filled from customer profile"
              />
            </div>
            <div className="form-group full-width">
              <label className="form-label">Notes</label>
              <textarea
                className="form-textarea"
                value={form.notes}
                onChange={(e) =>
                  setForm((f) => ({ ...f, notes: e.target.value }))
                }
                placeholder="Special instructions for this job..."
              />
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={submitting}
            >
              {submitting ? "Creating..." : "Create Booking"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function formatTime(t) {
  if (!t) return "—";
  const [h, m] = t.split(":");
  const hour = parseInt(h);
  const ampm = hour >= 12 ? "PM" : "AM";
  const h12 = hour % 12 || 12;
  return `${h12}:${m} ${ampm}`;
}
