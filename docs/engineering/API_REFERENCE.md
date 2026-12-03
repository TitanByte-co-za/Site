# Company Operations API

The endpoints below use the same origin. Mutating JSON endpoints require same-origin JSON requests under the server's existing origin guard. JSON API responses use `application/json`, and `/api` responses are `no-store`; endpoints that return documents use their documented content type instead.

- `GET /healthz` performs a minimal SQLite readiness query and returns `{ status: "ok" }`; on database failure it returns 503 with `{ status: "unavailable" }`. It exposes no database path or operational secrets and uses `Cache-Control: no-store`.
## Legal records and privacy requests

- `GET /api/legal/registration` is public and returns the registration gate state, current Terms document ID/version/checksum, effective date when approved, and legal page paths. In production, account registration remains unavailable unless the configured legal approval matches the current Terms checksum and required verified particulars.
- `GET /api/legal/acceptances` requires a signed-in account and returns only that account's acceptance records plus the current Terms metadata.
- `GET /api/legal/accepted-document/:id` requires a signed-in account and serves the exact accepted document only when its acceptance record belongs to that account. Unowned or missing records return 404; the response has a restrictive CSP.
- `GET /api/legal/privacy-requests` requires a signed-in account and returns that account's request categories/status plus the public contact route. `POST /api/legal/privacy-requests` accepts one supported `category` (`access`, `correction`, `deletion`, `objection`, `withdraw-consent`, `direct-marketing`, `export`, `retention-restriction`, `complaint`). A duplicate pending request for the same account/category returns the existing request. This records a request; it does not perform an export, correction or deletion.

## Public enquiry intake

- `GET /api/company/enquiries/config` returns `{ enabled, privacyNoticeVersion }`. Intake remains disabled unless `ENQUIRY_INTAKE_ENABLED=true`, `ENQUIRY_PRIVACY_NOTICE_VERSION` is non-empty, and `ENQUIRY_RETENTION_DAYS` is an integer from 1 through 3650.
- `POST /api/company/enquiries` accepts `name`, `email`, `phone`, `service`, `goal`, `business`, `budget`, `requirements`, `privacyAcknowledged`, `privacyNoticeVersion`, and the honeypot `website`. It validates values, limits submissions to five per client IP per ten minutes, stores the enquiry, and queues a `staff_enquiry_alert` outbox row in one SQLite transaction. Success is `201 { id, reference }`. A honeypot submission receives a generic success without persistence. Configuration off returns 503.
- Enquiries record `expires_at`; expired records and their notes/outbox rows are removed at startup and hourly while the process runs. This simple SQLite job is suitable for a single process only.
- The outbox stores pending, sending, sent, failed or uncertain states and attempt counts. SMTP delivery is off unless explicitly enabled with complete settings. Ambiguous SMTP errors become `uncertain` and are not automatically retried to avoid duplicate messages.

## Staff queue

Requires a valid TitanByte account session and an entry in `company_roles`.

