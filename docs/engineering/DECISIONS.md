# Technical Decisions Register

## ADR-001 — Keep current stack during discovery
**Status:** Proposed/accepted for this feature branch only · **Date:** 2026-12-02.

**Context:** Current source is static HTML/JS plus Node/Express/SQLite and already has user-facing tools. Hosting, scale, admin needs and production state are unknown.

**Decision:** Do not perform a framework rewrite or database migration as the first change. Add a local CI verification gate; preserve modular monolith and evaluate a separate company operations domain after requirements.

**Alternatives:** Immediate Next.js/TypeScript migration; immediate PostgreSQL/ORM migration; microservices. Rejected for now because evidence and requirements do not justify migration risk or operational cost.

**Consequences:** Less disruption and an objective test baseline; legacy JS/SQLite limits remain and must be revisited after measured concurrency/availability requirements. No production deploy.

## ADR-002 — Pin CI actions and grant read-only permissions
**Status:** Implemented in local feature branch, unverified on GitHub. Uses release commit SHAs for checkout v7.0.1 and setup-node v7.1.0. Workflow permission is `contents: read`.
