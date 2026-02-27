import { useState } from "react";

// How OpenClaw's actual architecture maps to each platform feature
const agentSkills = [
  {
    id: "lead-capture",
    skillName: "lead-capture.md",
    icon: "⚡",
    color: "#FF4D1C",
    module: "Lead Generation",
    headline: "24/7 Lead Capture Agent",
    what: "OpenClaw runs as a persistent daemon, always on. It listens on WhatsApp, Telegram, Instagram DMs, and SMS — the channels customers actually use — and handles every incoming inquiry automatically.",
    howOcWorks: [
      { feature: "Multi-channel routing", detail: "OpenClaw's Gateway natively routes messages from WhatsApp, Telegram, and SMS into the same agent queue — no custom webhook glue required" },
      { feature: "Heartbeat scheduling", detail: "OpenClaw's built-in cron/heartbeat system lets it proactively check for new Google My Business inquiries every 15 minutes and respond before competitors do" },
      { feature: "Lead Qualification Skill", detail: "A custom SKILL.md teaches the agent to ask qualifying questions (vehicle type, service needed, ZIP code) and score the lead before any human sees it" },
      { feature: "Memory persistence", detail: "Conversation history stored as local Markdown files means the agent remembers a returning lead — no awkward repeat questions" },
    ],
    skillSnippet: `# lead-capture
Qualify incoming car detailing leads.
Ask: vehicle type, service interest, ZIP, timeline.
Score: hot/warm/cold. Log to CRM via webhook.
Auto-respond within 60s on all channels.`,
  },
  {
    id: "booking",
    skillName: "booking-assistant.md",
    icon: "📅",
    color: "#00D4FF",
    module: "Scheduling",
    headline: "Conversational Booking Agent",
    what: "Instead of forcing customers into a booking widget, OpenClaw handles the entire scheduling conversation via the messaging app the customer is already using — WhatsApp, iMessage, or SMS.",
    howOcWorks: [
      { feature: "Natural language scheduling", detail: "Customer texts 'can I get a detail Saturday morning?' — OpenClaw fetches available slots via a shell command / API call and responds with options in plain English" },
      { feature: "Browser automation", detail: "OpenClaw can control a headless browser to check calendar availability and submit bookings into any scheduling backend" },
      { feature: "Stripe deposit flow", detail: "Agent generates a Stripe payment link via shell/API and sends it inline in the conversation — no app switching required" },
      { feature: "Cross-channel memory", detail: "If a lead started on Instagram and follows up on WhatsApp, OpenClaw links the sessions and doesn't lose context" },
    ],
    skillSnippet: `# booking-assistant
When user wants to book: fetch available slots.
Present top 3 options in conversational format.
On confirmation: create booking, send Stripe link.
Persist booking ID in session memory.`,
  },
  {
    id: "comms",
    skillName: "job-comms.md",
    icon: "💬",
    color: "#FFD93D",
    module: "Communications",
    headline: "Automated Job Communication Agent",
    what: "OpenClaw's heartbeat/cron system makes it the perfect engine for time-triggered job communications — reminders, en-route alerts, invoice delivery, and review requests all fire automatically.",
    howOcWorks: [
      { feature: "Cron-triggered reminders", detail: "OpenClaw's heartbeat daemon checks the bookings DB every hour and fires 24hr / 2hr pre-appointment reminder messages on the customer's preferred channel" },
      { feature: "Webhook listener", detail: "Technician app posts a 'job started' webhook → OpenClaw receives it and immediately texts the customer 'Your tech is on the way'" },
      { feature: "File access for invoices", detail: "OpenClaw can read a generated PDF invoice from the filesystem and attach it directly to a WhatsApp or Telegram message" },
      { feature: "Review request skill", detail: "2 hours after job-complete webhook: agent sends a personalized review request with a direct Google review link" },
    ],
    skillSnippet: `# job-comms
On cron: scan jobs due in 24h → send reminder.
On webhook job_started: send en-route SMS.
On webhook job_complete: send invoice + review link.
Delay review request by 2 hours for authenticity.`,
  },
  {
    id: "crm-agent",
    skillName: "crm-memory.md",
    icon: "🗂",
    color: "#7C3AFF",
    module: "CRM",
    headline: "Customer Memory & Enrichment Agent",
    what: "OpenClaw's local-first Markdown memory system becomes the backbone of your customer knowledge base. Every interaction enriches the customer file automatically.",
    howOcWorks: [
      { feature: "Markdown memory files", detail: "OpenClaw natively stores context as Markdown. Each customer gets a memory file: vehicle history, preferences, service notes — updated after every interaction" },
      { feature: "Shell command CRM writes", detail: "After each job, the agent runs a script to write structured data back to your CRM database — no manual entry" },
      { feature: "Proactive insight heartbeat", detail: "Daily heartbeat skill scans all customer files, flags anyone who hasn't booked in 90 days, and queues a re-engagement message" },
      { feature: "Context injection", detail: "When a returning customer messages, OpenClaw loads their memory file into the prompt — so it greets them with 'Hi Sarah, last time we did a ceramic coat on your Model 3'" },
    ],
    skillSnippet: `# crm-memory
On new customer: create memory/customers/[id].md
Log: vehicle, service history, preferences, LTV.
On heartbeat: flag customers inactive 90+ days.
On contact: inject memory file into agent context.`,
  },
  {
    id: "ops",
    skillName: "dispatch-ops.md",
    icon: "🔧",
    color: "#00FF94",
    module: "Operations",
    headline: "Dispatch & Operations Coordinator Agent",
    what: "OpenClaw orchestrates the operational layer — it dispatches jobs to technicians via Slack or Telegram, collects status updates, and keeps the job board current without a dedicated dispatcher.",
    howOcWorks: [
      { feature: "Multi-agent routing", detail: "Each technician has their own OpenClaw node (or Slack/Telegram channel). The coordinator agent dispatches job details to the right tech automatically" },
      { feature: "Structured job briefings", detail: "Agent composes a job brief from CRM memory + booking data and sends it as a formatted message with customer notes, vehicle info, and navigation link" },
      { feature: "Status update collection", detail: "Tech replies 'done' or 'on-site' — OpenClaw parses natural language replies and updates job status in the backend database via API/shell" },
      { feature: "Inventory monitoring skill", detail: "Heartbeat checks inventory spreadsheet/DB daily; auto-notifies manager when a product falls below threshold" },
    ],
    skillSnippet: `# dispatch-ops
On new confirmed job: compose brief → send to tech channel.
Parse tech replies: on-site / done / issue.
On done: trigger job-comms skill (invoice flow).
Daily heartbeat: check inventory levels, alert if low.`,
  },
  {
    id: "revenue",
    skillName: "upsell-engine.md",
    icon: "💰",
    color: "#FF6B9D",
    module: "Revenue",
    headline: "AI Upsell & Revenue Intelligence Agent",
    what: "OpenClaw analyzes customer profiles and booking data to surface the right upsell at the right moment — during the booking conversation, not as an annoying popup.",
    howOcWorks: [
      { feature: "Booking-time upsell injection", detail: "During the booking conversation, the agent checks the vehicle's last service date and condition notes, then naturally suggests relevant upgrades mid-conversation" },
      { feature: "Web research skill", detail: "OpenClaw can browse the web — it can look up a customer's vehicle (year/make/model) and factor in mfr recommended care intervals for smart recommendations" },
      { feature: "Revenue heartbeat reporting", detail: "Morning heartbeat generates a plain-English revenue summary from the bookings DB and sends it to the owner's WhatsApp: 'Today: 6 jobs, est. $1,240'" },
      { feature: "Slow-day promo skill", detail: "If next-day capacity is under 60%, the agent automatically sends a limited-time discount offer to the warm leads waitlist" },
    ],
    skillSnippet: `# upsell-engine
At booking: load customer vehicle + history.
If no ceramic in 12mo → suggest paint protection.
If interior not done in 6mo → suggest detail upgrade.
Daily: if tomorrow <60% full → trigger promo campaign.`,
  },
];

