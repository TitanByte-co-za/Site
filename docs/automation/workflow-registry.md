# Workflow registry

The executable definitions live in invoice-studio/revenue/workflows.json. Each step is unique by event, workflow ID and step index. Delays below are in minutes relative to the trigger, or to the appointment and invoice due dates for workflows 09 and 15. Every job has auditable outcomes, separate activation controls, retry and an operator dead-letter queue.

| ID | Workflow | Trigger events | Purpose | Schedule |
| --- | --- | --- | --- | --- |
| 01 | Instant lead reply | lead.submitted | service | 0 |
| 02 | Lead magnet delivery | resource.requested | service | 0 |
| 03 | Lead enrichment | lead.submitted | internal | 0 |
| 04 | Lead scoring | lead.submitted, contact.replied, meeting.booked, opportunity.intent, lead.qualified | internal | 0 |
| 05 | CRM auto-entry | lead.submitted | internal | 0 |
| 06 | Welcome email | account.welcome-requested | service | 0 |
| 07 | Nurture sequence | marketing.enrolled | promotion | 1440, 4320, 10080 |
| 08 | Booking link follow-up | booking.invited | service | 1440 |
| 09 | Meeting reminders | meeting.booked | service | -1440, -60 |
| 10 | No-show follow-up | meeting.no-show | service | 0 |
| 11 | Missed call text-back | call.missed | service | 0 |
| 12 | Saved form follow-up | enquiry.saved | service | 1440 |
| 13 | Abandoned checkout | checkout.abandoned | promotion | 1440 |
| 14 | Proposal follow-up | proposal.sent | service | 2880, 10080 |
| 15 | Payment reminders | invoice.issued | service | -1440, 2880 |
| 16 | Onboarding sequence | onboarding.approved | service | 0, 2880 |
| 17 | Call summaries | meeting.notes-approved | internal | 0 |
| 18 | New deal alerts | opportunity.created, opportunity.changed | internal | 0 |
| 19 | AI website chat | chat.started | internal | 0 |
| 20 | DM auto-reply | message.received | service | 0 |
| 21 | Review requests | project.completed | promotion | 2880 |
| 22 | Referral requests | customer.milestone | promotion | 4320 |
| 23 | Win-back emails | customer.inactive | promotion | 0 |
| 24 | Upsell triggers | customer.additional-need | promotion | 0 |
| 25 | Weekly pipeline report | pipeline.weekly | internal | 0 |

Promotional workflows require active permission and recheck suppression at execution. Meeting, invoice and proposal jobs consult later lifecycle events before processing. The weekly roll-up is scheduled from 08:00 Monday Africa/Johannesburg. Channel delivery is simulated.
