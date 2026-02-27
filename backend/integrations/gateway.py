"""
OpenClaw Message Gateway

The intelligent routing layer that replaces Zapier. Unlike dumb webhook
pipes, the gateway:
  1. Receives webhooks from all platforms (SMS, Instagram, Google, etc.)
  2. Normalizes messages into a common format
  3. Looks up or auto-creates the customer from phone/handle
  4. Feeds the message to the OpenClaw agent WITH full customer memory
  5. Routes the agent's response back through the originating channel
  6. Logs everything to the message audit trail

The agent decides what to do — the gateway just routes.
"""

import os
import logging
import datetime

from sqlalchemy.orm import Session

from integrations.base import BaseAdapter, NormalizedMessage, OutboundMessage
from integrations.message_log import MessageLog
from models import Customer
from database import SessionLocal

logger = logging.getLogger("openclaw.gateway")

OUTBOUND_MODE = os.getenv("OUTBOUND_MODE", "template")


class MessageGateway:
    """
    Singleton gateway that manages all channel adapters and routes
    messages between external platforms and the OpenClaw agent.
    """

    def __init__(self):
        self._adapters: dict[str, BaseAdapter] = {}

    def register_adapter(self, adapter: BaseAdapter):
        """Register a channel adapter (called at startup)."""
        self._adapters[adapter.channel_name] = adapter
        logger.info(f"Gateway: registered adapter '{adapter.channel_name}'")

    def get_adapter(self, channel: str) -> BaseAdapter | None:
        return self._adapters.get(channel)

    @property
    def active_channels(self) -> list[str]:
        return [name for name, a in self._adapters.items() if a.is_configured()]

    def health(self) -> dict:
        """Health check across all registered adapters."""
        return {
            name: adapter.health_check()
            for name, adapter in self._adapters.items()
        }

    # ─── Inbound: External Platform → Agent ───

    def handle_inbound(self, channel: str, raw_payload: dict) -> dict:
        """
        Process an inbound webhook from any channel.
        Normalizes, identifies customer, routes to agent, sends reply.
        Returns {"response": str, "customer_id": int | None}.
        """
        adapter = self._adapters.get(channel)
        if not adapter:
            logger.warning(f"Gateway: no adapter for channel '{channel}'")
            return {"error": f"Unknown channel: {channel}"}

        normalized = adapter.parse_inbound(raw_payload)

        db = SessionLocal()
        try:
            customer = self._identify_customer(db, normalized)
            customer_id = customer.id if customer else None

            self._log_message(db, customer_id, normalized.channel, "inbound",
                              normalized.sender_id, normalized.text,
                              normalized.media_urls, normalized.metadata)

            agent_response = self._route_to_agent(normalized, customer)

            if agent_response and customer:
                self.send_message(
                    channel=normalized.channel,
                    recipient=normalized.sender_id,
                    message=agent_response,
                    customer_id=customer_id,
                    db=db,
                )

            return {
                "response": agent_response or "",
                "customer_id": customer_id,
                "channel": channel,
            }

        except Exception as e:
            logger.error(f"Gateway inbound error ({channel}): {e}")
            return {"error": str(e)}
        finally:
            db.close()

    # ─── Outbound: Agent/Heartbeat → External Platform ───

    def send_message(
        self,
        channel: str,
        recipient: str,
        message: str,
        customer_id: int | None = None,
        db: Session | None = None,
        **kwargs,
    ) -> dict:
        """
        Send a message through a specific channel.
        Logs to the audit trail and returns the adapter's result.
        """
        adapter = self._adapters.get(channel)
        if not adapter:
            return {"success": False, "error": f"No adapter for channel '{channel}'"}

        if not adapter.is_configured():
            logger.info(f"Gateway: {channel} not configured, message logged but not sent")
            close_db = False
            if db is None:
                db = SessionLocal()
                close_db = True
            try:
                self._log_message(db, customer_id, channel, "outbound_queued",
                                  recipient, message, metadata={"reason": "adapter_not_configured"})
                return {"success": False, "error": f"{channel} not configured", "queued": True}
            finally:
                if close_db:
                    db.close()

        result = adapter.send(recipient, message, **kwargs)

        close_db = False
        if db is None:
            db = SessionLocal()
            close_db = True
        try:
            status = "delivered" if result.get("success") else "failed"
            self._log_message(db, customer_id, channel, "outbound",
                              recipient, message, metadata=result, status=status)
        finally:
            if close_db:
                db.close()

        return result

    def send_sms(self, phone: str, message: str, customer_id: int | None = None) -> dict:
        """Convenience method for sending SMS (most common outbound)."""
        return self.send_message("sms", phone, message, customer_id=customer_id)

    # ─── Template-based outbound (zero AI cost) ───

    def send_template(
        self,
        channel: str,
        recipient: str,
        template: str,
        variables: dict,
        customer_id: int | None = None,
    ) -> dict:
        """
        Send a pre-formatted template message (no AI call).
        Used by heartbeat for routine messages like reminders and confirmations.
        """
        message = template.format(**variables)
        return self.send_message(channel, recipient, message, customer_id=customer_id)

    # ─── Internal helpers ───

    def _identify_customer(self, db: Session, msg: NormalizedMessage) -> Customer | None:
        """
        Match an inbound message to a customer by phone number or sender ID.
        Auto-creates a new customer if no match is found (for lead capture).
        """
        if not msg.sender_id:
            return None

        customer = db.query(Customer).filter(
            (Customer.phone == msg.sender_id)
            | (Customer.phone == msg.sender_id.lstrip("+1"))
            | (Customer.email == msg.sender_id)
        ).first()

        if not customer and msg.channel == "sms":
            customer = Customer(
                first_name="New",
                last_name="Lead",
                phone=msg.sender_id,
                lead_source=f"inbound_{msg.channel}",
                notes=f"Auto-created from inbound {msg.channel} on {datetime.date.today()}",
            )
            db.add(customer)
            db.commit()
            db.refresh(customer)
            logger.info(f"Gateway: auto-created customer #{customer.id} from {msg.channel} ({msg.sender_id})")

        return customer

    def _route_to_agent(self, msg: NormalizedMessage, customer: Customer | None) -> str | None:
        """
        Feed a normalized inbound message to the OpenClaw agent.
        Returns the agent's text response, or None on failure.
        """
        try:
            from agent.core import OpenClawAgent

            agent = OpenClawAgent()

            context_prefix = f"[Inbound {msg.channel.upper()} from "
            if customer:
                context_prefix += f"{customer.first_name} {customer.last_name} ({msg.sender_id})"
            else:
                context_prefix += msg.sender_id
            context_prefix += "]\n\n"

            result = agent.chat(context_prefix + msg.text)
            return result.get("response", "")

        except Exception as e:
            logger.error(f"Gateway: agent routing failed: {e}")
            return None

    def _log_message(
        self,
        db: Session,
        customer_id: int | None,
        channel: str,
        direction: str,
        sender_id: str,
        content: str,
        media_urls: list | None = None,
        metadata: dict | None = None,
        status: str = "delivered",
    ):
        """Record a message in the audit trail."""
        log_entry = MessageLog(
            customer_id=customer_id,
            channel=channel,
            direction=direction,
            sender_id=sender_id,
            content=content,
            media_urls=media_urls or [],
            metadata_=metadata or {},
            status=status,
        )
        db.add(log_entry)
        db.commit()


# Singleton instance — initialized at app startup
message_gateway = MessageGateway()
