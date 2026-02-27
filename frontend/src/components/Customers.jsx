import { useState, useEffect } from "react";
import {
  customers as customersApi,
  vehicles as vehiclesApi,
  bookings as bookingsApi,
} from "../api";

/**
 * Customers view — full CRM with direct CRUD.
 *
 * All operations here are direct database calls — zero AI token cost.
 * Create/edit customers, add vehicles, view booking history.
 * The agent chat is reserved for fuzzy lookups, upsell analysis,
 * and multi-step workflows that genuinely need AI reasoning.
 */

export default function Customers() {
  const [customerList, setCustomerList] = useState([]);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [customerVehicles, setCustomerVehicles] = useState([]);
  const [customerBookings, setCustomerBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showCustomerForm, setShowCustomerForm] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(null);
  const [showVehicleForm, setShowVehicleForm] = useState(false);

  const loadCustomers = (q = "") => {
    setLoading(true);
    customersApi
      .list(q)
      .then(setCustomerList)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCustomers();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => loadCustomers(search), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const selectCustomer = (c) => {
    setSelected(c);
    vehiclesApi.list(c.id).then(setCustomerVehicles).catch(console.error);
    bookingsApi
      .list({ customer_id: c.id })
      .then(setCustomerBookings)
      .catch(console.error);
  };

  const refreshSelected = () => {
    if (selected) {
      customersApi.get(selected.id).then((c) => {
        setSelected(c);
        loadCustomers(search);
      });
      vehiclesApi.list(selected.id).then(setCustomerVehicles);
    }
  };

  const handleSaveCustomer = async (data) => {
    if (editingCustomer) {
      await customersApi.update(editingCustomer.id, data);
    } else {
      const created = await customersApi.create(data);
      selectCustomer(created);
    }
    setShowCustomerForm(false);
    setEditingCustomer(null);
    loadCustomers(search);
    if (editingCustomer && selected?.id === editingCustomer.id) {
      customersApi.get(editingCustomer.id).then(setSelected);
    }
  };

  const handleDeleteCustomer = async (id) => {
    if (!confirm("Delete this customer and all their data?")) return;
    await customersApi.delete(id);
    setSelected(null);
    loadCustomers(search);
  };

  const handleSaveVehicle = async (data) => {
    await vehiclesApi.create({ ...data, customer_id: selected.id });
    setShowVehicleForm(false);
    vehiclesApi.list(selected.id).then(setCustomerVehicles);
  };

  const handleDeleteVehicle = async (id) => {
    if (!confirm("Remove this vehicle?")) return;
    await vehiclesApi.delete(id);
    vehiclesApi.list(selected.id).then(setCustomerVehicles);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Customers</h2>
          <p className="page-subtitle">
            CRM — {customerList.length} customers · direct DB, no AI cost
          </p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            setEditingCustomer(null);
            setShowCustomerForm(true);
          }}
        >
          + New Customer
        </button>
      </div>

      <div
        style={{
          display: "grid",
          gridTemplateColumns: selected ? "1fr 1fr" : "1fr",
          gap: 24,
        }}
      >
        {/* Customer List */}
        <div>
          <input
            type="text"
            className="form-input"
            placeholder="Search by name, phone, or email..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            style={{ width: "100%", marginBottom: 16 }}
          />

          {loading ? (
            <p style={{ color: "var(--text-dim)", fontSize: 12 }}>Loading...</p>
          ) : customerList.length === 0 ? (
            <div className="empty-state">
              <div className="icon">👥</div>
              <p>No customers found</p>
              <button
                className="btn btn-primary"
                style={{ marginTop: 16 }}
                onClick={() => {
                  setEditingCustomer(null);
                  setShowCustomerForm(true);
                }}
              >
                + Add Your First Customer
              </button>
            </div>
          ) : (
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>City</th>
                </tr>
              </thead>
              <tbody>
                {customerList.map((c) => (
                  <tr
                    key={c.id}
                    className="clickable-row"
                    onClick={() => selectCustomer(c)}
                    style={{
                      background:
                        selected?.id === c.id
                          ? "var(--bg-hover)"
                          : "transparent",
                    }}
                  >
                    <td style={{ color: "var(--text-primary)" }}>
                      {c.first_name} {c.last_name}
                    </td>
                    <td>{c.phone}</td>
                    <td style={{ color: "var(--text-muted)" }}>
                      {c.city || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Customer Detail */}
        {selected && (
          <div>
            <div className="card" style={{ marginBottom: 16 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "flex-start",
                }}
              >
                <div>
                  <h3
                    style={{
                      fontFamily: "var(--font-display)",
                      fontSize: 22,
                      fontWeight: 700,
                      color: "var(--accent)",
                    }}
                  >
                    {selected.first_name} {selected.last_name}
                  </h3>
                  <div
                    style={{
                      fontSize: 11,
                      color: "var(--text-muted)",
                      marginTop: 4,
                    }}
                  >
                    Customer #{selected.id}
                  </div>
                </div>
                <div style={{ display: "flex", gap: 4 }}>
                  <button
                    className="btn btn-sm"
                    onClick={() => {
                      setEditingCustomer(selected);
                      setShowCustomerForm(true);
                    }}
                  >
                    Edit
                  </button>
                  <button
                    className="btn btn-sm btn-danger"
                    onClick={() => handleDeleteCustomer(selected.id)}
                  >
                    Delete
                  </button>
                  <button
                    className="btn btn-sm"
                    onClick={() => setSelected(null)}
                  >
                    Close
                  </button>
                </div>
              </div>

              <div
                style={{
                  marginTop: 16,
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 12,
                }}
              >
                <InfoField label="Phone" value={selected.phone} />
                <InfoField label="Email" value={selected.email} />
                <InfoField label="Lead Source" value={selected.lead_source} />
                <InfoField
                  label="Address"
                  value={
                    [
                      selected.address,
                      selected.city,
                      selected.state,
                      selected.zip_code,
                    ]
                      .filter(Boolean)
                      .join(", ") || null
                  }
                  fullWidth
                />
              </div>

              {selected.notes && (
                <div style={{ marginTop: 16 }}>
                  <div className="card-title">Notes & Preferences</div>
                  <p
                    style={{
                      fontSize: 12,
                      color: "var(--yellow)",
                      lineHeight: 1.7,
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {selected.notes}
                  </p>
                </div>
              )}
            </div>

            {/* Vehicles */}
            <div className="card" style={{ marginBottom: 16 }}>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: 12,
                }}
              >
                <div className="card-title" style={{ marginBottom: 0 }}>
                  Vehicles ({customerVehicles.length})
                </div>
                <button
                  className="btn btn-sm"
                  onClick={() => setShowVehicleForm(true)}
                >
                  + Add Vehicle
                </button>
              </div>
              {customerVehicles.length === 0 ? (
                <p style={{ fontSize: 11, color: "var(--text-dim)" }}>
                  No vehicles on file
                </p>
              ) : (
                customerVehicles.map((v) => (
                  <div
                    key={v.id}
                    style={{
                      padding: "10px 0",
                      borderBottom: "1px solid var(--border)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <span
                        style={{
                          color: "var(--text-primary)",
                          fontSize: 13,
                        }}
                      >
                        {v.year} {v.make} {v.model}
                      </span>
                      {v.color && (
                        <span
                          style={{
                            color: "var(--text-muted)",
                            fontSize: 11,
                            marginLeft: 8,
                          }}
                        >
                          {v.color}
                        </span>
                      )}
                      {v.notes && (
                        <div
                          style={{
                            fontSize: 10,
                            color: "var(--yellow)",
                            marginTop: 2,
                          }}
                        >
                          {v.notes}
                        </div>
                      )}
                    </div>
                    <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
                      {v.license_plate && (
                        <span className="tag">{v.license_plate}</span>
                      )}
                      <button
                        className="btn btn-sm btn-danger"
                        style={{ fontSize: 9, padding: "3px 6px" }}
                        onClick={() => handleDeleteVehicle(v.id)}
                      >
                        ×
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Booking History */}
            <div className="card">
              <div className="card-title">
                Booking History ({customerBookings.length})
              </div>
              {customerBookings.length === 0 ? (
                <p style={{ fontSize: 11, color: "var(--text-dim)" }}>
                  No bookings yet
                </p>
              ) : (
                customerBookings.map((b) => (
                  <div
                    key={b.id}
                    style={{
                      padding: "10px 0",
                      borderBottom: "1px solid var(--border)",
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          fontSize: 12,
                          color: "var(--text-primary)",
                        }}
                      >
                        {b.booking_date} —{" "}
                        {b.services.map((s) => s.name).join(", ")}
                      </div>
                      <div
                        style={{ fontSize: 10, color: "var(--text-muted)" }}
                      >
                        {b.vehicle
                          ? `${b.vehicle.make} ${b.vehicle.model}`
                          : ""}
                      </div>
                    </div>
                    <div
                      style={{
                        display: "flex",
                        gap: 8,
                        alignItems: "center",
                      }}
                    >
                      <span style={{ color: "var(--green)", fontSize: 12 }}>
                        ${b.total_amount.toFixed(2)}
                      </span>
                      <span className={`badge badge-${b.status}`}>
                        {b.status}
                      </span>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Customer Form Modal */}
      {showCustomerForm && (
        <CustomerForm
          initial={editingCustomer}
          onSave={handleSaveCustomer}
          onCancel={() => {
            setShowCustomerForm(false);
            setEditingCustomer(null);
          }}
        />
      )}

      {/* Vehicle Form Modal */}
      {showVehicleForm && selected && (
        <VehicleForm
          customerName={`${selected.first_name} ${selected.last_name}`}
          onSave={handleSaveVehicle}
          onCancel={() => setShowVehicleForm(false)}
        />
      )}
    </div>
  );
}

function CustomerForm({ initial, onSave, onCancel }) {
  const [form, setForm] = useState({
    first_name: initial?.first_name || "",
    last_name: initial?.last_name || "",
    phone: initial?.phone || "",
    email: initial?.email || "",
    address: initial?.address || "",
    city: initial?.city || "",
    state: initial?.state || "",
    zip_code: initial?.zip_code || "",
    notes: initial?.notes || "",
    lead_source: initial?.lead_source || "",
  });

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave(form);
  };

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">
          {initial ? "Edit Customer" : "New Customer"}
        </h3>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">First Name *</label>
              <input
                className="form-input"
                value={form.first_name}
                onChange={(e) => update("first_name", e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Last Name *</label>
              <input
                className="form-input"
                value={form.last_name}
                onChange={(e) => update("last_name", e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Phone *</label>
              <input
                className="form-input"
                value={form.phone}
                onChange={(e) => update("phone", e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input
                className="form-input"
                type="email"
                value={form.email}
                onChange={(e) => update("email", e.target.value)}
              />
            </div>
            <div className="form-group full-width">
              <label className="form-label">Address</label>
              <input
                className="form-input"
                value={form.address}
                onChange={(e) => update("address", e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">City</label>
              <input
                className="form-input"
                value={form.city}
                onChange={(e) => update("city", e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">State</label>
              <input
                className="form-input"
                value={form.state}
                onChange={(e) => update("state", e.target.value)}
                maxLength={2}
                placeholder="TX"
              />
            </div>
            <div className="form-group">
              <label className="form-label">ZIP Code</label>
              <input
                className="form-input"
                value={form.zip_code}
                onChange={(e) => update("zip_code", e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">Lead Source</label>
              <select
                className="form-select"
                value={form.lead_source}
                onChange={(e) => update("lead_source", e.target.value)}
                style={{ width: "100%" }}
              >
                <option value="">Select source...</option>
                <option value="google">Google</option>
                <option value="referral">Referral</option>
                <option value="instagram">Instagram</option>
                <option value="facebook">Facebook</option>
                <option value="yelp">Yelp</option>
                <option value="nextdoor">Nextdoor</option>
                <option value="walk-in">Walk-in</option>
                <option value="repeat">Repeat Customer</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className="form-group full-width">
              <label className="form-label">
                Notes & Preferences (gate codes, pets, time prefs, etc.)
              </label>
              <textarea
                className="form-textarea"
                value={form.notes}
                onChange={(e) => update("notes", e.target.value)}
                placeholder="Prefers morning appointments. Has a dog — careful with gates."
              />
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {initial ? "Update" : "Create"} Customer
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function VehicleForm({ customerName, onSave, onCancel }) {
  const [form, setForm] = useState({
    year: "",
    make: "",
    model: "",
    color: "",
    vin: "",
    license_plate: "",
    notes: "",
  });

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...form,
      year: form.year ? parseInt(form.year) : null,
    });
  };

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">Add Vehicle for {customerName}</h3>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Year</label>
              <input
                className="form-input"
                type="number"
                value={form.year}
                onChange={(e) => update("year", e.target.value)}
                placeholder="2024"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Make *</label>
              <input
                className="form-input"
                value={form.make}
                onChange={(e) => update("make", e.target.value)}
                required
                placeholder="Tesla"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Model *</label>
              <input
                className="form-input"
                value={form.model}
                onChange={(e) => update("model", e.target.value)}
                required
                placeholder="Model 3"
              />
            </div>
            <div className="form-group">
              <label className="form-label">Color</label>
              <input
                className="form-input"
                value={form.color}
                onChange={(e) => update("color", e.target.value)}
                placeholder="Pearl White"
              />
            </div>
            <div className="form-group">
              <label className="form-label">License Plate</label>
              <input
                className="form-input"
                value={form.license_plate}
                onChange={(e) => update("license_plate", e.target.value)}
              />
            </div>
            <div className="form-group">
              <label className="form-label">VIN</label>
              <input
                className="form-input"
                value={form.vin}
                onChange={(e) => update("vin", e.target.value)}
                maxLength={17}
              />
            </div>
            <div className="form-group full-width">
              <label className="form-label">
                Notes (coating status, paint type, PPF, etc.)
              </label>
              <textarea
                className="form-textarea"
                value={form.notes}
                onChange={(e) => update("notes", e.target.value)}
                placeholder="Ceramic coated 2025-06 — use pH-neutral wash only"
              />
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Add Vehicle
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function InfoField({ label, value, fullWidth }) {
  return (
    <div style={fullWidth ? { gridColumn: "1 / -1" } : {}}>
      <div
        style={{
          fontSize: 9,
          letterSpacing: 2,
          textTransform: "uppercase",
          color: "var(--text-dim)",
          marginBottom: 2,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontSize: 12,
          color: value ? "var(--text-secondary)" : "var(--text-dim)",
        }}
      >
        {value || "—"}
      </div>
    </div>
  );
}
