"""
OpenClaw Integration Layer

Replaces traditional Zapier-style automations with intelligent, AI-driven
integration routing. The agent reads from all channels, reasons about
business context using skills + memory, and acts across platforms.

Architecture:
  base.py          - BaseAdapter interface all integrations implement
  gateway.py       - Unified message router (inbound normalization + outbound dispatch)
  message_log.py   - SQLAlchemy model for the cross-channel message audit trail
  twilio_sms.py    - Twilio SMS adapter
  stripe_pay.py    - Stripe payments adapter
  google_business.py - Google Business Profile (reviews + messages)
  google_calendar.py - Google Calendar sync
"""