const architecture = {
  core: [
    { layer: "OpenClaw Gateway", role: "Central control plane — receives all messages, routes to correct agent skill, manages sessions across every channel" },
    { layer: "Skills Library", role: "Custom SKILL.md files for each use case: lead capture, booking, comms, CRM, dispatch, upsell. Portable, version-controlled, shareable across franchises" },
    { layer: "Memory Layer", role: "Local Markdown files per customer + vehicle. Injected into agent context on every interaction. No external vector DB required at MVP" },
    { layer: "Heartbeat Daemon", role: "Runs 24/7. Powers all proactive automation: reminders, re-engagement campaigns, inventory checks, daily revenue reports" },
    { layer: "LLM Brain", role: "Claude (Anthropic) as primary orchestrator. OpenClaw is model-agnostic — can use Claude Opus 4.6 for complex tasks, Haiku for cheap heartbeat queries" },
  ],
  channels: ["WhatsApp", "Telegram", "SMS (Twilio)", "iMessage", "Slack (internal)", "Discord (internal)", "WebChat widget"],
  integrations: [
    { name: "Stripe", how: "Agent calls Stripe API via shell skill to generate payment links inline in conversation" },
    { name: "Google My Business", how: "Heartbeat skill polls GMB API for new messages and review requests; auto-responds" },
    { name: "Booking DB (Postgres)", how: "Shell commands / API calls read/write bookings; agent queries natural language, skill handles SQL" },
    { name: "Google Calendar", how: "OpenClaw's native calendar integration; syncs availability for booking agent" },
    { name: "QuickBooks", how: "Job-complete skill pushes invoice data to QB via API for accounting automation" },
  ],
};

