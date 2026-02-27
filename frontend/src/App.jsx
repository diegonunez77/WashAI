import { useState, useEffect } from "react";
import { agent as agentApi, seed } from "./api";
import Dashboard from "./components/Dashboard";
import AgentChat from "./components/AgentChat";
import Customers from "./components/Customers";
import Services from "./components/Services";
import Bookings from "./components/Bookings";
import Invoices from "./components/Invoices";
import HeartbeatLog from "./components/HeartbeatLog";
import MessageInbox from "./components/MessageInbox";
import DataImport from "./components/DataImport";

/**
 * Main application shell.
 * Sidebar navigation + active page rendering.
 * The AI Chat is the primary workflow; other pages are monitoring views.
 */

const NAV_ITEMS = [
  { id: "chat", icon: "🤖", label: "Agent Chat" },
  { id: "dashboard", icon: "📊", label: "Dashboard" },
  { id: "messages", icon: "💬", label: "Messages" },
  { id: "bookings", icon: "📅", label: "Bookings" },
  { id: "customers", icon: "👥", label: "Customers" },
  { id: "services", icon: "🔧", label: "Services" },
  { id: "invoices", icon: "💰", label: "Invoices" },
  { id: "import", icon: "📥", label: "Import" },
  { id: "heartbeat", icon: "💓", label: "Heartbeat" },
];

export default function App() {
  const [activePage, setActivePage] = useState("chat");
  const [agentStatus, setAgentStatus] = useState(null);
  const [seeded, setSeeded] = useState(false);

  useEffect(() => {
    agentApi.status().then(setAgentStatus).catch(() => {});

    // Auto-seed on first load if DB is empty
    if (!seeded) {
      seed()
        .then((res) => {
          if (res.message?.includes("created")) {
            setSeeded(true);
          }
        })
        .catch(() => {});
    }
  }, []);

  const renderPage = () => {
    switch (activePage) {
      case "chat":
        return <AgentChat agentStatus={agentStatus} />;
      case "dashboard":
        return <Dashboard />;
      case "messages":
        return <MessageInbox />;
      case "bookings":
        return <Bookings />;
      case "customers":
        return <Customers />;
      case "services":
        return <Services />;
      case "invoices":
        return <Invoices />;
      case "import":
        return <DataImport />;
      case "heartbeat":
        return <HeartbeatLog />;
      default:
        return <AgentChat agentStatus={agentStatus} />;
    }
  };

  return (
    <div className="app-layout">
      {/* Sidebar */}
      <div className="sidebar">
        <div className="sidebar-logo">
          <h1>WASHAI</h1>
          <span>OpenClaw Agent Platform</span>
        </div>

        <nav className="sidebar-nav">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`nav-item ${activePage === item.id ? "active" : ""}`}
              onClick={() => setActivePage(item.id)}
            >
              <span className="nav-icon">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </nav>

        {/* Agent Status Indicator */}
        <div style={{ padding: "16px 20px", borderTop: "1px solid var(--border)" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div
              style={{
                width: 8,
                height: 8,
                borderRadius: "50%",
                background: agentStatus?.agent_available
                  ? "var(--green)"
                  : "var(--text-dim)",
              }}
            />
            <span
              style={{
                fontSize: 10,
                letterSpacing: 1,
                textTransform: "uppercase",
                color: agentStatus?.agent_available
                  ? "var(--green)"
                  : "var(--text-dim)",
              }}
            >
              {agentStatus?.agent_available ? "Agent Online" : "Agent Offline"}
            </span>
          </div>
          {agentStatus && (
            <div
              style={{
                fontSize: 9,
                color: "var(--text-dim)",
                marginTop: 4,
                letterSpacing: 1,
              }}
            >
              {agentStatus.skills_loaded} skills loaded
              {agentStatus.heartbeat_running ? " · heartbeat active" : ""}
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      <main className="main-content">{renderPage()}</main>
    </div>
  );
}