- `GET /api/company/admin?q=...&status=...&includeArchived=true` returns role, real enquiry counts and up to 100 matching rows. Archived rows are excluded by default; `includeArchived` must be `true` or `false`. Status filters are validated. Technical roles see only their assigned rows; management read-only sees counts only. Roles with update access also receive valid staff assignees.
- `PATCH /api/company/admin/enquiries/:id` accepts `status` (`new`, `in_progress`, `waiting`, `converted`, `closed`), `assignedTo` (existing user ID or null), `note` and/or boolean `archived`. Archive/restore preserves the record and adds an audit event; archive state is reversible until normal retention expiry.
- Setting an enquiry status to `converted` creates or returns its linked CRM prospect in the same transaction. Its expiry is inherited from the enquiry.
- `GET /api/company/admin/enquiries/:id/notes` returns internal notes.
- `GET /api/company/admin/customers?q=...` returns up to 100 searchable CRM records created by enquiry conversion.
- `GET /api/company/admin/customers/:id` returns a prospect profile, linked enquiry context, internal notes, up to 100 projects and quote summaries, and up to 100 audit events for its enquiry, customer, projects and quotes. The activity list records staff actions; it is not a customer communication log.
- Customer profiles also include up to 100 linked CRM projects. `POST /api/company/admin/customers/:id/projects` accepts a title and optional description, creates a planning project with the customer's expiry, returns that expiry, and audits creation. `PATCH /api/company/admin/projects/:id` accepts validated title, description and/or status (`planning`, `active`, `on_hold`, `completed`, `cancelled`); project managers, sales, admins and super admins can update and changes are audited.
- `PATCH /api/company/admin/customers/:id` accepts validated `name`, `email`, `phone`, `business`, `status` (`prospect`, `active`, `inactive`) and/or `note`. Updates are audited.
- `GET /api/company/admin/quotes` lists actual quote drafts and status.
- `POST /api/company/admin/customers/:id/quotes` accepts `title` and 1–100 `lineItems` with `description`, integer `quantityMilli` and optional nullable `unitPriceCents`. Creates an explicitly unapproved `DRAFT-TB-...` record with a version snapshot; currency, VAT and terms are unset and there is no approval or customer-send route.
- `GET /api/company/admin/quotes/:id` returns the draft, line items and version metadata.
- `GET /api/company/admin/quotes/:id/draft.pdf` returns an authenticated, no-store internal review PDF for a draft. It visibly states that it is unapproved and not an offer, uses no business terms, and does not consume product credits. The generation is audited; sales/admin roles can view it, while technical and read-only management roles cannot.
- `PATCH /api/company/admin/quotes/:id` edits a draft's `title`, `lineItems`, optional explicit ISO `currency`, `vatRateBps`, and `expiresOn`. Arithmetic uses integer minor units with safe-range checks. Totals stay null when prices are missing; VAT and total stay null until a rate is explicitly supplied. Any manually entered rates or amounts remain unapproved draft data. Every update adds an immutable JSON snapshot and audit event. No approval or delivery endpoint exists.
- `GET /api/company/admin/summary` returns customer count, quote-status counts, pending outbox counts, outstanding action counts and recent activity for operational roles. Technical accounts get assigned action counts; management read-only gets aggregates only.
- `POST /api/company/admin/notifications/:id/retry` is restricted to administrators and super administrators. It queues a `failed` notification for the configured worker; it does not send synchronously. For `uncertain` delivery, the body must include `{ "acknowledgePossibleDuplicate": true }`. The endpoint uses an atomic status transition, records the acting account in the audit log, and returns 409 if the notification is no longer retryable. Queueing an uncertain notification can send a duplicate if the earlier attempt reached the recipient.
- `GET /api/company/admin/staff` lists staff usernames and assigned roles for administrators.
- `PUT /api/company/admin/staff/:id/role` accepts a supported `role`; super-admin only, existing accounts only, audited, prevents self-demotion and removing the final super-admin.
- `GET /api/company/admin/staff` reports active/suspended account status for administrators. `PUT /api/company/admin/staff/:id/status` accepts `active` or `suspended`; admin/super-admin only, audited, blocks self-suspension and suspension of the last active super-admin. Suspension revokes all account sessions and prevents further authenticated access until reactivation.
- `POST /api/company/admin/staff/:id/sessions/revoke` revokes all sessions for another account; admin/super-admin only, audited; self-revocation is blocked.
- The staff interface is `/admin/`; anonymous users are sent to `/account/?next=admin`, while role denial is shown in the page.

## Account role bootstrap

Create an account through the existing account process, then an operator with local database access may assign a role using `npm run admin:role -- <existing-user-id> <role>`. Supported role labels are `super_admin`, `admin`, `project_manager`, `sales`, `technical`, and `management_readonly`. This is a local offline operation; there is no public role-assignment API. Role assignment requires direct host access and is not a substitute for MFA or an approved production bootstrap process.

When explicitly enabled, a background worker sends internal reference/service alerts to the configured staff recipient; it does not send a visitor confirmation and does not include visitor contact details in the message. No customer emails are sent; the only quote PDF is an internal draft, not an approved or customer-deliverable offer. The staff page applies a restrictive CSP; contact page policy preserves its existing inline page setup.
