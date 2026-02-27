"""
Stripe Payments Adapter

Handles payment link creation for deposits/invoices and webhook processing
for payment confirmations. The agent creates payment links via tools, and
the gateway sends them to customers via SMS or email.

Webhook flow: Stripe fires event → gateway endpoint → this adapter parses
→ updates booking deposit / invoice status in the DB.
"""

import os
import logging
import datetime

from integrations.base import BaseAdapter, NormalizedMessage

logger = logging.getLogger("openclaw.stripe")


class StripeAdapter(BaseAdapter):
    """
    Stripe integration for payment links and webhooks.
    Requires STRIPE_SECRET_KEY in .env. STRIPE_WEBHOOK_SECRET for webhook verification.
    """

    def __init__(self):
        self.secret_key = os.getenv("STRIPE_SECRET_KEY", "")
        self.webhook_secret = os.getenv("STRIPE_WEBHOOK_SECRET", "")
        self._stripe = None

    @property
    def channel_name(self) -> str:
        return "stripe"

    def is_configured(self) -> bool:
        return bool(self.secret_key)

    def _get_stripe(self):
        """Lazy-init stripe module to avoid import errors when not installed."""
        if self._stripe is None:
            import stripe
            stripe.api_key = self.secret_key
            self._stripe = stripe
        return self._stripe

    def send(self, recipient: str, message: str, **kwargs) -> dict:
        """
        Not used directly — Stripe doesn't "send messages."
        Payment links are created via create_payment_link and sent through SMS/email.
        """
        return {"success": False, "error": "Use create_payment_link instead", "message_id": None}

    def parse_inbound(self, raw_payload: dict) -> NormalizedMessage:
        """Parse a Stripe webhook event into a normalized message."""
        event_type = raw_payload.get("type", "unknown")
        return NormalizedMessage(
            channel="stripe",
            sender_id="stripe",
            text=f"Stripe event: {event_type}",
            metadata=raw_payload,
        )

    def create_payment_link(
        self,
        amount_cents: int,
        description: str,
        metadata: dict | None = None,
    ) -> dict:
        """
        Create a Stripe payment link.
        Returns {"success": bool, "payment_url": str, "payment_link_id": str}.
        """
        if not self.is_configured():
            return {"success": False, "error": "Stripe not configured"}

        try:
            stripe = self._get_stripe()

            product = stripe.Product.create(
                name=description,
                metadata=metadata or {},
            )

            price = stripe.Price.create(
                product=product.id,
                unit_amount=amount_cents,
                currency="usd",
            )

            payment_link = stripe.PaymentLink.create(
                line_items=[{"price": price.id, "quantity": 1}],
                metadata=metadata or {},
                after_completion={
                    "type": "redirect",
                    "redirect": {"url": os.getenv("STRIPE_SUCCESS_URL", "https://example.com/thank-you")},
                },
            )

            logger.info(f"Payment link created: {payment_link.url} for ${amount_cents/100:.2f}")

            return {
                "success": True,
                "payment_url": payment_link.url,
                "payment_link_id": payment_link.id,
                "amount": f"${amount_cents / 100:.2f}",
                "description": description,
            }

        except Exception as e:
            logger.error(f"Stripe payment link creation failed: {e}")
            return {"success": False, "error": str(e)}

    def check_payment_status(self, payment_link_id: str) -> dict:
        """
        Check if a payment link has been paid.
        Looks at completed checkout sessions for this link.
        """
        if not self.is_configured():
            return {"error": "Stripe not configured"}

        try:
            stripe = self._get_stripe()

            sessions = stripe.checkout.Session.list(
                payment_link=payment_link_id,
                limit=5,
            )

            paid_sessions = [s for s in sessions.data if s.payment_status == "paid"]

            return {
                "payment_link_id": payment_link_id,
                "paid": len(paid_sessions) > 0,
                "total_sessions": len(sessions.data),
                "paid_sessions": len(paid_sessions),
                "amount_paid": sum(s.amount_total or 0 for s in paid_sessions) / 100 if paid_sessions else 0,
            }

        except Exception as e:
            logger.error(f"Stripe payment status check failed: {e}")
            return {"error": str(e)}

    def handle_webhook(self, body: bytes, signature: str) -> dict:
        """
        Process a Stripe webhook event.
        Verifies signature, then handles relevant events (payment_intent.succeeded, etc.)
        """
        if not self.is_configured():
            return {"error": "Stripe not configured"}

        try:
            stripe = self._get_stripe()

            if self.webhook_secret:
                event = stripe.Webhook.construct_event(body, signature, self.webhook_secret)
            else:
                import json
                event = json.loads(body)
                logger.warning("Stripe webhook: no secret configured, skipping signature verification")

            event_type = event.get("type", "") if isinstance(event, dict) else event.type
            logger.info(f"Stripe webhook event: {event_type}")

            if event_type == "checkout.session.completed":
                self._handle_checkout_completed(event)
            elif event_type == "payment_intent.succeeded":
                self._handle_payment_succeeded(event)

            return {"received": True, "type": event_type}

        except Exception as e:
            logger.error(f"Stripe webhook error: {e}")
            return {"error": str(e)}

    def _handle_checkout_completed(self, event):
        """Update booking deposit or invoice status when a checkout session completes."""
        from database import SessionLocal
        from models import Booking, Invoice

        data = event.get("data", {}).get("object", {}) if isinstance(event, dict) else event.data.object
        metadata = data.get("metadata", {}) if isinstance(data, dict) else getattr(data, "metadata", {})

        booking_id = metadata.get("booking_id")
        invoice_id = metadata.get("invoice_id")

        if not booking_id and not invoice_id:
            return

        db = SessionLocal()
        try:
            if invoice_id:
                inv = db.query(Invoice).filter(Invoice.id == int(invoice_id)).first()
                if inv and inv.status != "paid":
                    inv.status = "paid"
                    inv.paid_at = datetime.datetime.utcnow()
                    db.commit()
                    logger.info(f"Invoice #{inv.id} marked paid via Stripe")

            if booking_id:
                booking = db.query(Booking).filter(Booking.id == int(booking_id)).first()
                if booking:
                    amount = data.get("amount_total", 0) if isinstance(data, dict) else getattr(data, "amount_total", 0)
                    booking.deposit_amount = (amount or 0) / 100
                    db.commit()
                    logger.info(f"Booking #{booking.id} deposit updated via Stripe: ${booking.deposit_amount}")
        finally:
            db.close()

    def _handle_payment_succeeded(self, event):
        """Log payment success for audit trail."""
        data = event.get("data", {}).get("object", {}) if isinstance(event, dict) else event.data.object
        amount = data.get("amount", 0) if isinstance(data, dict) else getattr(data, "amount", 0)
        logger.info(f"Payment succeeded: ${amount / 100:.2f}")
