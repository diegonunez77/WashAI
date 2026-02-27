import { useState } from "react";

const modules = [
  {
    id: "leads",
    icon: "⚡",
    color: "#FF4D1C",
    title: "Lead Generation Engine",
    subtitle: "Automated Multi-Channel Capture",
    description: "Automatically pull leads from every channel into one unified pipeline — no manual entry.",
    features: [
      { name: "AI Website Chat Widget", detail: "Trained on your services & pricing; qualifies leads 24/7" },
      { name: "Google My Business Integration", detail: "Auto-respond to inquiries, capture contact info" },
      { name: "Facebook/Instagram DM Bot", detail: "Automated social media lead capture & qualification" },
      { name: "Lead Scoring Engine", detail: "Score leads by vehicle type, urgency, and lifetime value" },
      { name: "SMS Keyword Campaigns", detail: "\"Text SHINE to 55555\" auto-enroll flows" },
      { name: "Referral Tracking Portal", detail: "Customers earn rewards for every referral booked" },
    ],
    flow: ["Ad / Search / Social", "→", "AI Chat / Form", "→", "Lead Scored", "→", "CRM Entry"],
  },
  {
    id: "scheduling",
    icon: "📅",
    color: "#00D4FF",
    title: "Smart Scheduling System",
    subtitle: "Zero-Friction Booking Pipeline",
    description: "Leads convert to bookings automatically. Technician routes optimized. Zero phone tag.",
    features: [
      { name: "AI Booking Assistant", detail: "Conversational scheduling via SMS, chat, or voice" },
      { name: "Dynamic Availability Calendar", detail: "Real-time slots based on tech location & travel time" },
      { name: "Deposit Collection", detail: "Stripe integration — secure booking with 20-30% deposit" },
      { name: "Route Optimization", detail: "Auto-cluster appointments by zip code to cut drive time" },
      { name: "Waitlist Automation", detail: "Auto-fill cancellations from waitlist in under 2 minutes" },
      { name: "Multi-Location Support", detail: "Manage shop + mobile units on one unified calendar" },
    ],
    flow: ["Lead Qualifies", "→", "AI Picks Slot", "→", "Deposit Paid", "→", "Job Confirmed"],
  },
  {
    id: "communications",
    icon: "💬",
    color: "#FFD93D",
    title: "Automated Communication Hub",
    subtitle: "Every Touchpoint, Hands-Free",
    description: "From booking confirmation to post-service review request — every message sent automatically.",
    features: [
      { name: "Booking Confirmation Sequence", detail: "Instant SMS + Email with prep instructions" },
      { name: "24-Hour Reminder", detail: "Reduce no-shows by 40% with smart reminders" },
      { name: "Technician En-Route Alert", detail: "Real-time GPS ping when tech is 15 min away" },
      { name: "Job Completion + Invoice", detail: "Auto-send invoice with photo proof of work" },
      { name: "Review Request Automation", detail: "Google & Yelp review links sent 2 hrs post-job" },
      { name: "Re-Engagement Campaigns", detail: "\"It's been 90 days\" win-back SMS flows" },
    ],
    flow: ["Booked", "→", "Reminded", "→", "En Route", "→", "Invoice", "→", "Review"],
  },
  {
    id: "crm",
    icon: "🗂",
    color: "#7C3AFF",
    title: "Customer Management (CRM)",
    subtitle: "Know Every Car. Every Customer.",
    description: "A detailing-specific CRM that tracks vehicle history, preferences, and lifetime value.",
    features: [
      { name: "Vehicle Profiles", detail: "Year, make, model, paint type, condition history" },
      { name: "Service History Timeline", detail: "Every past job, product used, and technician logged" },
      { name: "Membership & Packages", detail: "Monthly plans, prepaid packages, loyalty tiers" },
      { name: "Customer Lifetime Value", detail: "Auto-calculate LTV and flag your top 20%" },
      { name: "Notes & Preferences", detail: "\"Prefers rear entrance, has a dog\" — always remembered" },
      { name: "Segment & Broadcast", detail: "Message all ceramic coating clients or SUV owners" },
    ],
    flow: ["New Lead", "→", "Customer Profile", "→", "Vehicle Added", "→", "Lifetime Tracking"],
  },
  {
    id: "operations",
    icon: "🔧",
    color: "#00FF94",
    title: "Operations & Team Management",
    subtitle: "Run Your Crew From One Screen",
    description: "Dispatch techs, track jobs in real-time, manage inventory and job quality.",
    features: [
      { name: "Technician Mobile App", detail: "Job details, customer notes, before/after photo upload" },
      { name: "Real-Time Job Board", detail: "Dispatcher view — see all active jobs on a live map" },
      { name: "Digital Checklists", detail: "Customizable QC checklists per service type" },
      { name: "Inventory Tracking", detail: "Low-stock alerts for chemicals, pads, microfibers" },
      { name: "Time Tracking", detail: "Clock in/out per job for labor cost analysis" },
      { name: "Performance Dashboards", detail: "Revenue per tech, jobs per day, avg ticket size" },
    ],
    flow: ["Job Assigned", "→", "Tech Notified", "→", "Checklist Done", "→", "Photos Uploaded", "→", "Complete"],
  },
  {
    id: "revenue",
    icon: "💰",
    color: "#FF6B9D",
    title: "Revenue Optimization",
    subtitle: "Upsell Engine & Analytics",
    description: "AI identifies upsell opportunities and surfaces insights to maximize every ticket.",
    features: [
      { name: "AI Upsell Suggestions", detail: "\"This vehicle is due for paint correction\" at booking" },
      { name: "Dynamic Pricing", detail: "Surge pricing on weekends, discounts on slow days" },
      { name: "Package Builder", detail: "Create & sell bundles — Bronze / Silver / Gold tiers" },
      { name: "Revenue Forecasting", detail: "Predict next 30/60/90 day revenue from pipeline" },
      { name: "Discount & Promo Engine", detail: "Time-limited offers auto-sent to re-engage segments" },
      { name: "P&L Dashboard", detail: "Real revenue vs. costs vs. targets in real time" },
    ],
    flow: ["Booking Created", "→", "AI Suggests Add-On", "→", "Customer Accepts", "→", "Ticket $↑"],
  },
];

