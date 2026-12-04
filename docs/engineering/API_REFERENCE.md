# API Reference

The endpoints below use the same origin. Mutating JSON endpoints require same-origin JSON requests under the server's existing origin guard. JSON API responses use `application/json`, and `/api` responses are `no-store`; endpoints that return documents use their documented content type instead.

- `GET /healthz` performs a minimal SQLite readiness query and returns `{ status: "ok" }`; on database failure it returns 503 with `{ status: "unavailable" }`. It exposes no database path or operational secrets and uses `Cache-Control: no-store`.

## Account and shared APIs

- `GET /api/session` returns the signed-in username and account usage details, or `{ username: null, limit: 1 }` for an anonymous visitor.
- `POST /api/auth/register` and `POST /api/auth/login` accept `username` and `password`. Usernames are normalized to lowercase; passwords must be 10–128 characters. Both modes share a limit of 15 requests per client IP per ten minutes. Registration can return 503 while disabled by the legal approval gate; successful authentication sets the `tb_session` cookie. There is no password recovery endpoint: profile email addresses are not verified.
- `POST /api/logout` revokes the current session and clears the session cookie.
- `GET /api/plans` returns public plan and add-on descriptions.
- `GET /api/profile` and `PUT /api/profile` read and update the signed-in account's profile. `GET /api/character.svg` serves a generated character image from query parameters and does not require an account session.
- `POST /api/pdf` generates a PDF for an authenticated account's permitted product document; product credit rules apply to the relevant operation. Company quote review PDFs use their separate route below and do not consume product credits.

## Invoice Studio APIs

These routes are mounted below `/api/studio` and require a signed-in account. Business and record identifiers are checked against the account and its current plan limits. JSON errors use the common API error format.

- `GET /api/studio/account`, `GET /api/studio/history/:kind`, and `POST /api/studio/privacy` return account/workspace information, paged owned-record history, and a privacy correction/deletion request respectively.
- `POST /api/studio/businesses` creates a business. Under `/api/studio/businesses/:bid`, `GET` and `PUT` read and update the owned business.
- Under `/api/studio/businesses/:bid`, `GET` lists and `POST` creates customers and catalogue entries; `PUT /customers/:id` and `PUT /catalogue/:id` update an owned entry. Business and customer details are validated and bounded by the selected plan.
- `/api/studio/businesses/:bid/documents` supports `GET` list, `POST` create, `GET /:id` read, `PUT /:id` update, and `GET /:id/versions/:version` read a saved version. Document action, payment, payment reversal, credit note, and PDF operations are `POST /:id/action`, `POST /:id/payment`, `POST /:id/payment/:payment/reverse`, `POST /:id/credit`, and `POST /:id/pdf`. Ownership, state transitions, feature limits and applicable credits are enforced by the service.
- Reports are available at `GET /api/studio/businesses/:bid/analytics`, `/payments`, `/vat`, and `/exports/:kind`. A customer statement is `GET /api/studio/businesses/:bid/customers/:id/statement`, with its PDF at `POST /api/studio/businesses/:bid/customers/:id/statement/pdf`; a credit-note PDF is `POST /api/studio/businesses/:bid/credit-notes/:id/pdf`. Export kinds and report access are validated by the service.
- Recurring invoice rules use `GET` and `POST /api/studio/businesses/:bid/recurring`, `GET` and `PUT /:id`, and `POST /:id/status` under that path. Reminder settings and queued reminder jobs use `GET` and `PUT /api/studio/businesses/:bid/reminders`, plus `POST /:id/send` and `POST /:id/cancel` under that path. These operations queue or manage product email jobs; they do not imply that an external email provider is configured.
- `GET /api/invoice-link/:token` serves the restricted public view for a valid, unexpired invoice link. The link is a bearer credential; keep it private. Invalid, expired, or unavailable documents are not exposed.

## Email Signature Studio APIs

- `GET /tools/email-signature-studio/api/account` returns feature availability and the caller's signature allowance; anonymous visitors receive the public free-tier balance without an account identity.
- `POST /tools/email-signature-studio/api/official-html` requires a signed-in account and same-origin JSON request. It generates official signature HTML and is limited to 18 requests per account per minute. Each new request ID spends the applicable signature credit. A retry with the same account, request ID and content is recognized without another charge, including after Johannesburg midnight. The server regenerates the HTML using the account's current watermark entitlement, so retry output can differ after an entitlement change.

## TitanByte Meet APIs

Meet JSON routes are mounted below `/api/meet`. The health and account-status routes are public; meeting operations require an account session, with membership/admission and per-action authorization checked separately. Meet availability also depends on its configured media provider.

