# Skill: Job Communications

## Trigger
Status changes on bookings, or time-based events from the heartbeat daemon.

## Communication Sequence

### On Booking Created
- Confirm booking details to the owner
- Log: "Booking confirmation ready for [customer] — [date] at [time]"

### 24 Hours Before Job
- Flag upcoming jobs that need reminders
- Provide customer phone number and booking details for manual SMS (MVP)
- In production: auto-send SMS reminder via Twilio

### On Job Started (status → in_progress)
- Log the start time
- Note: "Customer should be notified that tech is on the way"

### On Job Completed (status → completed)
- Prompt: "Should I generate an invoice for this job?"
- If yes: auto-generate invoice with correct amounts + tax
- Suggest: "Review request can be sent 2 hours after completion"

### Post-Job Follow-up
- 2 hours after completion: flag for review request
- "Send [customer] a Google review link?"

## Re-Engagement (Heartbeat-Driven)
- 90 days since last booking: "It's been a while since [customer]'s last detail"
- Suggest: "Want me to send them a special offer?"
- Seasonal prompts: "Spring is coming — time for ceramic coating campaigns"
