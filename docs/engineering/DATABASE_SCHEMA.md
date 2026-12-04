# Company Operations Database

The existing SQLite database remains the application's single-writer store. Migrations are applied transactionally in filename order by `invoice-studio/migrate.mjs`; foreign keys are enabled there.

## Company tables

- `company_roles`: one staff role per existing account; roles are assigned offline only.
- `company_enquiries`: public enquiry, unique reference, status, assignee, notice version, creation/update times and configured expiry. Indexed for status/activity and assignee queues.
- Enquiries gain nullable `archived_at` in migration 015; an index supports the default active queue and optional archived view. Archiving never bypasses expiry purge.
- `company_enquiry_notes`: staff-only notes; cascades with enquiry deletion.
- `company_notification_outbox`: one staff-alert row per enquiry. Contains no mail address or body; tracks pending, sending, sent, failed and uncertain delivery states and attempt count.
- `company_customers`: CRM prospect created from a converted enquiry; unique source relation, status and matching expiry.
- `company_customer_notes`: staff-only profile notes; cascades with prospect deletion.
- `company_customer_contacts`: additional named customer contacts with optional title, email and phone; at least one contact method is required; cascades with prospect deletion.
- `company_customer_communications`: short staff-entered channel, direction and capped business summary entries; cascades with prospect deletion and has no message-body column.
- `company_projects`: CRM project metadata linked to a customer; title, description, constrained lifecycle status, creator and timestamps. Project expiry follows its customer and projects cascade when the customer is purged.
- `company_quotes`: draft-only quote metadata. Defaults leave currency, VAT rate, discount, terms version, VAT/total calculations and approval unset. Integer amount columns retain their historical `_cents` names but represent minor units at the selected currency's standard exponent; the currency is retained on the quote and its immutable snapshots. The optional fixed discount cannot exceed a fully priced subtotal and reduces the draft VAT base. Each quote inherits prospect expiry.
- `company_quote_lines`: ordered line description, quantity in thousandths, and optional integer minor-unit unit price.
- `company_quote_versions`: immutable API-created JSON snapshots for each draft creation, update or restore. Staff with quote read access can browse them through a cursor-paginated endpoint. A restore validates the selected snapshot and writes the restored values as a new version rather than rewriting history.
- `company_audit_log`: actor, action, entity and timestamp for staff changes.
- `company_role_history`: old/new roles and actor/source for role grants through the API or offline bootstrap.
- User accounts gain nullable `disabled_at` and `disabled_by` suspension metadata in migration `013-account-suspension.sql`; suspending a staff account revokes active sessions.
- Migration `017-session-expiry-index.sql` adds an index over the account-session expiry timestamp. The scheduled maintenance pass deletes expired sessions on startup and each scheduler tick; authentication already rejects them at the expiry boundary.
- Migration `018-signature-request-idempotency.sql` adds an index for account-wide Signature export request lookups, so retries remain idempotent across Johannesburg midnight boundaries.

Migrations added on this branch: `008-company-operations.sql` through `023-company-customer-contacts.sql`. Migration 012 preserves existing outbox rows while adding delivery state and attempt tracking; migration 013 adds nullable suspension metadata to existing accounts; migration 014 adds expiring CRM project metadata; migration 015 adds reversible enquiry archive timestamps; migration 016 adds an optional fixed minor-unit discount to quote drafts; migration 017 indexes session expiry for periodic cleanup; migration 018 indexes Signature request claims for idempotent retries across days; migration 019 gives each fresh Signature add-on activation a unique generation so same-day reactivation receives a fresh pack cycle; migration 020 adds a covering quote-status index; migration 021 replaces it with a composite status/date/id index that also preserves ordering for filtered quote lists; migration 022 adds expiring staff-entered customer communication summaries; migration 023 adds secondary customer contacts with customer-linked expiry. Tests create isolated temporary databases; no real customer details are used.

## Retention and backups

Enquiry, prospect and quote records expire using `ENQUIRY_RETENTION_DAYS`; an in-process purge runs at startup and hourly. It assumes one app process. A production backup may retain expired records longer, so define backup retention and privacy deletion before enabling intake. Use the existing [OPERATIONS.md](../../invoice-studio/OPERATIONS.md) instructions for SQLite online backup and restore checks. No migration to PostgreSQL is warranted without measured concurrency, availability, recovery and hosting requirements.
