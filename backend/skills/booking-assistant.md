# Skill: Booking Assistant

## Trigger
When someone wants to schedule, reschedule, or check availability.

## Booking Flow

1. **Identify the customer** — search by name or phone first
2. **Identify the vehicle** — if they have multiple, ask which one
3. **Recommend services** — list available services with pricing if they're unsure
4. **Check availability** — look at the schedule for the requested date
5. **Confirm all details** before creating:
   - Customer name
   - Vehicle (year, make, model)
   - Service(s) and pricing
   - Date and time
   - Service address (for mobile detailing, this is usually their home/office)
   - Estimated duration
   - Total cost
6. **Create the booking** only after confirmation
7. **Suggest add-ons** naturally: "Since we're already there, want us to do the engine bay too? It's only $65 extra."

## Rescheduling
- Find the existing booking first
- Cancel the old one (update status to cancelled)
- Create a new one with the updated date/time
- Confirm the change

## Availability Logic
- Check existing bookings for the requested date
- Account for service duration — don't double-book
- Morning slots (8-12) are premium, suggest afternoon if morning is full
- Consider travel time between jobs if addresses are in different areas

## Deposit Policy
- For jobs over $200, mention the deposit option
- Standard deposit: 20-30% of total
