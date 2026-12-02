# Project Status

**Review date:** 2026-12-02 · **Branch:** `codex/production-readiness-foundation` · **Base:** `main` at `86c35905cce7ebf97555fc236c7caed539eb33f7` (`v2.0.0`).

## Current state

- **VERIFIED:** static corporate site plus Node 24 / Express 5 gateway, SQLite, account auth, Invoice Studio, Email Signature Studio and TitanByte Meet source.
- **VERIFIED:** one public GitHub repository in the TitanByte org; branch `main`; five commits visible after unshallow fetch; no issues or pull requests returned by the connected account.
- **VERIFIED:** working tree was clean before this branch. Baseline `npm test --prefix invoice-studio`: 19 passed, 0 failed, 1 skipped (real media acceptance requires `MEET_TEST_LIVEKIT_URL`). `npm audit --omit=dev --prefix invoice-studio`: zero vulnerabilities.
- **VERIFIED:** package install on this host reports esbuild's postinstall script pending approval, but current build/test commands can be verified separately.
- **UNKNOWN:** public live deployment, hosting, actual DNS/mail records, production data, operational backups/restore, monitoring and product availability. Public site fetch returned HTTP 520 from this environment.

## Work completed on this branch

Added a read-only GitHub Actions workflow for pull requests and pushes to main: dependency install, Chromium setup, Meet build, existing test suite and production dependency audit. Workflow has read-only repository permission and actions pinned to verified release commits. It has not run on GitHub because the branch has not been pushed.

Added migrations `008-company-operations.sql` and `009-company-crm.sql`, opt-in enquiry intake with versioned notice acknowledgement, per-IP abuse throttle, honeypot, expiry purge and transactional notification outbox; role-gated staff enquiry list, status updates, assignments, notes and audit records; conversion to searchable CRM prospects with linked enquiries, editable profile/status, internal notes, audit trail and matching expiry; `/admin/` interface; and offline `npm run admin:role` assignment command. Intake is disabled unless explicit notice version and retention configuration are supplied. No SMTP delivery is connected. See [API_REFERENCE.md](API_REFERENCE.md).

## In progress / blocked

CRM prospect management now exists for converted enquiries, but standalone customers, associated documents/projects, communications and full CRM workflows are incomplete. Quote management remains unimplemented. Intake configuration must be approved before use with real visitors; staff accounts still need approved identities and role assignments. MFA, password reset, automated lifecycle for unassigned notification queue rows, quote/VAT/legal terms, SMTP provider configuration and sender/recipient details remain open. Hosting and production deployment remain unselected and explicitly gated.
