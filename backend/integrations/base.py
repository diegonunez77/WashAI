"""
Base adapter interface and shared data structures for all integrations.

Every external platform adapter implements BaseAdapter so the gateway
can route through any channel uniformly.
"""

from __future__ import annotations

import datetime
from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any


@dataclass
class NormalizedMessage:
    """
    Channel-agnostic representation of an inbound or outbound message.
    The gateway normalizes all webhook payloads into this format before
    routing to the OpenClaw agent.
    """
    channel: str
    sender_id: str
    sender_name: str | None = None
    text: str = ""
    media_urls: list[str] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)
    timestamp: datetime.datetime = field(default_factory=datetime.datetime.utcnow)


@dataclass
class OutboundMessage:
    """Structured outbound message the gateway dispatches through an adapter."""
    channel: str
    recipient: str
    text: str
    media_urls: list[str] = field(default_factory=list)
    metadata: dict[str, Any] = field(default_factory=dict)


class BaseAdapter(ABC):
    """
    All platform integrations implement this interface.
    The gateway calls these methods to send/receive messages uniformly.
    """

    @property
    @abstractmethod
    def channel_name(self) -> str:
        """Unique channel identifier, e.g. 'sms', 'instagram', 'google'."""

    @abstractmethod
    def is_configured(self) -> bool:
        """Return True if this adapter's API keys/credentials are set."""

    @abstractmethod
    def send(self, recipient: str, message: str, **kwargs) -> dict:
        """
        Send an outbound message/action through this channel.
        Returns a dict with at least {"success": bool, "message_id": str | None}.
        """

    @abstractmethod
    def parse_inbound(self, raw_payload: dict) -> NormalizedMessage:
        """
        Normalize a raw webhook payload into a NormalizedMessage.
        Called by the gateway when this channel receives a webhook.
        """

    def health_check(self) -> dict:
        """
        Verify API credentials and connectivity.
        Returns {"healthy": bool, "detail": str}.
        """
        return {
            "healthy": self.is_configured(),
            "detail": "configured" if self.is_configured() else "not configured",
        }
