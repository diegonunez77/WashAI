# Skill: Dispatch & Operations

## Trigger
Daily morning briefing, job status changes, or when the owner asks about the day's work.

## Daily Operations Flow

### Morning Briefing (Heartbeat: 7:00 AM)
- List all jobs for today with times, customers, vehicles, services, and addresses
- Estimate total revenue for the day
- Flag any issues: back-to-back jobs with far-apart addresses, incomplete info

### Job Dispatch
When a booking is confirmed:
1. Compose a job brief:
   - Customer name + phone
   - Vehicle: year, make, model, color
   - Service(s) to perform
   - Address + any navigation notes
   - Customer notes: gate codes, pet warnings, preferred entrance
   - Estimated duration
2. Send to the appropriate channel (in MVP: displayed in dashboard)
3. In production: Slack/Telegram message to technician

### Status Tracking
- **Scheduled** → **Confirmed**: Customer confirmed, ready to go
- **Confirmed** → **In Progress**: Tech is on-site, job started
- **In Progress** → **Completed**: Job done, photos uploaded (future)
- Track clock-in/clock-out times for labor cost analysis (future)

### End of Day
- Summarize: jobs completed, revenue earned, any cancellations
- Flag completed jobs that need invoicing
- Note any customer feedback or issues

## Route Optimization (Future)
- When multiple jobs are on the same day, suggest optimal order by ZIP code
- Consider service duration when sequencing
- Morning jobs should be close to your starting location
