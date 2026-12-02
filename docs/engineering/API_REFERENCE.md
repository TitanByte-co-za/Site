# Company Operations API

All paths use the same origin and JSON request bodies. API responses are `application/json`; `/api` responses are `no-store`. Mutations require same-origin JSON requests under the server's existing origin guard.

## Public enquiry intake

- `GET /api/company/enquiries/config` returns `{ enabled, privacyNoticeVersion }`. Intake remains disabled unless `ENQUIRY_INTAKE_ENABLED=true`, `ENQUIRY_PRIVACY_NOTICE_VERSION` is non-empty, and `ENQUIRY_RETENTION_DAYS` is an integer from 1 through 3650.
- `POST /api/company/enquiries` accepts `name`, `email`, `phone`, `service`, `goal`, `business`, `budget`, `requirements`, `privacyAcknowledged`, `privacyNoticeVersion`, and the honeypot `website`. It validates values, limits submissions to five per client IP per ten minutes, stores the enquiry, and queues a `staff_enquiry_alert` outbox row in one SQLite transaction. Success is `201 { id, reference }`. A honeypot submission receives a generic success without persistence. Configuration off returns 503.
- Enquiries record `expires_at`; expired records and their notes/outbox rows are removed at startup and hourly while the process runs. This simple SQLite job is suitable for a single process only.

## Staff queue

Requires a valid TitanByte account session and an entry in `company_roles`.

- `GET /api/company/admin` returns role, real enquiry counts and up to 100 recent enquiry rows.
- `PATCH /api/company/admin/enquiries/:id` accepts `status` (`new`, `in_progress`, `waiting`, `converted`, `closed`), `assignedTo` (existing user ID or null) and/or `note`. Managers, admins, sales and super admins can update; notes and assignments are audited.
- Setting an enquiry status to `converted` creates or returns its linked CRM prospect in the same transaction. Its expiry is inherited from the enquiry.
- `GET /api/company/admin/enquiries/:id/notes` returns internal notes.
- `GET /api/company/admin/customers?q=...` returns up to 100 searchable CRM records created by enquiry conversion.
- `GET /api/company/admin/customers/:id` returns a prospect profile, linked enquiry context and internal notes.
- `PATCH /api/company/admin/customers/:id` accepts validated `name`, `email`, `phone`, `business`, `status` (`prospect`, `active`, `inactive`) and/or `note`. Updates are audited.
- `GET /api/company/admin/summary` returns the real customer count and activity; `quotes` is `null` because quote management is not implemented.
- The staff interface is `/admin/`; anonymous users are sent to `/account/?next=admin`, while role denial is shown in the page.

## Account role bootstrap

Create an account through the existing account process, then an operator with local database access may assign a role using `npm run admin:role -- <existing-user-id> <role>`. Supported role labels are `super_admin`, `admin`, `project_manager`, `sales`, `technical`, and `management_readonly`. This is a local offline operation; there is no public role-assignment API. Role assignment requires direct host access and is not a substitute for MFA or an approved production bootstrap process.

No SMTP sender is implemented for this queue yet. No customer emails are sent.
