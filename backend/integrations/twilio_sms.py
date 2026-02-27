"""
Twilio SMS Adapter

Handles inbound SMS (webhooks from Twilio) and outbound SMS (sending
messages to customers). This single integration unlocks 7+ blocked
heartbeat features: reminders, en-route alerts, review requests,
re-engagement, booking confirmations, invoice delivery, slow-day promos.
"""

import os
import logging

from integrations.base import BaseAdapter, NormalizedMessage

logger = logging.getLogger("openclaw.twilio")


class TwilioAdapter(BaseAdapter):
    """
    Twilio SMS integration.
    Requires TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN, and TWILIO_PHONE_NUMBER in .env.
    """

    def __init__(self):
        self.account_sid = os.getenv("TWILIO_ACCOUNT_SID", "")
        self.auth_token = os.getenv("TWILIO_AUTH_TOKEN", "")
        self.phone_number = os.getenv("TWILIO_PHONE_NUMBER", "")
        self._client = None

    @property
    def channel_name(self) -> str:
        return "sms"

    def is_configured(self) -> bool:
        return bool(self.account_sid and self.auth_token and self.phone_number)

    def _get_client(self):
        """Lazy-init Twilio client to avoid import errors when not installed."""
        if self._client is None:
            from twilio.rest import Client
            self._client = Client(self.account_sid, self.auth_token)
        return self._client

    def send(self, recipient: str, message: str, **kwargs) -> dict:
        """
        Send an SMS via Twilio.
        Truncates to 1600 chars (Twilio's max for a single message).
        """
        if not self.is_configured():
            return {"success": False, "error": "Twilio not configured", "message_id": None}

        try:
            client = self._get_client()
            truncated = message[:1600]

            twilio_msg = client.messages.create(
                body=truncated,
                from_=self.phone_number,
                to=recipient,
                **{k: v for k, v in kwargs.items() if k in ("media_url", "status_callback")},
            )

            logger.info(f"SMS sent to {recipient}: SID={twilio_msg.sid}")
            return {
                "success": True,
                "message_id": twilio_msg.sid,
                "status": twilio_msg.status,
                "to": recipient,
            }

        except Exception as e:
            logger.error(f"SMS send failed to {recipient}: {e}")
            return {"success": False, "error": str(e), "message_id": None}

    def parse_inbound(self, raw_payload: dict) -> NormalizedMessage:
        """
        Parse Twilio's inbound SMS webhook (form-encoded data).
        Twilio fields: From, To, Body, MessageSid, NumMedia, MediaUrl0, etc.
        """
        sender_phone = raw_payload.get("From", "")
        text = raw_payload.get("Body", "")
        message_sid = raw_payload.get("MessageSid", "")

        media_urls = []
        num_media = int(raw_payload.get("NumMedia", 0))
        for i in range(num_media):
            url = raw_payload.get(f"MediaUrl{i}")
            if url:
                media_urls.append(url)

        return NormalizedMessage(
            channel="sms",
            sender_id=sender_phone,
            sender_name=None,
            text=text,
            media_urls=media_urls,
            metadata={
                "message_sid": message_sid,
                "to": raw_payload.get("To", ""),
                "from_city": raw_payload.get("FromCity", ""),
                "from_state": raw_payload.get("FromState", ""),
            },
        )

    def health_check(self) -> dict:
        base = super().health_check()
        if self.is_configured():
            base["phone_number"] = self.phone_number
        return base


# ─── Message Templates (zero AI cost) ───

TEMPLATES = {
    "booking_confirmation": (
        "Hi {customer_name}! Your {service_name} appointment is confirmed for "
        "{date} at {time}. Address: {address}. "
        "Reply HELP for questions. — {business_name}"
    ),
    "reminder_24h": (
        "Reminder: Your {service_name} appointment is tomorrow ({date}) at {time}. "
        "Please make sure the vehicle is accessible. "
        "Reply C to confirm or R to reschedule. — {business_name}"
    ),
    "en_route": (
        "Good news! Your detailer is on the way and should arrive in ~{eta_minutes} min. "
        "— {business_name}"
    ),
    "job_complete": (
        "Your {service_name} is complete! We hope you love the results. "
        "An invoice for ${total} will follow shortly. — {business_name}"
    ),
    "review_request": (
        "Hi {customer_name}! Thanks for choosing {business_name}. "
        "We'd love a quick review — it helps us a lot! "
        "{review_url} — Thank you!"
    ),
    "invoice_payment": (
        "Hi {customer_name}, your invoice #{invoice_number} for ${total} is ready. "
        "Pay here: {payment_url} — {business_name}"
    ),
    "slow_day_promo": (
        "Hey {customer_name}! We have openings tomorrow ({date}). "
        "Book today and get {discount} off! Reply BOOK to schedule. "
        "— {business_name}"
    ),
    "reengagement": (
        "Hi {customer_name}, it's been a while! Your {vehicle} might be due for some love. "
        "Book this week and get {discount} off. Reply BOOK or call us! "
        "— {business_name}"
    ),
}
