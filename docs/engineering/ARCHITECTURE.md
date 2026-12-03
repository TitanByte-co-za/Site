# Architecture

## Current source architecture (verified)

```text
Browser → Express 5 / Node 24 gateway
          ├─ static corporate HTML/CSS/JS
          ├─ account + profile + legal APIs
          ├─ company enquiries + role-gated CRM and quote-draft tools (new, opt-in)
          ├─ Invoice Studio workspace/reports/automation
          ├─ Email Signature Studio
          ├─ TitanByte Meet API/UI → external LiveKit SFU (optional)
          ├─ SQLite file at DATA_DIR (WAL)
          └─ Playwright/Chromium PDF generation
```

Corporate site and tools share an origin in the source. Company enquiry intake is disabled unless explicitly configured. SQLite, session state, in-process rate limits, the shared four-job scrypt admission limit and expiry scheduler assume one persistent gateway. README/docs describe Docker/HTTPS and Meet deployment examples; no production topology is verified.

The gateway issues a server-generated `X-Request-Id` for each response and writes a compact JSON log for API, health and Meet webhook requests. It records only the request ID, normalized method, response status and elapsed milliseconds; it omits URLs, query strings, client addresses, account identity and request bodies. These events go to standard output; persistent log storage, retention, aggregation and alerting depend on the selected host and remain unconfigured.

## Target direction (proposal, not approved)

Keep a modular monolith while requirements are clarified. Add a separate internal operations domain with deny-by-default roles and explicit ownership, sharing stable service/data boundaries with the existing account system only where justified. For multi-user operational CRM, evaluate managed PostgreSQL and a migration tool after hosting, concurrency, backup, residency and cost requirements are confirmed. Do not migrate existing tools or adopt Next.js/React/Redis/object storage by default.

```text
Public site/forms ──> application boundary ──> enquiry/CRM/quote domain
Staff browser ──────> authenticated admin API ──> RBAC + audit
Existing tools ────> existing account/workspace domain
All domains ───────> approved relational store + backup/monitoring
Outbound mail ────> configured server-side adapter (credentials external)
```

Hosting, database, mail and Cloudflare/AWS selection remain management decisions. Preserve Afrihost DNS and email until explicitly approved.