const techStack = [
  { category: "Core Platform", tools: ["OpenClaw CRM Engine", "Custom React Dashboard", "Node.js Backend API"] },
  { category: "AI & Automation", tools: ["Claude AI (Anthropic)", "OpenAI Whisper (Voice)", "Make.com / Zapier"] },
  { category: "Communications", tools: ["Twilio (SMS/Voice)", "SendGrid (Email)", "Intercom (Chat)"] },
  { category: "Payments", tools: ["Stripe", "Square (POS)", "PayPal"] },
  { category: "Integrations", tools: ["Google My Business API", "Meta Ads API", "QuickBooks Online"] },
  { category: "Infrastructure", tools: ["AWS / Vercel", "Postgres + Redis", "Cloudflare CDN"] },
];

const phases = [
  { phase: "Phase 1", duration: "Weeks 1–4", title: "Foundation", color: "#FF4D1C", items: ["CRM + customer profiles", "Online booking calendar", "Stripe payment integration", "SMS/Email confirmations"] },
  { phase: "Phase 2", duration: "Weeks 5–8", title: "Automation", color: "#00D4FF", items: ["AI chat widget launch", "Lead scoring pipeline", "Review request flows", "Technician mobile app"] },
  { phase: "Phase 3", duration: "Weeks 9–12", title: "Intelligence", color: "#00FF94", items: ["AI upsell engine", "Route optimization", "Revenue forecasting", "Referral portal launch"] },
  { phase: "Phase 4", duration: "Weeks 13–16", title: "Scale", color: "#7C3AFF", items: ["Multi-location support", "Franchise dashboard", "API marketplace", "White-label rollout"] },
];