- `GET /api/meet/health` reports service readiness; `GET /api/meet/account` returns the signed-in account's Meet allowance and related state.
- `POST /api/meet/meetings` creates a meeting. `GET /api/meet/meetings` lists the caller's meetings and `GET /api/meet/meetings/:id` reads an admitted meeting.
- Meeting actions are `POST /api/meet/meetings/:id/join`, `/token`, `/share`, `/leave`, `/chat`, and `/actions`; `GET /api/meet/meetings/:id/events` reads authorized event updates. Grants, current admission, membership, and action permissions are validated by the service.
- Meet administration uses `GET /api/meet/admin` and `POST /api/meet/admin` and is restricted to configured Meet administrator accounts.
- `GET /meet/hooks/signal` is the LiveKit signaling ingress. It allows at most 120 requests per source IP per minute in the single gateway process, then validates the forwarded `/rtc` request and signed token and checks active meeting admission and publish permissions. This process-local limit complements trusted `forward_auth`; it does not replace edge/provider abuse controls or host/firewall restrictions, which remain unverified. `POST /meet/hooks/livekit` accepts provider webhooks only when their signature is valid.

## Legal records and privacy requests

- `GET /api/legal/registration` is public and returns the registration gate state, current Terms document ID/version/checksum, effective date when approved, and legal page paths. In production, account registration remains unavailable unless the configured legal approval matches the current Terms checksum and required verified particulars.
- `GET /api/legal/acceptances` requires a signed-in account and returns only that account's acceptance records plus the current Terms metadata.
- `GET /api/legal/accepted-document/:id` requires a signed-in account and serves the exact accepted document only when its acceptance record belongs to that account. Unowned or missing records return 404; the response has a restrictive CSP.
- `GET /api/legal/privacy-requests` requires a signed-in account and returns that account's request categories/status plus the public contact route. `POST /api/legal/privacy-requests` accepts one supported `category` (`access`, `correction`, `deletion`, `objection`, `withdraw-consent`, `direct-marketing`, `export`, `retention-restriction`, `complaint`). A duplicate pending request for the same account/category returns the existing request. This records a request; it does not perform an export, correction or deletion.

## Public enquiry intake

- `GET /api/company/enquiries/config` returns `{ enabled, privacyNoticeVersion }`. Intake remains disabled unless `ENQUIRY_INTAKE_ENABLED=true`, `ENQUIRY_PRIVACY_NOTICE_VERSION` is non-empty, and `ENQUIRY_RETENTION_DAYS` is an integer from 1 through 3650.
- `POST /api/company/enquiries` accepts `name`, `email`, `phone`, `service`, `goal`, `business`, `budget`, `requirements`, `privacyAcknowledged`, `privacyNoticeVersion`, and the honeypot `website`. JSON bodies over 64 KB are rejected before the general API parser. It validates values, limits submissions to five per client IP per ten minutes, stores the enquiry, and queues a `staff_enquiry_alert` outbox row in one SQLite transaction. Success is `201 { id, reference }`. A honeypot submission receives a generic success without persistence. Configuration off returns 503.
- Enquiries record `expires_at`; expired records and their notes/outbox rows are removed at startup and hourly while the process runs. This simple SQLite job is suitable for a single process only.
- The outbox stores pending, sending, sent, failed or uncertain states and attempt counts. SMTP delivery is off unless explicitly enabled with complete settings. Ambiguous SMTP errors become `uncertain` and are not automatically retried to avoid duplicate messages.

## Staff queue

Requires a valid TitanByte account session and an entry in `company_roles`.

