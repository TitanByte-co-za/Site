# Skills and Specialist Workflows Used

**Reviewed:** 2026-12-02. Skills were discovered in the installed Codex skill catalog. This record distinguishes applied guidance from areas reviewed but not implemented.

| Skill/workflow | Use in this phase |
|---|---|
| Git Workflow and Versioning | Created local `codex/production-readiness-foundation` branch from clean `main`; no commit or push. |
| Test-Driven Development | Established baseline with repository's existing test command before changes; no application behavior changed in this phase. |
| Security and Hardening | CI has `contents: read`; actions pinned to release commit SHAs; documented security controls and management gates before collecting personal data. |
| API and Interface Design | Applied server-side validation and a documented JSON contract for the opt-in company enquiry and staff queue endpoints. |
| Accessibility Engineering / Frontend UI Engineering | Reviewed; no UI changed, preserving existing frontend pending requirements. |
| Database Migration Patterns | Added one versioned SQLite migration for company roles, enquiry records, staff notes, notification outbox and audit events; intake stays disabled without explicit privacy/retention config. |
| Documentation and ADRs | Added current architecture, decision record, blockers, roadmap, status and test evidence. |
| Performance Optimization | Reviewed measurement-first workflow; no performance change claimed because no live baseline or bottleneck measurement was available. |
| Specialist tools | Read-only GitHub metadata; official GitHub Actions release refs; Node/npm tests and audit. No production, DNS, mail, Cloudflare or deployment action. |

Cloudflare-specific skills are installed under the user skills directory, but Cloudflare account authorization remains pending and was not used for this repository phase.