const SecurityNote = () => (
  <div style={{ background: "#0D0D0D", border: "1px solid #FF4D1C33", borderLeft: "3px solid #FF4D1C", padding: 20, marginTop: 24 }}>
    <div style={{ fontSize: 10, letterSpacing: 3, color: "#FF4D1C", textTransform: "uppercase", marginBottom: 8 }}>⚠ Security Considerations</div>
    <p style={{ fontSize: 12, color: "#777", lineHeight: 1.8 }}>
      OpenClaw requires broad permissions by design. For a business deployment: run it on a dedicated VPS (not your personal machine), use a separate API key per skill, never expose the Gateway port publicly without auth, and review every community skill before installing. Treat it like a new employee — minimum permissions until trust is established. Use Tailscale for remote access rather than open ports.
    </p>
  </div>
);

export default function OpenClawArchitecture() {
  const [active, setActive] = useState("lead-capture");
  const [tab, setTab] = useState("skills");
  const activeSkill = agentSkills.find(s => s.id === active);

  return (
    <div style={{
      fontFamily: "'IBM Plex Mono', 'Courier New', monospace",
      background: "#080C10",
      color: "#C8D8E8",
      minHeight: "100vh",
    }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@300;400;500&family=Space+Grotesk:wght@700;800&display=swap');
        * { box-sizing: border-box; margin: 0; padding: 0; }

        .hero-word {
          font-family: 'Space Grotesk', sans-serif;
          font-size: clamp(48px, 9vw, 110px);
          line-height: 0.88;
          font-weight: 800;
        }

        .skill-tab {
          background: none;
          border: none;
          border-bottom: 2px solid transparent;
          color: #445;
          padding: 10px 16px;
          font-family: 'IBM Plex Mono', monospace;
          font-size: 11px;
          cursor: pointer;
          letter-spacing: 1px;
          text-transform: uppercase;
          white-space: nowrap;
          transition: all 0.15s;
        }
        .skill-tab.active { border-bottom-color: var(--c); color: var(--c); }
        .skill-tab:hover:not(.active) { color: #889; }

        .nav-tab {
          background: none; border: 1px solid #1A2A3A;
          color: #556; padding: 8px 20px;
          font-family: 'IBM Plex Mono', monospace; font-size: 11px;
          cursor: pointer; letter-spacing: 2px; text-transform: uppercase;
          transition: all 0.2s;
        }
        .nav-tab.active { background: #1A2A3A; color: #00D4FF; border-color: #00D4FF44; }
        .nav-tab:hover:not(.active) { border-color: #334; color: #889; }

        .feature-item {
          padding: 14px 0;
          border-bottom: 1px solid #0E1820;
        }
        .feature-item:last-child { border-bottom: none; }

        .code-block {
          background: #030608;
          border: 1px solid #1A2A3A;
          border-left: 3px solid var(--accent);
          padding: 16px;
          font-size: 11px;
          line-height: 1.7;
          color: #6B8FA8;
          white-space: pre;
          overflow-x: auto;
        }

        .arch-row {
          display: flex; gap: 16px; padding: 16px 0;
          border-bottom: 1px solid #0E1820;
          align-items: flex-start;
        }
        .arch-row:last-child { border-bottom: none; }

        .channel-pill {
          border: 1px solid #1A3050;
          padding: 4px 12px; font-size: 10px;
          letter-spacing: 1px; color: #4A8AAA;
          background: #080F18;
        }

        .int-row {
          display: flex; gap: 20px; padding: 12px 0;
          border-bottom: 1px solid #0E1820; align-items: flex-start;
        }
        .int-row:last-child { border-bottom: none; }

        ::-webkit-scrollbar { width: 3px; height: 3px; }
        ::-webkit-scrollbar-thumb { background: #1A3050; }
      `}</style>

      {/* HERO */}
      <div style={{ padding: "60px 40px 48px", borderBottom: "1px solid #0E1820" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto" }}>
          <div style={{ fontSize: 10, letterSpacing: 4, color: "#2A5A7A", marginBottom: 20, textTransform: "uppercase" }}>
            ◈ How OpenClaw Powers the Platform · Technical Architecture
          </div>
          <h1 className="hero-word" style={{ color: "#C8D8E8" }}>
            OPENCLAW<br />
            <span style={{ color: "#00D4FF" }}>AS THE</span><br />
            <span style={{ color: "#1A3A5A" }}>AGENT BRAIN</span>
          </h1>
          <p style={{ maxWidth: 620, marginTop: 28, fontSize: 13, color: "#5A7A8A", lineHeight: 1.8 }}>
            OpenClaw is not just "in the tech stack." It <em style={{ color: "#C8D8E8" }}>is</em> the platform's autonomous nervous system — a persistent, always-on agent daemon that runs custom Skills for every business function, talks to customers on the channels they already use, and acts without being prompted via its heartbeat scheduler.
          </p>

          {/* Three pillars */}
          <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 1, background: "#0E1820", marginTop: 40 }}>
            {[
              { icon: "🦞", label: "Always-On Daemon", desc: "Runs 24/7 on your server. No sleep. Every customer message answered under 60s." },
              { icon: "💬", label: "Native Messaging", desc: "WhatsApp, Telegram, SMS, iMessage built-in. No webhooks to wire up manually." },
              { icon: "📋", label: "Skills = Features", desc: "Each platform feature is a SKILL.md file. Portable, hackable, franchiseable." },
            ].map(p => (
              <div key={p.label} style={{ background: "#080C10", padding: "24px 20px" }}>
                <div style={{ fontSize: 28, marginBottom: 10 }}>{p.icon}</div>
                <div style={{ fontSize: 12, color: "#00D4FF", letterSpacing: 1, marginBottom: 6 }}>{p.label}</div>
                <div style={{ fontSize: 11, color: "#4A6A7A", lineHeight: 1.7 }}>{p.desc}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* NAV */}
      <div style={{ borderBottom: "1px solid #0E1820", padding: "0 40px", background: "#050810" }}>
        <div style={{ maxWidth: 1100, margin: "0 auto", display: "flex", gap: 0 }}>
          {[
            { id: "skills", label: "Agent Skills" },
            { id: "architecture", label: "Architecture" },
            { id: "deployment", label: "Deployment" },
          ].map(t => (
            <button key={t.id} className={`nav-tab ${tab === t.id ? "active" : ""}`} onClick={() => setTab(t.id)}>
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: 1100, margin: "0 auto", padding: "40px" }}>

        {/* SKILLS TAB */}
        {tab === "skills" && (
          <div>
            <div style={{ fontSize: 10, letterSpacing: 3, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 24 }}>
              6 Custom OpenClaw Skills → 6 Platform Modules
            </div>

            {/* Skill selector */}
            <div style={{ display: "flex", gap: 0, borderBottom: "1px solid #0E1820", marginBottom: 0, overflowX: "auto", paddingBottom: 0 }}>
              {agentSkills.map(s => (
                <button
                  key={s.id}
                  className={`skill-tab ${active === s.id ? "active" : ""}`}
                  style={{ "--c": s.color }}
                  onClick={() => setActive(s.id)}
                >
                  {s.icon} {s.module}
                </button>
              ))}
            </div>

            {activeSkill && (
              <div style={{ background: "#050810", border: `1px solid ${activeSkill.color}33`, borderTop: `2px solid ${activeSkill.color}`, padding: 32 }}>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 40 }}>
                  {/* Left: What & How */}
                  <div>
                    <div style={{ display: "flex", gap: 10, alignItems: "center", marginBottom: 16 }}>
                      <span style={{ fontSize: 24 }}>{activeSkill.icon}</span>
                      <div>
                        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 22, fontWeight: 800, color: activeSkill.color }}>{activeSkill.headline}</div>
                        <div style={{ fontSize: 10, color: "#2A5A7A", letterSpacing: 2, textTransform: "uppercase" }}>{activeSkill.skillName}</div>
                      </div>
                    </div>
                    <p style={{ fontSize: 12, color: "#5A7A8A", lineHeight: 1.8, marginBottom: 24 }}>{activeSkill.what}</p>

                    <div style={{ fontSize: 10, letterSpacing: 3, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 12 }}>
                      How OpenClaw delivers this
                    </div>
                    {activeSkill.howOcWorks.map(h => (
                      <div key={h.feature} className="feature-item">
                        <div style={{ fontSize: 12, color: activeSkill.color, marginBottom: 3 }}>{h.feature}</div>
                        <div style={{ fontSize: 11, color: "#4A6A7A", lineHeight: 1.6 }}>{h.detail}</div>
                      </div>
                    ))}
                  </div>

                  {/* Right: Skill preview */}
                  <div>
                    <div style={{ fontSize: 10, letterSpacing: 3, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 12 }}>
                      Skill Definition (SKILL.md)
                    </div>
                    <div className="code-block" style={{ "--accent": activeSkill.color }}>
                      {activeSkill.skillSnippet}
                    </div>

                    <div style={{ marginTop: 24, padding: 20, background: "#030608", border: "1px solid #0E1820" }}>
                      <div style={{ fontSize: 10, letterSpacing: 2, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 10 }}>OpenClaw Features Used</div>
                      {[
                        activeSkill.id === "lead-capture" && ["Gateway channel routing", "Heartbeat/cron scheduling", "Memory (Markdown files)", "Webhook outbound"],
                        activeSkill.id === "booking" && ["Natural language processing", "Shell command skills", "Browser automation", "Cross-channel session memory"],
                        activeSkill.id === "comms" && ["Cron-triggered heartbeat", "Webhook listener (inbound)", "File read/attach (PDF)", "Multi-channel send"],
                        activeSkill.id === "crm-agent" && ["Markdown memory system", "Shell/API write-back", "Proactive heartbeat", "Context injection at runtime"],
                        activeSkill.id === "ops" && ["Multi-node routing (per tech)", "Natural language reply parsing", "API/shell job status update", "Inventory monitoring heartbeat"],
                        activeSkill.id === "revenue" && ["Booking context injection", "Web browsing skill", "Daily revenue heartbeat", "Proactive promo trigger"],
                      ].flat().filter(Boolean).map(f => (
                        <div key={f} style={{ display: "flex", gap: 8, marginBottom: 6 }}>
                          <span style={{ color: activeSkill.color, fontSize: 10 }}>▸</span>
                          <span style={{ fontSize: 11, color: "#4A6A7A" }}>{f}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ARCHITECTURE TAB */}
        {tab === "architecture" && (
          <div>
            <div style={{ fontSize: 10, letterSpacing: 3, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 24 }}>
              OpenClaw System Architecture
            </div>

            {/* Diagram */}
            <div style={{ background: "#050810", border: "1px solid #0E1820", padding: 28, marginBottom: 24 }}>
              <div style={{ fontSize: 10, letterSpacing: 2, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 20 }}>Data Flow</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center", fontSize: 11 }}>
                {[
                  { label: "Customer Channels", color: "#FF4D1C" },
                  { label: "→" },
                  { label: "OpenClaw Gateway", color: "#00D4FF" },
                  { label: "→" },
                  { label: "Skill Router", color: "#7C3AFF" },
                  { label: "→" },
                  { label: "Claude LLM", color: "#FFD93D" },
                  { label: "↕" },
                  { label: "Memory Files", color: "#00FF94" },
                  { label: "+" },
                  { label: "Tool Calls", color: "#FF6B9D" },
                  { label: "→" },
                  { label: "External APIs", color: "#00D4FF" },
                  { label: "→" },
                  { label: "Response to Customer", color: "#FF4D1C" },
                ].map((node, i) => (
                  node.label === "→" || node.label === "↕" || node.label === "+" ? (
                    <span key={i} style={{ color: "#1A3A5A", fontSize: 16 }}>{node.label}</span>
                  ) : (
                    <span key={i} style={{ border: `1px solid ${node.color}44`, color: node.color, padding: "4px 12px", background: `${node.color}08`, fontSize: 10, letterSpacing: 1 }}>
                      {node.label}
                    </span>
                  )
                ))}
              </div>
            </div>

            {/* Core layers */}
            <div style={{ marginBottom: 28 }}>
              <div style={{ fontSize: 10, letterSpacing: 3, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 16 }}>Core Components</div>
              <div style={{ background: "#050810", border: "1px solid #0E1820" }}>
                {architecture.core.map(c => (
                  <div key={c.layer} className="arch-row" style={{ padding: "16px 20px" }}>
                    <div style={{ minWidth: 200, fontSize: 12, color: "#00D4FF", letterSpacing: 0.5 }}>{c.layer}</div>
                    <div style={{ fontSize: 11, color: "#4A6A7A", lineHeight: 1.7 }}>{c.role}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Channels */}
            <div style={{ marginBottom: 28 }}>
              <div style={{ fontSize: 10, letterSpacing: 3, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 12 }}>Supported Customer Channels (Native to OpenClaw)</div>
              <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
                {architecture.channels.map(c => <span key={c} className="channel-pill">{c}</span>)}
              </div>
            </div>

            {/* Integrations */}
            <div>
              <div style={{ fontSize: 10, letterSpacing: 3, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 16 }}>External Integrations via OpenClaw Skills</div>
              <div style={{ background: "#050810", border: "1px solid #0E1820" }}>
                {architecture.integrations.map(i => (
                  <div key={i.name} className="int-row" style={{ padding: "14px 20px" }}>
                    <div style={{ minWidth: 160, fontSize: 12, color: "#7C3AFF", letterSpacing: 0.5 }}>{i.name}</div>
                    <div style={{ fontSize: 11, color: "#4A6A7A", lineHeight: 1.7 }}>{i.how}</div>
                  </div>
                ))}
              </div>
            </div>

            <SecurityNote />
          </div>
        )}

        {/* DEPLOYMENT TAB */}
        {tab === "deployment" && (
          <div>
            <div style={{ fontSize: 10, letterSpacing: 3, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 24 }}>
              Deployment Strategy
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 1, background: "#0E1820", marginBottom: 28 }}>
              {[
                {
                  title: "Single Shop Setup",
                  color: "#00D4FF",
                  steps: [
                    "1 OpenClaw instance on a $12/mo DigitalOcean Droplet",
                    "Connect WhatsApp Business + Telegram",
                    "Install 4 core skills: lead-capture, booking-assistant, job-comms, crm-memory",
                    "Connect Claude API key (Anthropic)",
                    "Wire Stripe + booking DB webhooks",
                    "Owner gets daily reports on WhatsApp",
                  ],
                },
                {
                  title: "Multi-Tech / Mobile Fleet",
                  color: "#00FF94",
                  steps: [
                    "1 coordinator OpenClaw + 1 Slack/Telegram node per technician",
                    "dispatch-ops skill routes jobs to correct tech node",
                    "Each tech replies via Slack; agent parses and updates job board",
                    "Route optimization skill queries Google Maps API",
                    "Coordinator agent never sleeps — always knows job status",
                    "Owner has full visibility on one dashboard",
                  ],
                },
                {
                  title: "Multi-Location",
                  color: "#FFD93D",
                  steps: [
                    "1 OpenClaw instance per location (DigitalOcean App Platform)",
                    "Shared Skills library via Git — update all locations at once",
                    "Location-specific memory files and customer DBs",
                    "Central reporting skill aggregates all locations to owner WhatsApp",
                    "Each location has its own WhatsApp Business number",
                    "Elastic scaling via DigitalOcean App Platform",
                  ],
                },
                {
                  title: "Franchise / White-Label",
                  color: "#7C3AFF",
                  steps: [
                    "Fork Skills library per franchisee; brand customize in SKILL.md",
                    "Each franchisee self-hosts on their own Droplet / App Platform",
                    "Franchisor maintains master Skills repo — push updates to all",
                    "Aggregate reporting skill can report up to franchisor",
                    "OpenClaw's open-source license = no per-seat fees",
                    "New franchisee onboarded in < 1 day with install wizard",
                  ],
                },
              ].map(d => (
                <div key={d.title} style={{ background: "#080C10", padding: 24, borderTop: `2px solid ${d.color}` }}>
                  <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontWeight: 800, fontSize: 20, color: d.color, marginBottom: 16 }}>{d.title}</div>
                  {d.steps.map(s => (
                    <div key={s} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                      <span style={{ color: d.color, fontSize: 10, marginTop: 2, flexShrink: 0 }}>▸</span>
                      <span style={{ fontSize: 11, color: "#4A6A7A", lineHeight: 1.6 }}>{s}</span>
                    </div>
                  ))}
                </div>
              ))}
            </div>

            {/* Model strategy */}
            <div style={{ background: "#050810", border: "1px solid #0E1820", padding: 24 }}>
              <div style={{ fontSize: 10, letterSpacing: 3, color: "#2A5A7A", textTransform: "uppercase", marginBottom: 16 }}>Model Strategy (OpenClaw is model-agnostic)</div>
              <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 1, background: "#0E1820" }}>
                {[
                  { model: "Claude Opus 4.6", use: "Complex booking conversations, upsell reasoning, customer conflict resolution", cost: "High" },
                  { model: "Claude Sonnet 4.6", use: "Standard lead qualification, CRM updates, job dispatch messages", cost: "Medium" },
                  { model: "Claude Haiku 4.5", use: "Heartbeat checks, reminders, simple status pings, inventory alerts", cost: "Low" },
                ].map(m => (
                  <div key={m.model} style={{ background: "#080C10", padding: 16 }}>
                    <div style={{ fontSize: 12, color: "#00D4FF", marginBottom: 6 }}>{m.model}</div>
                    <div style={{ fontSize: 10, color: "#4A6A7A", lineHeight: 1.6, marginBottom: 8 }}>{m.use}</div>
                    <div style={{ fontSize: 9, letterSpacing: 2, color: m.cost === "High" ? "#FF4D1C" : m.cost === "Medium" ? "#FFD93D" : "#00FF94", textTransform: "uppercase" }}>
                      API COST: {m.cost}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <SecurityNote />
          </div>
        )}
      </div>

      {/* Footer */}
      <div style={{ borderTop: "1px solid #0E1820", padding: "20px 40px", display: "flex", justifyContent: "space-between", marginTop: 40 }}>
        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 800, color: "#00D4FF" }}>OPENCLAW 🦞</div>
        <div style={{ fontSize: 10, color: "#1A3A5A", letterSpacing: 2, textTransform: "uppercase" }}>Agent Architecture · Car Detailing Platform · 2026</div>
      </div>
    </div>
  );
}
