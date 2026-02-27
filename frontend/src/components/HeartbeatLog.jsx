import { useState, useEffect } from "react";
import { agent as agentApi } from "../api";

/**
 * Heartbeat Log — monitor the OpenClaw daemon's proactive automations.
 *
 * Shows the output of scheduled tasks:
 * - Morning briefings (today's schedule summary)
 * - Booking reminders (24hr ahead alerts)
 * - Re-engagement scans (90+ day inactive customers)
 * - Invoice checks (completed jobs without invoices)
 *
 * In production, these events would trigger SMS/WhatsApp messages.
 * In the MVP, they're logged here for visibility.
 */

const EVENT_CONFIG = {
  morning_briefing: { icon: "☀️", color: "var(--yellow)", label: "Morning Briefing" },
  reminder: { icon: "🔔", color: "var(--blue)", label: "Reminder" },
  reengagement: { icon: "📩", color: "var(--purple)", label: "Re-Engagement" },
  invoice_needed: { icon: "💰", color: "var(--pink)", label: "Invoice Needed" },
};

export default function HeartbeatLog() {
  const [events, setEvents] = useState([]);
  const [loading, setLoading] = useState(true);

  const loadEvents = () => {
    agentApi
      .heartbeatLog(100)
      .then((res) => setEvents(res.events))
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(loadEvents, []);

  const handleRunNow = async () => {
    setLoading(true);
    await agentApi.runHeartbeat();
    setTimeout(loadEvents, 500);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Heartbeat</h2>
          <p className="page-subtitle">
            OpenClaw daemon — proactive automation log
          </p>
        </div>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="btn" onClick={loadEvents}>
            Refresh
          </button>
          <button className="btn btn-primary" onClick={handleRunNow}>
            Run Now
          </button>
        </div>
      </div>

      {/* Explanation */}
      <div
        style={{
          padding: 16,
          border: "1px solid var(--border)",
          borderLeft: "3px solid var(--accent)",
          background: "var(--bg-secondary)",
          marginBottom: 24,
        }}
      >
        <div
          style={{
            fontSize: 10,
            letterSpacing: 2,
            textTransform: "uppercase",
            color: "var(--accent)",
            marginBottom: 6,
          }}
        >
          About the Heartbeat Daemon
        </div>
        <p
          style={{
            fontSize: 11,
            color: "var(--text-muted)",
            lineHeight: 1.7,
          }}
        >
          The OpenClaw heartbeat runs 24/7 on a schedule. It scans for upcoming
          bookings that need reminders, completed jobs without invoices, inactive
          customers ripe for re-engagement, and produces daily morning briefings.
          In production, these events trigger SMS/WhatsApp messages via Twilio.
        </p>
      </div>

      {loading ? (
        <p style={{ color: "var(--text-dim)", fontSize: 12 }}>Loading...</p>
      ) : events.length === 0 ? (
        <div className="empty-state">
          <div className="icon">💓</div>
          <p>No heartbeat events yet</p>
          <p style={{ marginTop: 8, color: "var(--text-dim)" }}>
            Click "Run Now" to trigger a manual heartbeat scan
          </p>
        </div>
      ) : (
        <div>
          {events.map((evt, i) => {
            const config = EVENT_CONFIG[evt.type] || {
              icon: "📋",
              color: "var(--text-secondary)",
              label: evt.type,
            };
            return (
              <div
                key={i}
                style={{
                  display: "flex",
                  gap: 16,
                  padding: "14px 0",
                  borderBottom: "1px solid var(--border)",
                  alignItems: "flex-start",
                }}
              >
                <div
                  style={{
                    width: 32,
                    height: 32,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 18,
                    flexShrink: 0,
                  }}
                >
                  {config.icon}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div
                    style={{
                      display: "flex",
                      gap: 8,
                      alignItems: "center",
                      marginBottom: 4,
                    }}
                  >
                    <span
                      style={{
                        fontSize: 10,
                        letterSpacing: 1,
                        textTransform: "uppercase",
                        color: config.color,
                        fontWeight: 500,
                      }}
                    >
                      {config.label}
                    </span>
                    <span
                      style={{
                        fontSize: 9,
                        color: "var(--text-dim)",
                        letterSpacing: 1,
                      }}
                    >
                      {formatTimestamp(evt.timestamp)}
                    </span>
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-secondary)",
                      lineHeight: 1.7,
                      whiteSpace: "pre-wrap",
                    }}
                  >
                    {evt.message}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

function formatTimestamp(ts) {
  if (!ts) return "";
  const d = new Date(ts);
  return d.toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}
