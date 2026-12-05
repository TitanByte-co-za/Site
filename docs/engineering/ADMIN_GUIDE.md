# TitanByte Staff Workspace Guide

This describes the current local feature-branch implementation. It is not evidence that the workspace is deployed, that a staff account has been approved, or that the company has authorised live enquiry intake.

## Access and roles

1. Create an account through the normal account registration flow.
2. A trusted operator with access to the private application database assigns the account's role using `npm run admin:role --prefix invoice-studio -- <existing-user-id> <role>`.
3. Sign in and open `/admin/`. Role access is checked by the API as well as the page. Do not make a public admin account or put credentials in source control.

Role labels are `super_admin`, `admin`, `project_manager`, `sales`, `technical`, and `management_readonly`. Technical staff can access only assigned enquiries. Management read-only can view summary counts, not customer records, notes, notification references, staff identities or quotes. Role updates are restricted to super-admins and audited. Administrators can suspend or reactivate staff accounts; suspension revokes sessions and prevents sign-in, and the last active super-admin cannot be suspended. Session revocation applies to another account; an administrator cannot revoke their own session through this action.

## Enquiries and CRM prospects

The queue supports search/status filtering, assignment, status changes, internal notes and reversible archiving. Archived enquiries are hidden by default; use “Include archived enquiries” to find and restore them. Archiving retains the record and does not change its configured expiry. Dashboard outstanding-enquiry actions count unarchived new, in-progress and waiting records; technical staff see only their assigned open count. Converting an enquiry creates or returns its linked prospect. Customer records, notes and quote drafts inherit the enquiry's expiry. Avoid putting unnecessary sensitive information into internal notes.

The CRM list can be searched by name, email or business and filtered by prospect, active or inactive status. The quote list can be searched by reference, title or customer name and filtered by draft/review status. Quote history is available to staff with quote read access. Quote-managing staff can mark a draft ready for internal review and return a review item to draft; both changes are audited and neither approves or sends the quote. Quote-managing staff can restore a saved version only while the quote remains an unapproved draft. The dashboard asks for confirmation; restoring recalculates totals, preserves the original history, appends a new version and records an audit event. No restore operation approves or sends a quote.

Customer profiles let project managers, sales staff, admins and super admins update validated contact/company details and status, manage additional customer contacts, log a short communication summary, and show linked quote summaries and audited staff activity. Contact records require an email address or phone number and can be edited or removed. Communication entries record channel, direction, author and creation time; they do not send email and accept only a capped summary field, not a dedicated message-body field. Keep summaries brief and limited to necessary business context. These roles can also create projects and edit the project title, description and lifecycle status. Project, contact and communication records are removed when the customer expires and is purged; project files and contracts are not stored.

Public intake is disabled unless the approved notice version and bounded retention settings are supplied with `ENQUIRY_INTAKE_ENABLED=true`. Enabling those settings is a business/privacy decision, not part of staff onboarding.

## Quote drafts and notifications

Quotes are unapproved drafts. Currency, VAT rate, fixed discount, expiry and prices require deliberate entry; a fixed discount is deducted from the draft subtotal before an explicitly entered VAT rate is calculated. This is internal draft arithmetic, not an approved tax treatment. Legal terms and commercial approval are not supplied by the application. Use **Version history** to inspect saved snapshots; authorised quote managers can restore a saved version into the current draft, which adds another immutable version and audit event. Staff with company-record read access may download an internal review PDF. It is watermarked and states it is not an offer. There are no approval, customer-delivery or acceptance actions.

The outbox stores internal enquiry alerts. SMTP delivery remains off by default. See [EMAIL_CONFIGURATION.md](EMAIL_CONFIGURATION.md) before configuring an approved provider, sender and recipient. Administrators can queue failed notifications for another attempt. An uncertain notification may already have reached its recipient; the administrator must confirm the possible duplicate before queueing another attempt. These controls add an audited queue entry only; delivery occurs later through the configured worker and is not guaranteed.

## Privacy requests

Signed-in users can submit and view their own request categories through the legal/privacy records page and API. This creates a workflow entry only. Use the controlled procedure in [PRIVACY_AND_COMPLIANCE.md](PRIVACY_AND_COMPLIANCE.md) and the private operator CLI described in [Invoice Studio OPERATIONS.md](../../invoice-studio/OPERATIONS.md). The request ledger does not itself disclose, correct or delete personal data.

## Operational limits

- The SQLite application currently assumes a single writer/process for in-process queues and rate limits.
- Before a production rollout, approve hosting, secrets, staff identity/roles, HTTPS proxy configuration, privacy notice/retention, mail settings, backups/restore, monitoring and recovery procedures.
- Use [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md), [AUTHENTICATION.md](AUTHENTICATION.md), [SECURITY_AUDIT.md](SECURITY_AUDIT.md) and [TEST_REPORT.md](TEST_REPORT.md) as companion references.
