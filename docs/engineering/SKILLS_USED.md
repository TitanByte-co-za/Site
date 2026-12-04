# Skills and Specialist Workflows Used

**Reviewed:** 2026-12-04. Skills were discovered in the installed Codex skill catalog. This record distinguishes applied guidance from areas reviewed but not implemented.

| Skill/workflow | Use in this phase |
|---|---|
| Git Workflow and Versioning | Continued on `codex/production-readiness-foundation`; committed coherent local feature increments; no push or merge. |
| Test-Driven Development | Verified baseline and added integration coverage for migration preservation, SMTP stream generation/ambiguous delivery, and privacy request ownership/deduplication. |
| Security Review | Applied web application review guidance to authenticated routes, server-side validation, session and role boundaries, sensitive data handling, CSP and operational limits. A managed Standard scan was started; Daybreak access is not granted and protected results may be unavailable. |
| Security and Hardening | CI has `contents: read`; actions pinned to release commit SHAs; intake/mail default off; role boundaries and operational blockers documented. |
| API and Interface Design | Applied server-side validation and a documented JSON contract for the opt-in company enquiry and staff queue endpoints. |
| Accessibility Engineering / Frontend UI Engineering | Reviewed; no UI changed, preserving existing frontend pending requirements. |
| Database Migration Patterns | Added versioned SQLite migrations 008–012 for company operations through durable SMTP outbox states; tested that migration 012 preserves existing queued rows and foreign keys. |
| Documentation and ADRs | Maintained status, decisions, blockers, roadmap, security/test evidence, API, database, admin, privacy, email and deployment documentation. |
| Performance Optimization | Reviewed measurement-first workflow; no performance change claimed because no live baseline or bottleneck measurement was available. |
| Code Review and Quality / Source-Driven Development / Test-Driven Development / Security and Hardening | Re-reviewed the currency change across validation, integer formatting, PDF/browser surfaces and regression coverage; qualified public security-policy wording against the current security audit and checked that the test targets the visible claims. |
| Specialist tools | Read-only GitHub metadata; official GitHub Actions release refs; Nodemailer official SMTP/stream docs; Node/npm checks, tests and audit. No production, DNS, live mail, Cloudflare or deployment action. |

Cloudflare-specific skills are installed under the user skills directory, but Cloudflare account authorization remains pending and was not used for this repository phase.
