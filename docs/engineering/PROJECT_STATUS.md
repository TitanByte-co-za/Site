# Project Status

**Review date:** 2026-12-03 · **Branch:** `codex/production-readiness-foundation` · **Base:** `main` at `86c35905cce7ebf97555fc236c7caed539eb33f7` (`v2.0.0`).

## Current state

- **VERIFIED:** static corporate site plus Node 24 / Express 5 gateway, SQLite, account auth, Invoice Studio, Email Signature Studio and TitanByte Meet source.
- **VERIFIED:** one public GitHub repository in the TitanByte org; branch `main`; five commits visible after unshallow fetch; no issues or pull requests returned by the connected account.
- **VERIFIED:** working tree was clean before this branch. Baseline `npm test --prefix invoice-studio`: 19 passed, 0 failed, 1 skipped (real media acceptance requires `MEET_TEST_LIVEKIT_URL`). `npm audit --omit=dev --prefix invoice-studio`: zero vulnerabilities.
- **VERIFIED:** package install on this host reports esbuild's postinstall script pending approval, but current build/test commands can be verified separately.
- **UNKNOWN:** public live deployment, hosting, actual DNS/mail records, production data, operational backups/restore, monitoring and product availability. Public site fetch returned HTTP 520 from this environment.

## Work completed on this branch

Added a read-only GitHub Actions workflow for pull requests and pushes to main: dependency install, Chromium setup, Meet build, existing test suite and production dependency audit. Workflow has read-only repository permission and actions pinned to verified release commits. It has not run on GitHub because the branch has not been pushed.

Added migrations `008-company-operations.sql` through `015-company-enquiry-archive.sql`, opt-in enquiry intake with notice acknowledgement, per-IP abuse throttle, honeypot, expiry purge, reversible enquiry archive and transactional notification outbox; role-gated/searchable enquiry queue, staff assignment, notes and audit; conversion to CRM prospects with editable contact/company details, expiring project metadata, linked quote summaries and a bounded audit activity timeline; versioned draft quotes with integer calculations and internal-only review PDFs; role-scoped `/admin/` UI with counts, filters and outbox/activity views; super-admin role changes, admin session revocation and role history; administrator-controlled account suspension/reactivation with session revocation; restrictive CSP; and offline role bootstrap. A browser test now follows contact form → enquiry → assignment/conversion → archive/restore → CRM detail editing, project and quote visibility, audited activity → editable quote draft and internal PDF. Intake remains disabled without notice/retention configuration. Quotes cannot be approved or sent; the PDF is marked not an offer. Gated staff-only SMTP delivery is implemented, but provider settings and activation remain open. See [API_REFERENCE.md](API_REFERENCE.md), [AUTHENTICATION.md](AUTHENTICATION.md), and [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md).

Added `/healthz` for a non-sensitive SQLite readiness check and documented runtime configuration/deployment gates in [DEPLOYMENT_GUIDE.md](DEPLOYMENT_GUIDE.md). Added gated Nodemailer SMTP delivery for staff-only enquiry alerts, a transactional claim/result state machine and stream-transport tests; delivery defaults off and requires approved recipient/sender/provider settings. See [EMAIL_CONFIGURATION.md](EMAIL_CONFIGURATION.md).

Verified the existing authenticated privacy-request register is account-scoped and deduplicates pending categories; added integration coverage and documented its manual fulfillment limits in [PRIVACY_AND_COMPLIANCE.md](PRIVACY_AND_COMPLIANCE.md). Added staff usage instructions in [ADMIN_GUIDE.md](ADMIN_GUIDE.md). The managed security scan was launched but Daybreak access is not granted; its protected report may not be available and the scan had not progressed past threat-model setup at last check.

Added migration `013-account-suspension.sql`; admin/super-admin status controls now suspend/reactivate staff, revoke all sessions on suspension, block suspended logins, and preserve at least one active super-admin. The staff browser journey now downloads the internal quote draft PDF and confirms it does not spend product credits. Latest local verification: syntax check passed, 26 tests passed and 1 media test skipped because no LiveKit URL was configured, and `npm audit` found zero vulnerabilities. A separate documented run with self-hosted loopback LiveKit v1.13.11 passed all 27 tests; see [Meet verification](../../invoice-studio/meet/VERIFICATION.md). The Meet build passed in the prior recorded verification and has not been rerun in this latest check.

Restricted suspension to actual staff accounts, tested that suspended staff cannot receive new assignments while their historical enquiries remain editable, and moved offline role bootstrap's last-super-admin check into its transaction.

## In progress / blocked

CRM prospect management now exists for converted enquiries, with expiring project metadata, but standalone customers, project documents, communications and full CRM workflows are incomplete. Quote drafts have an internal-only PDF; approved quote numbering, legal terms, customer delivery and acceptance are intentionally not implemented. Intake configuration must be approved before use with real visitors; staff accounts still need approved identities and role assignments. MFA, password reset, manual handling/replay for uncertain outbox items, quote/VAT/legal approval, Afrihost SMTP values and sender/recipient details remain open. Hosting and production deployment remain unselected and explicitly gated.
