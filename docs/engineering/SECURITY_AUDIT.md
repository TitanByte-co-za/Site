# Security Audit

**Scope:** manual source/config review and baseline package audit on 2026-12-02; no production access, dynamic penetration testing, external security scan or secret-history scan. Not a certification.

## Observed controls

Scrypt password hashing; random session IDs with stored SHA-256 digest; HttpOnly/SameSite Strict cookie; account/business-scoped workspace access; parameterized SQL and foreign-key constraints; JSON/origin checks; no-store API responses; PDF Chromium JavaScript disabled and network requests blocked; ignored `.env`, database, PEM/key files; Meet signed webhooks and documented private SFU ingress.

Company enquiry intake is disabled by default. When enabled, configuration requires a privacy notice version and bounded retention; requests require same-origin JSON, validation, acknowledgement, honeypot and process-local throttling. Records expire with cascaded notes/outbox; reversible enquiry archiving does not override expiry; prospect, quote and CRM project expiry follows the owning record. Staff APIs require session plus role; writes create audit events. Role changes are super-admin only and audited; suspension/session revocation is administrator-only and audited. Suspensions revoke sessions, block subsequent logins and cannot disable the last active super-admin. Technical staff see assigned enquiry data only, and management read-only sees aggregates only. Contact and staff pages have CSPs. Quote drafts leave currency/VAT/terms/approval unconfigured by default, use checked integer arithmetic and version snapshots; an audited staff-only review PDF is clearly marked internal and not an offer. There is no quote approval or customer-delivery route. Staff-only SMTP delivery uses complete server-side configuration, a transactional stateful outbox and a stream mock in tests; it remains off unless explicitly enabled. Worker error logs are restricted to validated short error codes rather than provider-supplied messages.

## Priority risks and unknowns

- Production HTTPS/proxy/firewall, secret storage/rotation, database filesystem protection, backups/restore, monitoring and incident readiness are unverified.
- The company role set, offline bootstrap, role-change audit, staff role screen and session revocation now exist. No MFA, general password reset/recovery or production bootstrap authorization exists. Meet admin remains separately scoped.
- Enquiry retention runs in-process and depends on scheduled startup/hourly purge; multiple application replicas, backup expiration and legal holds are not addressed. Production retention/privacy approval is still required.
- Cookie security and origin behavior depend on correct `NODE_ENV` and trusted proxy config.
- Auth, export and enquiry rate limits are process-local and do not coordinate across instances.
- No general password reset endpoint was identified.
- Staff SMTP delivery has no provider credentials or approved sender/recipient configured, and has not been verified against Afrihost. Ambiguous outcomes are held as `uncertain`; there is not yet a staff replay/reconciliation workflow.
- Secret scanning, external penetration testing and deployed-header verification have not been completed; the source/package review cannot establish production controls.
- Public website fetch returned HTTP 520 here; public response headers and live legal pages were not verified.

## Baseline evidence

`npm audit --prefix invoice-studio` returned zero vulnerabilities at review time. This is a point-in-time package audit, not a guarantee. A narrow high-confidence credential-pattern scan across 22 commits reachable from the current branch matched no private-key blocks or common cloud/API token formats. A purpose-built secret scanner was unavailable and the patterns are not exhaustive; this is not proof that no secrets exist. The managed Standard scan was launched, but had not progressed beyond threat-model setup at the latest status check; no scan findings are claimed. Keep enquiry intake and SMTP delivery disabled until management/legal review and operational controls are complete.
