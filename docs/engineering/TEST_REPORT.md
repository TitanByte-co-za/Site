# Test Report

**Date:** 2026-12-02 · **Branch:** `codex/production-readiness-foundation` · **Runtime:** Node v24.19.0, npm 11.17.0, Windows.

- `npm ci --prefix invoice-studio`: completed; 91 packages added. npm reported zero vulnerabilities and warned that the `esbuild@0.28.2` install script is pending approval in this environment.
- `npm run build:meet --prefix invoice-studio`: passed; generated a 613.3 KB Meet browser bundle.
- `npm test --prefix invoice-studio`: 22 tests, 21 passed, 0 failed, 1 skipped. New company enquiries coverage includes disabled-by-default configuration, privacy acknowledgement, durable storage, outbox creation, staff authorization, status update, internal notes and audit record. Skipped: real self-hosted media between independent browsers; requires `MEET_TEST_LIVEKIT_URL`.
- `npm audit --omit=dev --prefix invoice-studio`: zero vulnerabilities at time of run.
- `node --check` for company operations, role bootstrap, admin/account/app scripts: passed.
- Workflow execution: not run on GitHub because feature branch has not been pushed. GitHub's Ubuntu Chromium setup is not verified in CI.
- Live site, production deployment, SMTP delivery, legal approval, full CRM/quotes, and real operational admin accounts: not tested or not implemented.

Do not interpret the skipped media test or these source checks as Meet or company-platform production acceptance. Existing browser tests cover Invoice Studio; the new staff page has backend integration coverage but no browser automation coverage yet.