- `GET /api/company/admin?q=...&status=...&includeArchived=true` returns role, real enquiry counts and up to 100 matching rows. Archived rows are excluded by default; `includeArchived` must be `true` or `false`. Status filters are validated. Technical roles see only their assigned rows; management read-only sees counts only. Roles with update access also receive valid staff assignees.
- `PATCH /api/company/admin/enquiries/:id` accepts `status` (`new`, `in_progress`, `waiting`, `converted`, `closed`), `assignedTo` (existing user ID or null), `note` and/or boolean `archived`. Archive/restore preserves the record and adds an audit event; archive state is reversible until normal retention expiry.
- Setting an enquiry status to `converted` creates or returns its linked CRM prospect in the same transaction. Its expiry is inherited from the enquiry.
- `GET /api/company/admin/enquiries/:id/notes` returns internal notes.
- `GET /api/company/admin/customers?q=...&status=prospect|active|inactive` returns up to 100 CRM records created by enquiry conversion. Text search covers name, email and business; status filtering is optional and validated.
- `GET /api/company/admin/customers/:id` returns a prospect profile, linked enquiry context, internal notes, up to 100 communication entries, up to 100 projects and quote summaries, and up to 100 audit events for its enquiry, customer, projects and quotes. Communication entries are brief staff-entered summaries and are separate from the audited activity list.
- `POST /api/company/admin/customers/:id/communications` accepts `channel` (`email`, `phone`, `meeting`, `other`), `direction` (`inbound`, `outbound`, `internal`) and a `summary` of 2–1000 Unicode code points. The JSON request is capped at 8 KB. Only project managers, sales, admins and super admins can create entries. It records the current staff author and server timestamp; it does not send email or accept a message-body field. Entries are removed when the customer is purged.
- Customer profiles also include up to 100 linked CRM projects. `POST /api/company/admin/customers/:id/projects` accepts a title and optional description, creates a planning project with the customer's expiry, returns that expiry, and audits creation. `PATCH /api/company/admin/projects/:id` accepts validated title, description and/or status (`planning`, `active`, `on_hold`, `completed`, `cancelled`); project managers, sales, admins and super admins can update and changes are audited.
- `PATCH /api/company/admin/customers/:id` accepts validated `name`, `email`, `phone`, `business`, `status` (`prospect`, `active`, `inactive`) and/or `note`. Updates are audited.
- `GET /api/company/admin/quotes?q=<text>&status=draft|review` lists actual quote drafts, optionally searching reference, title or customer name and filtering by status. Both filters are optional; results are capped at 100.
- `POST /api/company/admin/customers/:id/quotes` accepts `title`, 1–100 `lineItems` with `description`, integer `quantityMilli` and optional nullable `unitPriceCents`, plus optional `currency`, `vatRateBps`, fixed `discountCents` and `expiresOn`. Amount fields are integer minor units for the selected supported currency; choose the currency before entering amounts because changing it reinterprets them. The API requires currency when line prices are provided, while intentionally unpriced drafts can omit it. It creates an explicitly unapproved `DRAFT-TB-...` record with a version snapshot. All commercial inputs default to unset; any manually entered amounts remain draft data, with no approval or customer-send route.
- `GET /api/company/admin/quotes/:id` returns the current draft and line items.
- `GET /api/company/admin/quotes/:id/versions?limit=20&before=<version-id>` returns immutable saved snapshots newest-first for staff with quote read access. The page size is 1–20; `nextBefore` is a cursor for loading earlier snapshots.
- `POST /api/company/admin/quotes/:id/versions/:versionId/restore` lets quote-managing staff restore a saved snapshot into an unapproved draft. It revalidates every line and setting, recalculates totals, preserves prior snapshots, appends a new version, and records an audit event. It rejects missing versions and non-draft quotes.
- `GET /api/company/admin/quotes/:id/draft.pdf` returns an authenticated, no-store internal review PDF for a draft. It visibly states that it is unapproved and not an offer, uses no business terms, and does not consume product credits. The generation is audited; sales/admin roles can view it, while technical and read-only management roles cannot.
- `PATCH /api/company/admin/quotes/:id` edits a draft's `title`, `lineItems`, optional explicit supported ISO `currency`, `vatRateBps`, fixed `discountCents`, and `expiresOn`; nullable values can clear optional settings, but a quote with priced line items cannot clear its currency unless those prices are also cleared. A discount must not exceed the priced subtotal and is deducted before the explicitly entered VAT rate is applied. Arithmetic uses integer currency minor units with safe-range checks and displays using the currency's standard exponent. Totals stay unset when prices are missing; VAT and total stay unset until a rate is explicitly supplied. These are internal draft calculations, not an approved TitanByte tax treatment. Every update adds an immutable JSON snapshot and audit event. No approval or delivery endpoint exists.
- `GET /api/company/admin/summary` returns customer count, quote-status counts, pending outbox counts, outstanding action counts and recent activity for operational roles. Outstanding enquiry actions include unarchived `new`, `in_progress` and `waiting` records. Technical accounts get only their own assigned open-enquiry counts; the route does not query global aggregates for that role. Management read-only gets aggregate counts only.
- `POST /api/company/admin/notifications/:id/retry` is restricted to administrators and super administrators. It queues a `failed` notification for the configured worker; it does not send synchronously. For `uncertain` delivery, the body must include `{ "acknowledgePossibleDuplicate": true }`. The endpoint uses an atomic status transition, records the acting account in the audit log, and returns 409 if the notification is no longer retryable. Queueing an uncertain notification can send a duplicate if the earlier attempt reached the recipient.
- `GET /api/company/admin/staff` returns usernames, roles, active/suspended status, whether the actor can change roles, and the actor ID; administrators only.
- `PUT /api/company/admin/staff/:id/role` accepts a supported `role`; super-admin only, existing accounts only, audited, prevents self-demotion and removing the final super-admin.
- `PUT /api/company/admin/staff/:id/status` accepts `active` or `suspended`; admin/super-admin only, audited, blocks self-suspension and suspension of the last active super-admin. Suspension revokes all account sessions and prevents further authenticated access until reactivation.
- `POST /api/company/admin/staff/:id/sessions/revoke` revokes all sessions for another account; admin/super-admin only, audited; self-revocation is blocked.
- The staff interface is `/admin/`; anonymous users are sent to `/account/?next=admin`, while role denial is shown in the page.

## Account role bootstrap

Create an account through the existing account process, then an operator with local database access may assign a role using `npm run admin:role -- <existing-user-id> <role>`. Supported role labels are `super_admin`, `admin`, `project_manager`, `sales`, `technical`, and `management_readonly`. This is a local offline operation; there is no public role-assignment API. Role assignment requires direct host access and is not a substitute for MFA or an approved production bootstrap process.

When explicitly enabled, a background worker sends internal reference/service alerts to the configured staff recipient; it does not send a visitor confirmation and does not include visitor contact details in the message. No customer emails are sent; the only quote PDF is an internal draft, not an approved or customer-deliverable offer. The staff page applies a restrictive CSP; contact page policy preserves its existing inline page setup.
