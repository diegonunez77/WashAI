"""
Google Calendar Sync Adapter

Two-way sync between WashAI bookings and the operator's Google Calendar.
Bookings appear on their phone calendar automatically, and the agent can
check calendar availability when scheduling.

Uses the Google Calendar API with a service account. The service account
must be granted calendar access (share the calendar with the service account email).
"""

import os
import logging
import datetime

from integrations.base import BaseAdapter, NormalizedMessage

logger = logging.getLogger("openclaw.google_calendar")


class GoogleCalendarAdapter(BaseAdapter):
    """
    Google Calendar integration for booking sync and availability checks.
    Requires GOOGLE_SERVICE_ACCOUNT_KEY_PATH and GOOGLE_CALENDAR_ID in .env.
    """

    def __init__(self):
        self.key_path = os.getenv("GOOGLE_SERVICE_ACCOUNT_KEY_PATH", "")
        self.calendar_id = os.getenv("GOOGLE_CALENDAR_ID", "primary")
        self._service = None

    @property
    def channel_name(self) -> str:
        return "google_calendar"

    def is_configured(self) -> bool:
        return bool(self.key_path and os.path.exists(self.key_path))

    def _get_service(self):
        """Build the Google Calendar API service client."""
        if self._service is None:
            from google.oauth2 import service_account
            from googleapiclient.discovery import build

            credentials = service_account.Credentials.from_service_account_file(
                self.key_path,
                scopes=["https://www.googleapis.com/auth/calendar"],
            )
            self._service = build("calendar", "v3", credentials=credentials)
        return self._service

    def send(self, recipient: str, message: str, **kwargs) -> dict:
        """Not used — calendar doesn't send messages."""
        return {"success": False, "error": "Use create_event instead", "message_id": None}

    def parse_inbound(self, raw_payload: dict) -> NormalizedMessage:
        """Parse a Google Calendar webhook push notification."""
        return NormalizedMessage(
            channel="google_calendar",
            sender_id="google_calendar",
            text=f"Calendar event notification: {raw_payload.get('resourceId', 'unknown')}",
            metadata=raw_payload,
        )

    def create_event(
        self,
        title: str,
        date: str,
        time: str,
        duration_minutes: int = 60,
        location: str = "",
        description: str = "",
    ) -> dict:
        """
        Create a Google Calendar event from a booking.
        Returns the event ID and link.
        """
        if not self.is_configured():
            return {"success": False, "error": "Google Calendar not configured"}

        try:
            service = self._get_service()

            start_dt = datetime.datetime.fromisoformat(f"{date}T{time}")
            end_dt = start_dt + datetime.timedelta(minutes=duration_minutes)

            tz = os.getenv("TIMEZONE", "America/Chicago")

            event = {
                "summary": title,
                "location": location,
                "description": description,
                "start": {
                    "dateTime": start_dt.isoformat(),
                    "timeZone": tz,
                },
                "end": {
                    "dateTime": end_dt.isoformat(),
                    "timeZone": tz,
                },
                "reminders": {
                    "useDefault": False,
                    "overrides": [
                        {"method": "popup", "minutes": 60},
                        {"method": "popup", "minutes": 15},
                    ],
                },
            }

            created = service.events().insert(calendarId=self.calendar_id, body=event).execute()

            logger.info(f"Calendar event created: {created.get('id')} — {title}")

            return {
                "success": True,
                "event_id": created.get("id"),
                "html_link": created.get("htmlLink"),
                "title": title,
                "start": start_dt.isoformat(),
                "end": end_dt.isoformat(),
                "message": "Booking synced to Google Calendar",
            }

        except Exception as e:
            logger.error(f"Calendar event creation failed: {e}")
            return {"success": False, "error": str(e)}

    def update_event(self, event_id: str, **updates) -> dict:
        """Update an existing calendar event (e.g. reschedule)."""
        if not self.is_configured():
            return {"success": False, "error": "Google Calendar not configured"}

        try:
            service = self._get_service()

            existing = service.events().get(
                calendarId=self.calendar_id,
                eventId=event_id,
            ).execute()

            for key, value in updates.items():
                existing[key] = value

            updated = service.events().update(
                calendarId=self.calendar_id,
                eventId=event_id,
                body=existing,
            ).execute()

            logger.info(f"Calendar event updated: {event_id}")
            return {"success": True, "event_id": event_id, "message": "Event updated"}

        except Exception as e:
            logger.error(f"Calendar event update failed: {e}")
            return {"success": False, "error": str(e)}

    def delete_event(self, event_id: str) -> dict:
        """Delete a calendar event (e.g. cancelled booking)."""
        if not self.is_configured():
            return {"success": False, "error": "Google Calendar not configured"}

        try:
            service = self._get_service()
            service.events().delete(
                calendarId=self.calendar_id,
                eventId=event_id,
            ).execute()

            logger.info(f"Calendar event deleted: {event_id}")
            return {"success": True, "event_id": event_id, "message": "Event deleted"}

        except Exception as e:
            logger.error(f"Calendar event deletion failed: {e}")
            return {"success": False, "error": str(e)}

    def get_available_slots(
        self,
        date: str,
        duration_minutes: int = 60,
        work_start_hour: int = 8,
        work_end_hour: int = 18,
    ) -> dict:
        """
        Check Google Calendar for available time slots on a given date.
        Returns windows where no existing events conflict with the requested duration.

        Fetches all events for the day from the calendar, then computes
        the free gaps within working hours.
        """
        if not self.is_configured():
            return {"error": "Google Calendar not configured"}

        try:
            service = self._get_service()
            tz = os.getenv("TIMEZONE", "America/Chicago")

            day_start = datetime.datetime.fromisoformat(f"{date}T{work_start_hour:02d}:00:00")
            day_end = datetime.datetime.fromisoformat(f"{date}T{work_end_hour:02d}:00:00")

            events_result = service.events().list(
                calendarId=self.calendar_id,
                timeMin=day_start.isoformat() + "Z",
                timeMax=day_end.isoformat() + "Z",
                singleEvents=True,
                orderBy="startTime",
            ).execute()

            events = events_result.get("items", [])

            busy_blocks = []
            for event in events:
                start = event.get("start", {}).get("dateTime", "")
                end = event.get("end", {}).get("dateTime", "")
                if start and end:
                    busy_blocks.append((
                        datetime.datetime.fromisoformat(start.replace("Z", "+00:00")),
                        datetime.datetime.fromisoformat(end.replace("Z", "+00:00")),
                    ))

            busy_blocks.sort(key=lambda x: x[0])

            available_slots = []
            cursor = day_start

            for busy_start, busy_end in busy_blocks:
                naive_busy_start = busy_start.replace(tzinfo=None)
                naive_busy_end = busy_end.replace(tzinfo=None)
                if cursor + datetime.timedelta(minutes=duration_minutes) <= naive_busy_start:
                    available_slots.append({
                        "start": cursor.strftime("%H:%M"),
                        "end": naive_busy_start.strftime("%H:%M"),
                        "duration_minutes": int((naive_busy_start - cursor).total_seconds() / 60),
                    })
                cursor = max(cursor, naive_busy_end)

            if cursor + datetime.timedelta(minutes=duration_minutes) <= day_end:
                available_slots.append({
                    "start": cursor.strftime("%H:%M"),
                    "end": day_end.strftime("%H:%M"),
                    "duration_minutes": int((day_end - cursor).total_seconds() / 60),
                })

            return {
                "date": date,
                "requested_duration": duration_minutes,
                "available_slots": available_slots,
                "total_busy_events": len(events),
                "work_hours": f"{work_start_hour:02d}:00 - {work_end_hour:02d}:00",
            }

        except Exception as e:
            logger.error(f"Calendar availability check failed: {e}")
            return {"error": str(e)}

    def health_check(self) -> dict:
        base = super().health_check()
        if self.is_configured():
            base["calendar_id"] = self.calendar_id
        return base