export default function OpenClawPlatform() {
  const [activeModule, setActiveModule] = useState(null);
  const [activeTab, setActiveTab] = useState("modules");

  const active = modules.find(m => m.id === activeModule);

  return (
    <div style={{
      fontFamily: "'DM Mono', 'Courier New', monospace",
      background: "#0A0A0A",
      color: "#F0EDE8",
      minHeight: "100vh",
      overflowX: "hidden",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=DM+Mono:wght@300;400;500&family=Bebas+Neue&display=swap');
        
        * { box-sizing: border-box; margin: 0; padding: 0; }

        .hero-title {
          font-family: 'Bebas Neue', sans-serif;
          font-size: clamp(56px, 10vw, 120px);
          line-height: 0.9;
          letter-spacing: 2px;
          background: linear-gradient(135deg, #FF4D1C 0%, #FFD93D 50%, #FF4D1C 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
          background-clip: text;
        }

        .tab-btn {
          background: none;
          border: 1px solid #333;
          color: #888;
          padding: 10px 24px;
          font-family: 'DM Mono', monospace;
          font-size: 12px;
          cursor: pointer;
          letter-spacing: 2px;
          text-transform: uppercase;
          transition: all 0.2s;
        }
        .tab-btn.active {
          background: #FF4D1C;
          border-color: #FF4D1C;
          color: white;
        }
        .tab-btn:hover:not(.active) { border-color: #FF4D1C; color: #FF4D1C; }

        .module-card {
          border: 1px solid #1E1E1E;
          background: #111;
          padding: 24px;
          cursor: pointer;
          transition: all 0.25s ease;
          position: relative;
          overflow: hidden;
        }
        .module-card:hover { border-color: var(--c); transform: translateY(-2px); }
        .module-card.active { border-color: var(--c); background: #161616; }
        .module-card::before {
          content: '';
          position: absolute;
          top: 0; left: 0; right: 0;
          height: 2px;
          background: var(--c);
          transform: scaleX(0);
          transition: transform 0.3s;
        }
        .module-card:hover::before, .module-card.active::before { transform: scaleX(1); }

        .feature-row {
          display: flex;
          gap: 12px;
          padding: 14px 0;
          border-bottom: 1px solid #1A1A1A;
          align-items: flex-start;
        }
        .feature-row:last-child { border-bottom: none; }

        .flow-pill {
          display: inline-block;
          padding: 4px 12px;
          border: 1px solid currentColor;
          font-size: 11px;
          letter-spacing: 1px;
          white-space: nowrap;
        }

        .phase-card {
          border-top: 3px solid var(--c);
          background: #111;
          padding: 24px;
        }

        .tech-row {
          background: #111;
          border: 1px solid #1E1E1E;
          padding: 16px 20px;
          display: flex;
          gap: 20px;
          align-items: center;
        }

        .stat-box {
          background: #111;
          border: 1px solid #1E1E1E;
          padding: 24px;
          text-align: center;
        }

        .glow-line {
          width: 60px;
          height: 2px;
          background: #FF4D1C;
          margin: 8px 0;
        }

        ::-webkit-scrollbar { width: 4px; }
        ::-webkit-scrollbar-track { background: #0A0A0A; }
        ::-webkit-scrollbar-thumb { background: #FF4D1C; }
      `}</style>

      {/* HERO */}
      <div style={{ padding: "80px 40px 60px", borderBottom: "1px solid #1E1E1E", position: "relative" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{ fontSize: 11, letterSpacing: 4, color: "#FF4D1C", marginBottom: 20, textTransform: "uppercase" }}>
            ◈ OpenClaw Platform Blueprint v1.0
          </div>
          <h1 className="hero-title">AUTO-PILOT<br />YOUR DETAIL<br />BUSINESS</h1>
          <div style={{ marginTop: 32, maxWidth: 600 }}>
            <p style={{ color: "#888", lineHeight: 1.7, fontSize: 14 }}>
              A full-stack automated platform for car detailing businesses — from first contact to five-star review. Built on OpenClaw to generate leads, book appointments, manage customers, and grow revenue without lifting a finger.
            </p>
          </div>

          {/* Key Stats */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 1, marginTop: 48, background: "#1E1E1E" }}>
            {[
              { n: "6", label: "Core Modules" },
              { n: "36+", label: "Automations" },
              { n: "16wk", label: "Rollout" },
              { n: "∞", label: "Scalability" },
            ].map(s => (
              <div key={s.n} className="stat-box" style={{ background: "#0A0A0A" }}>
                <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 48, color: "#FF4D1C", lineHeight: 1 }}>{s.n}</div>
                <div style={{ fontSize: 10, letterSpacing: 3, color: "#555", textTransform: "uppercase", marginTop: 4 }}>{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* NAV TABS */}
      <div style={{ borderBottom: "1px solid #1E1E1E", padding: "0 40px", background: "#0D0D0D" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "flex", gap: 0 }}>
          {[
            { id: "modules", label: "Platform Modules" },
            { id: "roadmap", label: "Roadmap" },
            { id: "tech", label: "Tech Stack" },
          ].map(t => (
            <button key={t.id} className={`tab-btn ${activeTab === t.id ? "active" : ""}`} onClick={() => setActiveTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "40px" }}>

        {/* MODULES TAB */}
        {activeTab === "modules" && (
          <div>
            <div style={{ fontSize: 11, letterSpacing: 3, color: "#555", textTransform: "uppercase", marginBottom: 24 }}>
              Click a module to explore → 6 modules
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 1, background: "#1E1E1E" }}>
              {modules.map(mod => (
                <div
                  key={mod.id}
                  className={`module-card ${activeModule === mod.id ? "active" : ""}`}
                  style={{ "--c": mod.color, background: "#0A0A0A" }}
                  onClick={() => setActiveModule(activeModule === mod.id ? null : mod.id)}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                    <span style={{ fontSize: 28 }}>{mod.icon}</span>
                    <div>
                      <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 22, letterSpacing: 1, color: mod.color }}>{mod.title}</div>
                      <div style={{ fontSize: 10, color: "#555", letterSpacing: 2, textTransform: "uppercase" }}>{mod.subtitle}</div>
                    </div>
                  </div>
                  <p style={{ fontSize: 12, color: "#777", lineHeight: 1.6 }}>{mod.description}</p>
                  <div style={{ marginTop: 12, fontSize: 10, color: mod.color, letterSpacing: 1 }}>
                    {activeModule === mod.id ? "▲ COLLAPSE" : "▼ EXPAND"}
                  </div>
                </div>
              ))}
            </div>

            {/* Expanded Module Detail */}
            {active && (
              <div style={{ marginTop: 1, background: "#0D0D0D", border: `1px solid ${active.color}`, borderTop: `3px solid ${active.color}`, padding: "32px" }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40 }}>
                  {/* Features */}
                  <div>
                    <div style={{ fontSize: 10, letterSpacing: 3, color: "#555", textTransform: "uppercase", marginBottom: 16 }}>Key Features</div>
                    {active.features.map(f => (
                      <div key={f.name} className="feature-row">
                        <div style={{ width: 6, height: 6, borderRadius: "50%", background: active.color, marginTop: 5, flexShrink: 0 }} />
                        <div>
                          <div style={{ fontSize: 13, fontWeight: 500, color: "#F0EDE8" }}>{f.name}</div>
                          <div style={{ fontSize: 11, color: "#666", marginTop: 2 }}>{f.detail}</div>
                        </div>
                      </div>
                    ))}
                  </div>

                  {/* Automation Flow */}
                  <div>
                    <div style={{ fontSize: 10, letterSpacing: 3, color: "#555", textTransform: "uppercase", marginBottom: 16 }}>Automation Flow</div>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
                      {active.flow.map((step, i) => (
                        <span key={i} className="flow-pill" style={{ color: step === "→" ? "#333" : active.color }}>
                          {step}
                        </span>
                      ))}
                    </div>

                    <div style={{ marginTop: 32, padding: 20, background: "#111", border: "1px solid #1E1E1E" }}>
                      <div style={{ fontSize: 10, letterSpacing: 2, color: "#555", textTransform: "uppercase", marginBottom: 12 }}>Why This Module Matters</div>
                      <div style={{ fontSize: 12, color: "#888", lineHeight: 1.8 }}>
                        {active.id === "leads" && "Most detail shops lose 60-70% of leads because nobody follows up fast enough. This module ensures every lead is captured and responded to in under 60 seconds — automatically."}
                        {active.id === "scheduling" && "Phone tag costs detail shops 4-8 hours a week. Automated booking means customers self-serve on their schedule, and deposits reduce no-shows by up to 40%."}
                        {active.id === "communications" && "Customers who feel informed don't call. Every automated touchpoint reduces inbound calls, boosts satisfaction scores, and drives review generation on autopilot."}
                        {active.id === "crm" && "Vehicle history is your competitive moat. When a customer returns and you already know their car, preferences, and last service, it creates trust that no competitor can easily replicate."}
                        {active.id === "operations" && "Dispatch chaos kills profitability. Route optimization alone can save 45+ minutes of drive time per tech per day — that's an extra job or two per week, per technician."}
                        {active.id === "revenue" && "The average detail shop leaves 20-30% of revenue on the table by not upselling. AI-powered suggestions at the right moment convert at 3-4x manual upselling rates."}
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ROADMAP TAB */}
        {activeTab === "roadmap" && (
          <div>
            <div style={{ fontSize: 11, letterSpacing: 3, color: "#555", textTransform: "uppercase", marginBottom: 24 }}>
              16-Week Implementation Plan
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 1, background: "#1E1E1E" }}>
              {phases.map(p => (
                <div key={p.phase} className="phase-card" style={{ "--c": p.color, background: "#0A0A0A" }}>
                  <div style={{ fontSize: 10, color: "#555", letterSpacing: 3, textTransform: "uppercase" }}>{p.phase}</div>
                  <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 36, color: p.color, letterSpacing: 2, marginTop: 4 }}>{p.title}</div>
                  <div style={{ fontSize: 11, color: "#555", marginBottom: 16 }}>{p.duration}</div>
                  {p.items.map(item => (
                    <div key={item} style={{ display: "flex", gap: 8, marginBottom: 8, alignItems: "flex-start" }}>
                      <span style={{ color: p.color, fontSize: 12, marginTop: 1 }}>✓</span>
                      <span style={{ fontSize: 12, color: "#888" }}>{item}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {/* Success Metrics */}
            <div style={{ marginTop: 32 }}>
              <div style={{ fontSize: 11, letterSpacing: 3, color: "#555", textTransform: "uppercase", marginBottom: 16 }}>
                Expected Outcomes by Week 16
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 1, background: "#1E1E1E" }}>
                {[
                  { metric: "40%", label: "Reduction in no-shows", color: "#FF4D1C" },
                  { metric: "3×", label: "Lead response speed", color: "#00D4FF" },
                  { metric: "25%", label: "Avg ticket size increase", color: "#00FF94" },
                  { metric: "60%", label: "Admin time saved / week", color: "#FFD93D" },
                  { metric: "4.8★", label: "Target review rating", color: "#FF6B9D" },
                  { metric: "2×", label: "Bookings per tech per day", color: "#7C3AFF" },
                ].map(m => (
                  <div key={m.label} className="stat-box" style={{ background: "#0A0A0A" }}>
                    <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 42, color: m.color, lineHeight: 1 }}>{m.metric}</div>
                    <div style={{ fontSize: 10, color: "#555", letterSpacing: 1, textTransform: "uppercase", marginTop: 6 }}>{m.label}</div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* TECH STACK TAB */}
        {activeTab === "tech" && (
          <div>
            <div style={{ fontSize: 11, letterSpacing: 3, color: "#555", textTransform: "uppercase", marginBottom: 24 }}>
              Technology Stack & Integrations
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 1, background: "#1E1E1E" }}>
              {techStack.map(row => (
                <div key={row.category} className="tech-row" style={{ background: "#0A0A0A" }}>
                  <div style={{ fontSize: 10, letterSpacing: 2, color: "#555", textTransform: "uppercase", minWidth: 160 }}>{row.category}</div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap", flex: 1 }}>
                    {row.tools.map(t => (
                      <span key={t} style={{ fontSize: 11, background: "#151515", border: "1px solid #2A2A2A", padding: "4px 12px", color: "#CCC", letterSpacing: 1 }}>{t}</span>
                    ))}
                  </div>
                </div>
              ))}
            </div>

            {/* Architecture Note */}
            <div style={{ marginTop: 32, padding: 28, background: "#0D0D0D", border: "1px solid #1E1E1E", borderLeft: "3px solid #FF4D1C" }}>
              <div style={{ fontSize: 10, letterSpacing: 3, color: "#555", textTransform: "uppercase", marginBottom: 12 }}>Architecture Philosophy</div>
              <p style={{ fontSize: 12, color: "#777", lineHeight: 1.9, maxWidth: 700 }}>
                OpenClaw operates as the central hub — every tool, channel, and integration speaks to it first. Customer data is single-source-of-truth. Automations are event-driven (no polling). AI components run as async services so they never block core booking or payment flows. The platform is built mobile-first: technicians, customers, and owners all primarily interact from phones.
              </p>
            </div>

            {/* Deployment Options */}
            <div style={{ marginTop: 24, display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 1, background: "#1E1E1E" }}>
              {[
                { title: "Single Shop", desc: "1 location, 1–3 techs. Full platform, lighter config.", color: "#00D4FF" },
                { title: "Mobile Fleet", desc: "2–10 mobile units. Route + dispatch optimized.", color: "#00FF94" },
                { title: "Multi-Location", desc: "Centralized ops, per-location reporting & calendars.", color: "#FFD93D" },
                { title: "Franchise / White-Label", desc: "Deploy to franchisees. Branded per owner.", color: "#7C3AFF" },
              ].map(d => (
                <div key={d.title} style={{ background: "#0A0A0A", padding: 20, borderTop: `2px solid ${d.color}` }}>
                  <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 24, color: d.color, letterSpacing: 1 }}>{d.title}</div>
                  <div style={{ fontSize: 11, color: "#666", marginTop: 6, lineHeight: 1.6 }}>{d.desc}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* FOOTER */}
      <div style={{ borderTop: "1px solid #1E1E1E", padding: "24px 40px", display: "flex", justifyContent: "space-between", alignItems: "center", marginTop: 40 }}>
        <div style={{ fontFamily: "'Bebas Neue', sans-serif", fontSize: 20, color: "#FF4D1C", letterSpacing: 2 }}>OPENCLAW</div>
        <div style={{ fontSize: 10, color: "#333", letterSpacing: 2, textTransform: "uppercase" }}>Platform Blueprint · Car Detailing · 2026</div>
      </div>
    </div>
  );
}
