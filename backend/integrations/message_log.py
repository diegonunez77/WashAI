"""
MessageLog model — audit trail for every inbound/outbound message
across all integration channels. Gives the operator a unified inbox
and lets the agent reference past cross-channel conversations.
"""

import datetime
from sqlalchemy import Column, Integer, String, Text, DateTime, ForeignKey, JSON
from sqlalchemy.orm import relationship
from database import Base


class MessageLog(Base):
    __tablename__ = "message_log"

    id = Column(Integer, primary_key=True, index=True)
    customer_id = Column(Integer, ForeignKey("customers.id"), nullable=True, index=True)
    channel = Column(String(50), nullable=False, index=True)
    direction = Column(String(10), nullable=False)
    sender_id = Column(String(255), nullable=True)
    content = Column(Text, nullable=False)
    media_urls = Column(JSON, default=list)
    metadata_ = Column("metadata", JSON, default=dict)
    status = Column(String(20), default="delivered")
    created_at = Column(DateTime, default=datetime.datetime.utcnow, index=True)

    customer = relationship("Customer", backref="messages")
