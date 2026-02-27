"""
Google Business Profile Adapter

Handles review monitoring and AI-drafted review replies. Reviews are the
lifeblood of local service businesses — this integration automates the
post-job review request flow and lets the agent draft contextual replies.

Requires a Google Cloud project with the My Business API enabled and a
service account with appropriate permissions.
"""

import os
import logging

from integrations.base import BaseAdapter, NormalizedMessage

logger = logging.getLogger("openclaw.google_business")


class GoogleBusinessAdapter(BaseAdapter):
    """
    Google Business Profile integration.
    Requires GOOGLE_BUSINESS_ACCOUNT_ID, GOOGLE_BUSINESS_LOCATION_ID,
    and GOOGLE_SERVICE_ACCOUNT_KEY_PATH in .env.
    """

    def __init__(self):
        self.account_id = os.getenv("GOOGLE_BUSINESS_ACCOUNT_ID", "")
        self.location_id = os.getenv("GOOGLE_BUSINESS_LOCATION_ID", "")
        self.key_path = os.getenv("GOOGLE_SERVICE_ACCOUNT_KEY_PATH", "")
        self._service = None

    @property
    def channel_name(self) -> str:
        return "google_business"

    def is_configured(self) -> bool:
        return bool(self.account_id and self.location_id and self.key_path and os.path.exists(self.key_path))

    def _get_service(self):
        """Build the Google My Business API service client."""
        if self._service is None:
            from google.oauth2 import service_account
            from googleapiclient.discovery import build

            credentials = service_account.Credentials.from_service_account_file(
                self.key_path,
                scopes=["https://www.googleapis.com/auth/business.manage"],
            )
            self._service = build("mybusinessaccountmanagement", "v1", credentials=credentials)
        return self._service

    def send(self, recipient: str, message: str, **kwargs) -> dict:
        """Not used directly — Google Business doesn't send arbitrary messages."""
        return {"success": False, "error": "Use reply_to_review instead", "message_id": None}

    def parse_inbound(self, raw_payload: dict) -> NormalizedMessage:
        """
        Parse a Google Business notification webhook.
        Google sends different event types: NEW_REVIEW, UPDATED_REVIEW, etc.
        """
        event_type = raw_payload.get("type", "unknown")
        review = raw_payload.get("review", {})
        reviewer = review.get("reviewer", {}).get("displayName", "Unknown")
        rating = review.get("starRating", "UNKNOWN")
        comment = review.get("comment", "")

        return NormalizedMessage(
            channel="google_business",
            sender_id=reviewer,
            sender_name=reviewer,
            text=f"[{rating}] {comment}" if comment else f"[{rating}] (no comment)",
            metadata={
                "event_type": event_type,
                "review_id": review.get("name", ""),
                "star_rating": rating,
            },
        )

    def get_reviews(self, page_size: int = 10) -> dict:
        """
        Fetch recent reviews from Google Business Profile.
        Returns a list of reviews with rating, comment, reply status, etc.
        """
        if not self.is_configured():
            return {"error": "Google Business not configured"}

        try:
            from google.oauth2 import service_account
            from googleapiclient.discovery import build

            credentials = service_account.Credentials.from_service_account_file(
                self.key_path,
                scopes=["https://www.googleapis.com/auth/business.manage"],
            )
            service = build("mybusiness", "v4", credentials=credentials)

            location_name = f"accounts/{self.account_id}/locations/{self.location_id}"
            response = service.accounts().locations().reviews().list(
                parent=location_name,
                pageSize=page_size,
            ).execute()

            reviews = []
            for r in response.get("reviews", []):
                reviews.append({
                    "review_id": r.get("name", ""),
                    "reviewer": r.get("reviewer", {}).get("displayName", "Unknown"),
                    "rating": r.get("starRating", "UNKNOWN"),
                    "comment": r.get("comment", ""),
                    "create_time": r.get("createTime", ""),
                    "has_reply": bool(r.get("reviewReply")),
                    "reply_text": r.get("reviewReply", {}).get("comment", ""),
                })

            return {
                "reviews": reviews,
                "total": len(reviews),
                "average_rating": r.get("averageRating") if response.get("averageRating") else None,
            }

        except Exception as e:
            logger.error(f"Failed to fetch Google reviews: {e}")
            return {"error": str(e)}

    def reply_to_review(self, review_id: str, reply_text: str) -> dict:
        """
        Post a reply to a Google Business review.
        review_id is the full resource name (accounts/.../locations/.../reviews/...).
        """
        if not self.is_configured():
            return {"error": "Google Business not configured"}

        try:
            from google.oauth2 import service_account
            from googleapiclient.discovery import build

            credentials = service_account.Credentials.from_service_account_file(
                self.key_path,
                scopes=["https://www.googleapis.com/auth/business.manage"],
            )
            service = build("mybusiness", "v4", credentials=credentials)

            response = service.accounts().locations().reviews().updateReply(
                name=f"{review_id}/reply",
                body={"comment": reply_text},
            ).execute()

            logger.info(f"Replied to review: {review_id}")

            return {
                "success": True,
                "review_id": review_id,
                "reply_text": reply_text,
                "message": "Review reply posted",
            }

        except Exception as e:
            logger.error(f"Failed to reply to review {review_id}: {e}")
            return {"success": False, "error": str(e)}

    def health_check(self) -> dict:
        base = super().health_check()
        if self.is_configured():
            base["account_id"] = self.account_id
            base["location_id"] = self.location_id
        return base
