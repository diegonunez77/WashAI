# WashAI — OpenClaw-Powered Mobile Detailing Operations

An AI-first operations platform for mobile car detailing businesses. Built on the OpenClaw agent architecture, WashAI uses Claude AI as its brain to automate scheduling, customer management, invoicing, and proactive business operations through natural conversation.

**The AI agent is the primary interface.** You talk to WashAI to run your business — it books appointments, manages customers, generates invoices, and proactively handles reminders and re-engagement. The dashboard exists for monitoring, not for data entry.

## Architecture

```
┌──────────────────────────────────────────────────┐
│                  YOU (Owner)                      │
│          "Book Sarah for Saturday 10am"           │
└────────────────────┬─────────────────────────────┘
                     │
┌────────────────────▼─────────────────────────────┐
│            OpenClaw Agent Core                    │
│  ┌─────────┐ ┌──────────┐ ┌────────────────┐    │
│  │ Skills  │ │  Memory  │ │   Claude AI    │    │
│  │ (.md)   │ │  (.md)   │ │  (Tool Use)    │    │
│  └─────────┘ └──────────┘ └────────────────┘    │
│  ┌──────────────────────────────────────────┐    │
│  │         Heartbeat Daemon (24/7)          │    │
│  │  Reminders · Briefings · Re-engagement   │    │
│  └──────────────────────────────────────────┘    │
└────────────────────┬─────────────────────────────┘
                     │
┌────────────────────▼─────────────────────────────┐
│              Data Layer (FastAPI)                  │
│  Customers · Vehicles · Services · Bookings       │
│  Invoices · SQLite (swap to Postgres anytime)     │
└──────────────────────────────────────────────────┘
```

## Key Concepts

| Concept | What It Does |
|---------|-------------|
| **Skills** | Markdown files (`skills/*.md`) that define agent behavior for each business function. Portable, version-controlled, franchiseable. |
| **Memory** | Per-customer Markdown files (`memory/customers/*.md`) auto-updated after every interaction. Injected into AI context so the agent remembers everything. |
| **Heartbeat** | A background scheduler that runs 24/7 — morning briefings, booking reminders, invoice checks, re-engagement scans. |
| **Tool Use** | Claude calls functions (search customers, create bookings, generate invoices) through structured tool definitions. |

## Quick Start

### Prerequisites

- Python 3.10+ with pip
- Node.js 18+ with npm
- Anthropic API key ([get one here](https://console.anthropic.com/))

On Arch Linux:
```bash
sudo pacman -S python-pip npm
```

### Setup

```bash
# Clone and run the setup script
cd WashAI
./setup.sh

# Add your Anthropic API key
nano backend/.env

# Terminal 1: Backend
cd backend && source venv/bin/activate
uvicorn main:app --reload --port 8000

# Terminal 2: Frontend
cd frontend && npm run dev
```

Open **http://localhost:5173** — the Agent Chat is the first thing you see.

### First Steps

1. The database auto-seeds with sample customers, vehicles, and services
2. Open the Agent Chat and try:
   - *"What does my schedule look like today?"*
   - *"Show me Sarah Chen's profile"*
   - *"Book a full detail for Marcus Rivera's F-150 on Saturday at 10am"*
   - *"What services do we offer?"*
   - *"Generate an invoice for booking #4"*

## Skills (6 Core Modules)

| Skill File | Module | What It Automates |
|-----------|--------|-------------------|
| `lead-capture.md` | Lead Generation | Qualify incoming leads, score hot/warm/cold, auto-create profiles |
| `booking-assistant.md` | Scheduling | Conversational booking, availability checks, deposits, upsell at booking |
| `job-comms.md` | Communications | Reminders, en-route alerts, invoice delivery, review requests |
| `crm-memory.md` | CRM | Customer memory files, preference tracking, lifetime value |
| `dispatch-ops.md` | Operations | Morning briefings, job dispatch, status tracking, end-of-day summaries |
| `upsell-engine.md` | Revenue | AI upsell suggestions, slow-day promos, revenue intelligence |

## Project Structure

```
WashAI/
├── backend/
│   ├── main.py              # FastAPI app — agent + data layer endpoints
│   ├── database.py           # SQLite/SQLAlchemy config
│   ├── models.py             # ORM models (Customer, Vehicle, Booking, etc.)
│   ├── schemas.py            # Pydantic request/response schemas
│   ├── agent/
│   │   ├── core.py           # OpenClaw agent — Claude integration + tool execution
│   │   ├── tools.py          # Tool definitions (what Claude can do)
│   │   ├── skills.py         # Skill loader (reads .md files into system prompt)
│   │   ├── memory.py         # Customer memory file manager
│   │   └── heartbeat.py      # Proactive automation scheduler
│   ├── skills/               # SKILL.md files — the agent's playbook
│   └── memory/customers/     # Auto-generated customer memory files
├── frontend/
│   ├── src/
│   │   ├── App.jsx           # Main layout + navigation
│   │   ├── api.js            # API client
│   │   └── components/
│   │       ├── AgentChat.jsx  # PRIMARY INTERFACE — talk to the agent
│   │       ├── Dashboard.jsx  # Business KPIs + today's schedule
│   │       ├── Bookings.jsx   # Job board + status management
│   │       ├── Customers.jsx  # CRM browser with detail panel
│   │       ├── Services.jsx   # Service catalog management
│   │       ├── Invoices.jsx   # Invoice tracking + payment status
│   │       └── HeartbeatLog.jsx # Daemon activity monitor
│   └── ...
├── setup.sh                   # One-command bootstrap
└── README.md
```

## Configuration

Edit `backend/.env`:

```env
ANTHROPIC_API_KEY=sk-ant-...    # Required — your Claude API key
CLAUDE_MODEL=claude-sonnet-4-20250514  # Model for agent reasoning
HEARTBEAT_ENABLED=true           # Enable proactive automation
HEARTBEAT_INTERVAL_MINUTES=30    # Reminder check frequency
TAX_RATE=0.08                    # Invoice tax rate (8%)
BUSINESS_NAME=WashAI Mobile Detailing
```

## Roadmap (Post-MVP)

- **Twilio SMS integration** — heartbeat events trigger real customer messages
- **WhatsApp Business** — customers book via WhatsApp chat with the agent
- **Stripe payments** — deposit collection and invoice payment links
- **Photo capture** — before/after photos uploaded per job
- **Route optimization** — cluster jobs by ZIP to cut drive time
- **Multi-technician dispatch** — per-tech channels with job briefings

## License

Open source. Built for operators, by operators.
