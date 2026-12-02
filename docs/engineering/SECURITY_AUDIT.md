# Security Audit

**Scope:** manual source/config review and baseline package audit on 2026-12-02; no production access, dynamic penetration testing, external security scan or secret-history scan. Not a certification.

## Observed controls

Scrypt password hashing; random session IDs with stored SHA-256 digest; HttpOnly/SameSite Strict cookie; account/business-scoped workspace access; parameterized SQL and foreign-key constraints; JSON/origin checks; no-store API responses; PDF Chromium JavaScript disabled and network requests blocked; ignored `.env`, database, PEM/key files; Meet signed webhooks and documented private SFU ingress.

Company enquiry intake is disabled by default. When explicitly enabled, configuration requires a privacy notice version and bounded retention days; requests require same-origin JSON, validated fields, acknowledgement, honeypot and a process-local IP throttle. Enquiries create a reference plus a minimal notification outbox row transactionally and expire with cascaded notes/outbox. Converting to a CRM prospect preserves that expiry. Staff APIs require session plus database role; updates write audit events. Role bootstrap is an offline local database command. The outbox currently has no sender.

## Priority risks and unknowns

- Production HTTPS/proxy/firewall, secret storage/rotation, database filesystem protection, backups/restore, monitoring and incident readiness are unverified.
- The company role set and offline bootstrap now exist, but no MFA, general password reset/recovery, session revocation UI, role change audit workflow or production bootstrap authorization exists. Meet admin remains separately scoped.
- Enquiry retention runs in-process and depends on scheduled startup/hourly purge; multiple application replicas, backup expiration and legal holds are not addressed. Production retention/privacy approval is still required.
- Cookie security and origin behavior depend on correct `NODE_ENV` and trusted proxy config.
- Auth/export rate limits are process-local and do not coordinate across instances.
- No general password reset endpoint was identified.
- Public website fetch returned HTTP 520 here; public response headers and live legal pages were not verified.

## Baseline evidence

`npm audit --omit=dev --prefix invoice-studio` returned zero vulnerabilities at review time. This is a point-in-time package audit, not a guarantee. Tests: 21 pass, 1 media test skipped. Keep enquiry intake disabled in production until management/legal review and operational controls are complete.
