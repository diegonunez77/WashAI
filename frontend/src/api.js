/**
 * WashAI API Client
 *
 * Two cost tiers:
 *   FREE (direct DB):  dashboard, customers, vehicles, services, bookings, invoices
 *   PAID (Claude API):  agent.chat — each call = 1 API request to Anthropic
 *
 * The frontend should route through free endpoints for all standard CRUD.
 * Agent chat is reserved for AI reasoning tasks only.
 */

const BASE = "/api";

async function request(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    const detail = err.detail || "Request failed";
    throw new Error(typeof detail === "object" ? JSON.stringify(detail) : detail);
  }
  return res.json();
}

// ─── Agent (AI-powered — each call costs tokens) ───

export const agent = {
  chat: (message, sessionId = "default") =>
    request("/agent/chat", {
      method: "POST",
      body: JSON.stringify({ message, session_id: sessionId }),
    }),

  reset: (sessionId = "default") =>
    request(`/agent/reset?session_id=${sessionId}`, { method: "POST" }),

  status: () => request("/agent/status"),

  heartbeatLog: (limit = 50) => request(`/agent/heartbeat-log?limit=${limit}`),

  runHeartbeat: () => request("/agent/run-heartbeat", { method: "POST" }),
};

// ─── Dashboard (free — direct DB) ───

export const dashboard = {
  stats: () => request("/dashboard"),
};

// ─── Customers (free — direct DB) ───

export const customers = {
  list: (search = "") =>
    request(`/customers${search ? `?search=${encodeURIComponent(search)}` : ""}`),
  get: (id) => request(`/customers/${id}`),
  create: (data) =>
    request("/customers", { method: "POST", body: JSON.stringify(data) }),
  update: (id, data) =>
    request(`/customers/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  delete: (id) => request(`/customers/${id}`, { method: "DELETE" }),
};

// ─── Vehicles (free — direct DB) ───

export const vehicles = {
  list: (customerId) =>
    request(`/vehicles${customerId ? `?customer_id=${customerId}` : ""}`),
  create: (data) =>
    request("/vehicles", { method: "POST", body: JSON.stringify(data) }),
  delete: (id) => request(`/vehicles/${id}`, { method: "DELETE" }),
};

// ─── Services (free — direct DB) ───

export const services = {
  list: (activeOnly = false) =>
    request(`/services${activeOnly ? "?active_only=true" : ""}`),
  create: (data) =>
    request("/services", { method: "POST", body: JSON.stringify(data) }),
  update: (id, data) =>
    request(`/services/${id}`, { method: "PUT", body: JSON.stringify(data) }),
  delete: (id) => request(`/services/${id}`, { method: "DELETE" }),
};

// ─── Bookings (free — direct DB) ───

export const bookings = {
  list: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    const qs = params.toString();
    return request(`/bookings${qs ? `?${qs}` : ""}`);
  },
  get: (id) => request(`/bookings/${id}`),
  create: (data) =>
    request("/bookings", { method: "POST", body: JSON.stringify(data) }),
  updateStatus: (id, status) =>
    request(`/bookings/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
  delete: (id) => request(`/bookings/${id}`, { method: "DELETE" }),
  generateInvoice: (id) =>
    request(`/bookings/${id}/generate-invoice`, { method: "POST" }),
  checkConflicts: (date, time, durationMinutes, excludeId) => {
    const params = new URLSearchParams({ date, time, duration_minutes: durationMinutes });
    if (excludeId) params.set("exclude_booking_id", excludeId);
    return request(`/bookings/check-conflicts?${params}`);
  },
};

// ─── Invoices (free — direct DB) ───

export const invoices = {
  list: (status) =>
    request(`/invoices${status ? `?status=${status}` : ""}`),
  create: (data) =>
    request("/invoices", { method: "POST", body: JSON.stringify(data) }),
  updateStatus: (id, status) =>
    request(`/invoices/${id}/status`, {
      method: "PATCH",
      body: JSON.stringify({ status }),
    }),
};

// ─── Analytics (free — direct DB) ───

export const analytics = {
  get: (days = 30) => request(`/analytics?days=${days}`),
};

// ─── Message Gateway (integration hub) ───

export const gateway = {
  health: () => request("/gateway/health"),
  messages: (filters = {}) => {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v) params.set(k, v);
    });
    const qs = params.toString();
    return request(`/gateway/messages${qs ? `?${qs}` : ""}`);
  },
  customerMessages: (customerId, limit = 50) =>
    request(`/gateway/messages/${customerId}?limit=${limit}`),
  sendSms: (customerId, message) =>
    request(`/gateway/send-sms?customer_id=${customerId}&message=${encodeURIComponent(message)}`, {
      method: "POST",
    }),
};

// ─── Data Import (CRM migration) ───

export const dataImport = {
  crmOptions: () => request("/import/crm-options"),

  preview: async (file, crmSource = "generic") => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("crm_source", crmSource);
    const res = await fetch(`${BASE}/import/preview`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      const detail = err.detail || "Preview failed";
      throw new Error(typeof detail === "object" ? JSON.stringify(detail) : detail);
    }
    return res.json();
  },

  commit: async (file, crmSource = "generic", skipDuplicates = true) => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("crm_source", crmSource);
    formData.append("skip_duplicates", skipDuplicates);
    const res = await fetch(`${BASE}/import/commit`, {
      method: "POST",
      body: formData,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: res.statusText }));
      const detail = err.detail || "Import failed";
      throw new Error(typeof detail === "object" ? JSON.stringify(detail) : detail);
    }
    return res.json();
  },

  template: (crmSource) => request(`/import/template/${crmSource}`),
};

// ─── Seed ───

export const seed = () => request("/seed", { method: "POST" });
