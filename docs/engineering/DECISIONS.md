# Technical Decisions Register

## ADR-001 — Keep current stack during discovery
**Status:** Proposed/accepted for this feature branch only · **Date:** 2026-12-02.

**Context:** Current source is static HTML/JS plus Node/Express/SQLite and already has user-facing tools. Hosting, scale, admin needs and production state are unknown.

**Decision:** Do not perform a framework rewrite or database migration as the first change. Add a local CI verification gate; preserve modular monolith and evaluate a separate company operations domain after requirements.

**Alternatives:** Immediate Next.js/TypeScript migration; immediate PostgreSQL/ORM migration; microservices. Rejected for now because evidence and requirements do not justify migration risk or operational cost.

**Consequences:** Less disruption and an objective test baseline; legacy JS/SQLite limits remain and must be revisited after measured concurrency/availability requirements. No production deploy.

## ADR-002 — Pin CI actions and grant read-only permissions
**Status:** Implemented in local feature branch, unverified on GitHub. Uses release commit SHAs for checkout v7.0.1 and setup-node v7.1.0. Workflow permission is `contents: read`.

## ADR-003 — Keep company intake disabled until policy is configured
**Status:** Implemented · **Date:** 2026-12-02.

**Context:** The company contact form previously launched a visitor's mail app. Durable server intake requires a reviewed privacy notice and a bounded retention period.

**Decision:** Use a same-origin SQLite intake path, but enable it only when an operator explicitly supplies `ENQUIRY_INTAKE_ENABLED=true`, a notice version, and retention days from 1 to 3650. Require notice acknowledgement and keep a mailto fallback when the feature is off.

**Consequences:** The site can accept and route data to staff only after management configures the policy. Local code does not claim that the generic notice checkbox is legal approval. The expiry job assumes one process and backups have their own retention requirements.

## ADR-004 — Quotes remain drafts until commercial policy is approved
**Status:** Implemented · **Date:** 2026-12-02.

**Context:** Company currency, VAT status/rate, price list, terms, numbering and approval authority are not verified.

**Decision:** Store editable, versioned quote drafts and calculate only entered values with integer arithmetic. Currency, VAT, terms and approval remain unset by default. An audited internal review PDF is allowed only with a clear not-an-offer watermark. There is no quote approval or customer-delivery route.

**Consequences:** Staff can prepare internal quote data and review a draft PDF without presenting it as an authorised offer. Management must approve commercial configuration before quote approval or customer delivery is built.
