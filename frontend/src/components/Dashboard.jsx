import { useState, useEffect } from "react";
import { dashboard, bookings as bookingsApi } from "../api";

/**
 * Dashboard — business operations monitoring at a glance.
 * Shows KPIs, today's schedule, and upcoming bookings.
 * Pure DB reads — zero AI cost. Use CRUD pages for writes, agent for AI tasks.
 */

export default function Dashboard() {
  const [stats, setStats] = useState(null);
  const [todaysBookings, setTodaysBookings] = useState([]);
  const [tomorrowsBookings, setTomorrowsBookings] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const today = new Date().toISOString().split("T")[0];
    const tmrw = new Date(Date.now() + 86400000).toISOString().split("T")[0];
    Promise.all([
      dashboard.stats(),
      bookingsApi.list({ date_from: today, date_to: today }),
      bookingsApi.list({ date_from: tmrw, date_to: tmrw }),
    ])
      .then(([s, b, t]) => {
        setStats(s);
        setTodaysBookings(b);
        setTomorrowsBookings(t);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <LoadingState />;

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Dashboard</h2>
          <p className="page-subtitle">Business operations overview</p>
        </div>
      </div>

      {/* KPI Cards */}
      {stats && (
        <div className="stats-grid">
          <StatCard
            value={stats.todays_jobs}
            label="Today's Jobs"
            color="var(--accent)"
          />
          <StatCard
            value={stats.tomorrows_jobs}
            label="Tomorrow's Jobs"
            color="var(--blue)"
          />
          <StatCard
            value={stats.total_customers}
            label="Total Customers"
            color="var(--purple)"
          />
          <StatCard
            value={`$${stats.revenue_this_week.toFixed(0)}`}
            label="Revenue This Week"
            color="var(--green)"
          />
          <StatCard
            value={`$${stats.revenue_this_month.toFixed(0)}`}
            label="Revenue This Month"
            color="var(--yellow)"
          />
          <StatCard
            value={stats.completed_jobs_this_week}
            label="Completed This Week"
            color="var(--green)"
          />
          <StatCard
            value={stats.pending_invoices}
            label="Pending Invoices"
            color={stats.pending_invoices > 0 ? "var(--pink)" : "var(--text-dim)"}
          />
        </div>
      )}

      {/* Today's Schedule */}
      <div className="section-divider">Today's Schedule</div>
      {todaysBookings.length === 0 ? (
        <div className="empty-state">
          <div className="icon">📅</div>
          <p>No bookings scheduled for today</p>
        </div>
      ) : (
        <ScheduleTable bookings={todaysBookings} />
      )}

      {/* Tomorrow's Schedule */}
      <div className="section-divider" style={{ marginTop: 32 }}>
        Tomorrow's Schedule
        {tomorrowsBookings.length > 0 && (
          <span style={{ color: "var(--text-dim)", fontWeight: 400, fontSize: 11, marginLeft: 8 }}>
            {tomorrowsBookings.length} job(s)
          </span>
        )}
      </div>
      {tomorrowsBookings.length === 0 ? (
        <div className="empty-state">
          <div className="icon">📋</div>
          <p>No bookings scheduled for tomorrow</p>
          <p style={{ marginTop: 4, fontSize: 11, color: "var(--text-dim)" }}>
            Slow day — consider running a promo via the agent
          </p>
        </div>
      ) : (
        <ScheduleTable bookings={tomorrowsBookings} />
      )}
    </div>
  );
}

function ScheduleTable({ bookings }) {
  return (
    <table className="data-table">
      <thead>
        <tr>
          <th>Time</th>
          <th>Customer</th>
          <th>Vehicle</th>
          <th>Services</th>
          <th>Address</th>
          <th>Total</th>
          <th>Status</th>
        </tr>
      </thead>
      <tbody>
        {bookings
          .sort((a, b) => a.booking_time.localeCompare(b.booking_time))
          .map((b) => (
            <tr key={b.id}>
              <td style={{ color: "var(--accent)", fontWeight: 500 }}>
                {formatTime(b.booking_time)}
              </td>
              <td>
                {b.customer
                  ? `${b.customer.first_name} ${b.customer.last_name}`
                  : "—"}
              </td>
              <td style={{ color: "var(--text-muted)" }}>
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
              <td style={{ color: "var(--text-muted)", fontSize: 11 }}>
                {b.address || "—"}
              </td>
              <td style={{ color: "var(--green)" }}>
                ${b.total_amount.toFixed(2)}
              </td>
              <td>
                <span className={`badge badge-${b.status}`}>{b.status}</span>
              </td>
            </tr>
          ))}
      </tbody>
    </table>
  );
}

function StatCard({ value, label, color }) {
  return (
    <div className="stat-card">
      <div className="stat-value" style={{ color }}>
        {value}
      </div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function LoadingState() {
  return (
    <div className="empty-state">
      <p style={{ color: "var(--text-dim)" }}>Loading dashboard...</p>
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
