# Test Report

**Date:** 2026-12-03 · **Branch:** `codex/production-readiness-foundation` · **Runtime:** Node v24.19.0, npm 11.17.0, Windows.

- `npm ci --prefix invoice-studio`: completed; 91 packages added. npm reported zero vulnerabilities and warned that the `esbuild@0.28.2` install script is pending approval in this environment.
- `npm run build:meet --prefix invoice-studio`: passed; generated a 613.3 KB Meet browser bundle.
- `npm test --prefix invoice-studio`: 27 tests, 26 passed, 0 failed, 1 skipped. Company workflow coverage includes disabled-by-default intake, privacy request ownership/deduplication, privacy acknowledgement, reference/outbox/persistence, preservation of queued outbox records across migration 012, audited reversible enquiry archive/restore and role denial, network-free SMTP message rendering and simulated ambiguous delivery, RBAC including denied read-only project writes, assigned-only records, customer detail editing, notes, linked quote summaries and audited activity, project creation/edit/status audits and inherited project expiry, session revocation, staff suspension/reactivation and last-super-admin protection, role changes, quote math/versioning and an internal-only PDF template plus browser download check. The browser journey follows public contact form through enquiry archive/restore, CRM detail editing, project/quote/activity visibility, project editing/status update and quote editing, then suspends/reactivates staff, downloads a draft PDF without spending credits, and checks the 390px viewport. Skipped: real self-hosted media between independent browsers; requires `MEET_TEST_LIVEKIT_URL`.
- `npm audit --prefix invoice-studio`: zero vulnerabilities on 2026-12-03, including development dependencies.
- `npm run check --prefix invoice-studio`: passed syntax checks for server and changed JavaScript entry points.
- Workflow execution: not run on GitHub because feature branch has not been pushed. GitHub's Ubuntu Chromium setup is not verified in CI.
- Live site, production deployment, real SMTP delivery, legal approval, complete CRM/quote lifecycle and real operational admin accounts: not tested or not implemented.

Do not interpret the skipped media test or these source checks as Meet or company-platform production acceptance. Existing browser tests cover Invoice Studio; the enquiry conversion and quote draft journey has browser automation coverage, while staff role controls do not yet have browser-level coverage.
