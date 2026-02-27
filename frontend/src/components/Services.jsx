import { useState, useEffect } from "react";
import { services as servicesApi } from "../api";

/**
 * Services catalog view — manage the detailing service menu.
 * This is one of the few views with direct CRUD (services rarely
 * change and are easier to manage in a form than via chat).
 */

export default function Services() {
  const [serviceList, setServiceList] = useState([]);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState(null);
  const [loading, setLoading] = useState(true);

  const loadServices = () => {
    servicesApi
      .list()
      .then(setServiceList)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(loadServices, []);

  const handleSave = async (data) => {
    if (editing) {
      await servicesApi.update(editing.id, data);
    } else {
      await servicesApi.create(data);
    }
    setShowForm(false);
    setEditing(null);
    loadServices();
  };

  const handleDelete = async (id) => {
    if (!confirm("Delete this service?")) return;
    await servicesApi.delete(id);
    loadServices();
  };

  const categories = [...new Set(serviceList.map((s) => s.category).filter(Boolean))];

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Services</h2>
          <p className="page-subtitle">Detailing service catalog</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            setEditing(null);
            setShowForm(true);
          }}
        >
          + Add Service
        </button>
      </div>

      {loading ? (
        <p style={{ color: "var(--text-dim)", fontSize: 12 }}>Loading...</p>
      ) : (
        categories.map((cat) => (
          <div key={cat} style={{ marginBottom: 24 }}>
            <div className="section-divider">{cat}</div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(auto-fill, minmax(280px, 1fr))",
                gap: 1,
                background: "var(--border)",
              }}
            >
              {serviceList
                .filter((s) => s.category === cat)
                .map((s) => (
                  <div
                    key={s.id}
                    className="card"
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      justifyContent: "space-between",
                    }}
                  >
                    <div>
                      <div
                        style={{
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "flex-start",
                        }}
                      >
                        <h4
                          style={{
                            fontFamily: "var(--font-display)",
                            fontSize: 16,
                            fontWeight: 700,
                            color: "var(--text-primary)",
                          }}
                        >
                          {s.name}
                        </h4>
                        <span
                          style={{
                            fontFamily: "var(--font-display)",
                            fontSize: 22,
                            fontWeight: 800,
                            color: "var(--green)",
                          }}
                        >
                          ${s.base_price.toFixed(0)}
                        </span>
                      </div>
                      <p
                        style={{
                          fontSize: 11,
                          color: "var(--text-muted)",
                          lineHeight: 1.6,
                          marginTop: 8,
                        }}
                      >
                        {s.description}
                      </p>
                    </div>
                    <div
                      style={{
                        marginTop: 12,
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                      }}
                    >
                      <span style={{ fontSize: 10, color: "var(--text-dim)", letterSpacing: 1 }}>
                        {s.duration_minutes} MIN
                      </span>
                      <div style={{ display: "flex", gap: 4 }}>
                        <button
                          className="btn btn-sm"
                          onClick={() => {
                            setEditing(s);
                            setShowForm(true);
                          }}
                        >
                          Edit
                        </button>
                        <button
                          className="btn btn-sm btn-danger"
                          onClick={() => handleDelete(s.id)}
                        >
                          Del
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
            </div>
          </div>
        ))
      )}

      {/* Add/Edit Modal */}
      {showForm && (
        <ServiceForm
          initial={editing}
          onSave={handleSave}
          onCancel={() => {
            setShowForm(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function ServiceForm({ initial, onSave, onCancel }) {
  const [form, setForm] = useState({
    name: initial?.name || "",
    description: initial?.description || "",
    category: initial?.category || "Wash",
    base_price: initial?.base_price || 0,
    duration_minutes: initial?.duration_minutes || 60,
    is_active: initial?.is_active ?? true,
  });

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const handleSubmit = (e) => {
    e.preventDefault();
    onSave({
      ...form,
      base_price: parseFloat(form.base_price),
      duration_minutes: parseInt(form.duration_minutes),
    });
  };

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3 className="modal-title">
          {initial ? "Edit Service" : "New Service"}
        </h3>
        <form onSubmit={handleSubmit}>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Name</label>
              <input
                className="form-input"
                value={form.name}
                onChange={(e) => update("name", e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Category</label>
              <select
                className="form-select"
                value={form.category}
                onChange={(e) => update("category", e.target.value)}
              >
                <option>Wash</option>
                <option>Detail</option>
                <option>Protection</option>
                <option>Correction</option>
              </select>
            </div>
            <div className="form-group">
              <label className="form-label">Price ($)</label>
              <input
                className="form-input"
                type="number"
                step="0.01"
                value={form.base_price}
                onChange={(e) => update("base_price", e.target.value)}
                required
              />
            </div>
            <div className="form-group">
              <label className="form-label">Duration (min)</label>
              <input
                className="form-input"
                type="number"
                value={form.duration_minutes}
                onChange={(e) => update("duration_minutes", e.target.value)}
                required
              />
            </div>
            <div className="form-group full-width">
              <label className="form-label">Description</label>
              <textarea
                className="form-textarea"
                value={form.description}
                onChange={(e) => update("description", e.target.value)}
              />
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={onCancel}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              {initial ? "Update" : "Create"} Service
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
