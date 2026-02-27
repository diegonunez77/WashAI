import { useState, useEffect } from "react";
import { gateway, customers as customersApi } from "../api";

/**
 * Unified Message Inbox — all inbound/outbound messages across all channels.
 * Replaces checking 5 different apps for customer communications.
 * Pure DB reads for history — zero AI cost. Sending SMS costs Twilio credits.
 */

const CHANNEL_COLORS = {
  sms: "var(--accent)",
  web: "var(--blue)",
  instagram: "var(--purple)",
  google: "var(--yellow)",
  email: "var(--green)",
};

const CHANNEL_LABELS = {
  sms: "SMS",
  web: "Web Chat",
  instagram: "Instagram",
  google: "Google",
  email: "Email",
};

export default function MessageInbox() {
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState({ channel: "", direction: "" });
  const [gatewayHealth, setGatewayHealth] = useState(null);
  const [composing, setComposing] = useState(null);

  const loadMessages = () => {
    setLoading(true);
    gateway
      .messages(filter)
      .then(setMessages)
      .catch(console.error)
      .finally(() => setLoading(false));
  };

  useEffect(loadMessages, [filter.channel, filter.direction]);

  useEffect(() => {
    gateway.health().then(setGatewayHealth).catch(() => {});
  }, []);

  const handleSendSms = async (customerId, message) => {
    try {
      await gateway.sendSms(customerId, message);
      setComposing(null);
      loadMessages();
    } catch (e) {
      alert(e.message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h2 className="page-title">Messages</h2>
          <p className="page-subtitle">
            Unified inbox — {messages.length} messages across all channels
          </p>
        </div>
        <button className="btn btn-primary" onClick={() => setComposing({})}>
          + Send SMS
        </button>
      </div>

      {/* Integration Status */}
      {gatewayHealth && (
        <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap" }}>
          {Object.entries(gatewayHealth.adapters || {}).map(([name, status]) => (
            <div
              key={name}
              style={{
                padding: "6px 12px",
                border: `1px solid ${status.healthy ? "var(--green)" : "var(--border)"}`,
                background: status.healthy ? "rgba(39, 174, 96, 0.08)" : "transparent",
                fontSize: 10,
                letterSpacing: 1,
                textTransform: "uppercase",
                color: status.healthy ? "var(--green)" : "var(--text-dim)",
              }}
            >
              {name}: {status.detail}
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
      <div style={{ display: "flex", gap: 4, marginBottom: 20, flexWrap: "wrap" }}>
        <button
          className={`btn btn-sm ${!filter.channel ? "btn-primary" : ""}`}
          onClick={() => setFilter((f) => ({ ...f, channel: "" }))}
        >
          All Channels
        </button>
        {["sms", "web", "instagram", "google", "email"].map((ch) => (
          <button
            key={ch}
            className={`btn btn-sm ${filter.channel === ch ? "btn-primary" : ""}`}
            onClick={() => setFilter((f) => ({ ...f, channel: ch }))}
            style={{ borderColor: CHANNEL_COLORS[ch], color: filter.channel === ch ? undefined : CHANNEL_COLORS[ch] }}
          >
            {CHANNEL_LABELS[ch]}
          </button>
        ))}
        <span style={{ width: 1, background: "var(--border)", margin: "0 8px" }} />
        <button
          className={`btn btn-sm ${!filter.direction ? "btn-primary" : ""}`}
          onClick={() => setFilter((f) => ({ ...f, direction: "" }))}
        >
          All
        </button>
        <button
          className={`btn btn-sm ${filter.direction === "inbound" ? "btn-primary" : ""}`}
          onClick={() => setFilter((f) => ({ ...f, direction: "inbound" }))}
        >
          Inbound
        </button>
        <button
          className={`btn btn-sm ${filter.direction === "outbound" ? "btn-primary" : ""}`}
          onClick={() => setFilter((f) => ({ ...f, direction: "outbound" }))}
        >
          Outbound
        </button>
      </div>

      {/* Message List */}
      {loading ? (
        <p style={{ color: "var(--text-dim)", fontSize: 12 }}>Loading...</p>
      ) : messages.length === 0 ? (
        <div className="empty-state">
          <div className="icon">💬</div>
          <p>No messages yet</p>
          <p style={{ marginTop: 8, color: "var(--text-dim)", fontSize: 11 }}>
            Messages will appear here when integrations are configured
            (Twilio SMS, Google Business, etc.)
          </p>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {messages.map((m) => (
            <MessageRow key={m.id} message={m} />
          ))}
        </div>
      )}

      {/* Compose SMS Modal */}
      {composing && (
        <ComposeSmsModal
          onSend={handleSendSms}
          onCancel={() => setComposing(null)}
        />
      )}
    </div>
  );
}

function MessageRow({ message }) {
  const isInbound = message.direction === "inbound";
  const channelColor = CHANNEL_COLORS[message.channel] || "var(--text-dim)";
  const time = message.created_at
    ? new Date(message.created_at).toLocaleString("en-US", {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      })
    : "";

  return (
    <div
      style={{
        padding: "12px 16px",
        borderBottom: "1px solid var(--border)",
        display: "flex",
        gap: 12,
        alignItems: "flex-start",
      }}
    >
      {/* Direction indicator */}
      <div
        style={{
          width: 28,
          height: 28,
          borderRadius: "50%",
          background: isInbound ? "rgba(255, 77, 28, 0.12)" : "rgba(39, 174, 96, 0.12)",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: 12,
          flexShrink: 0,
        }}
      >
        {isInbound ? "←" : "→"}
      </div>

      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span
              style={{
                fontSize: 9,
                letterSpacing: 1,
                textTransform: "uppercase",
                color: channelColor,
                padding: "2px 6px",
                border: `1px solid ${channelColor}`,
              }}
            >
              {CHANNEL_LABELS[message.channel] || message.channel}
            </span>
            {message.customer && (
              <span style={{ fontSize: 12, color: "var(--text-primary)", fontWeight: 500 }}>
                {message.customer.first_name} {message.customer.last_name}
              </span>
            )}
            {message.sender_id && (
              <span style={{ fontSize: 10, color: "var(--text-dim)" }}>
                {message.sender_id}
              </span>
            )}
          </div>
          <span style={{ fontSize: 10, color: "var(--text-dim)", flexShrink: 0 }}>{time}</span>
        </div>
        <div style={{ fontSize: 12, color: "var(--text-secondary)", lineHeight: 1.5 }}>
          {message.content}
        </div>
        {message.status && message.status !== "delivered" && (
          <span style={{
            fontSize: 9,
            color: message.status === "failed" ? "#FF3333" : "var(--text-dim)",
            marginTop: 4,
            display: "inline-block",
          }}>
            {message.status}
          </span>
        )}
      </div>
    </div>
  );
}

function ComposeSmsModal({ onSend, onCancel }) {
  const [customerSearch, setCustomerSearch] = useState("");
  const [customerList, setCustomerList] = useState([]);
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [message, setMessage] = useState("");
  const [sending, setSending] = useState(false);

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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedCustomer || !message.trim()) return;
    setSending(true);
    await onSend(selectedCustomer.id, message.trim());
    setSending(false);
  };

  return (
    <div className="modal-overlay" onClick={onCancel}>
      <div className="modal" onClick={(e) => e.stopPropagation()} style={{ minWidth: 500 }}>
        <h3 className="modal-title">Send SMS</h3>
        <form onSubmit={handleSubmit}>
          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label">Customer *</label>
            <input
              className="form-input"
              value={selectedCustomer ? `${selectedCustomer.first_name} ${selectedCustomer.last_name} (${selectedCustomer.phone})` : customerSearch}
              onChange={(e) => {
                setCustomerSearch(e.target.value);
                setSelectedCustomer(null);
              }}
              placeholder="Search by name or phone..."
              style={{ width: "100%" }}
            />
            {customerList.length > 0 && !selectedCustomer && (
              <div style={{ border: "1px solid var(--border)", background: "var(--bg-primary)", maxHeight: 150, overflowY: "auto" }}>
                {customerList.map((c) => (
                  <div
                    key={c.id}
                    onClick={() => {
                      setSelectedCustomer(c);
                      setCustomerList([]);
                    }}
                    style={{ padding: "8px 12px", cursor: "pointer", fontSize: 12, borderBottom: "1px solid var(--border)" }}
                    onMouseEnter={(e) => (e.target.style.background = "var(--bg-hover)")}
                    onMouseLeave={(e) => (e.target.style.background = "transparent")}
                  >
                    <span style={{ color: "var(--text-primary)" }}>{c.first_name} {c.last_name}</span>
                    <span style={{ color: "var(--text-dim)", marginLeft: 8, fontSize: 11 }}>{c.phone}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="form-group" style={{ marginBottom: 16 }}>
            <label className="form-label">Message *</label>
            <textarea
              className="form-textarea"
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Type your SMS message..."
              style={{ minHeight: 100 }}
              maxLength={1600}
            />
            <div style={{ fontSize: 10, color: message.length > 160 ? "var(--yellow)" : "var(--text-dim)", marginTop: 4 }}>
              {message.length}/160 chars {message.length > 160 ? `(${Math.ceil(message.length / 160)} segments)` : ""}
            </div>
          </div>

          <div className="modal-actions">
            <button type="button" className="btn" onClick={onCancel}>Cancel</button>
            <button type="submit" className="btn btn-primary" disabled={sending || !selectedCustomer || !message.trim()}>
              {sending ? "Sending..." : "Send SMS"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
