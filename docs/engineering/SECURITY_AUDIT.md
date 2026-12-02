# Security Audit

**Scope:** manual source/config review, package audit, local Git-history secret scan and a completed Standard Codex Security source scan on 2026-12-03; no production access, dynamic penetration testing or deployed-header verification. The managed scan's coverage is partial and explicitly limited to reviewed security boundaries; it is not a line-by-line audit or certification.

## Observed controls

Scrypt password hashing; random session IDs with stored SHA-256 digest; HttpOnly/SameSite Strict cookie; account/business-scoped workspace access; parameterized SQL and foreign-key constraints; JSON/origin checks; no-store API responses; PDF Chromium JavaScript disabled and network requests blocked; ignored `.env`, database, PEM/key files; Meet signed webhooks and documented private SFU ingress.

The GitHub Actions workflow grants read-only repository contents and pins its actions to commits. CI and the Dockerfile install from the lockfile with npm lifecycle scripts disabled; the Dockerfile also disables scripts during production pruning. The esbuild platform binary is supplied as a locked optional dependency, and both CI and Dockerfile invoke Playwright's browser installation explicitly. The no-script install and esbuild execution were checked in an isolated local Windows directory. GitHub-hosted Ubuntu behavior remains unverified until CI runs there, and the Docker image was not built because Docker CLI is unavailable.

Company enquiry intake is disabled by default. When enabled, configuration requires a privacy notice version and bounded retention; requests require same-origin JSON, validation, acknowledgement, honeypot and process-local throttling. Records expire with cascaded notes/outbox; reversible enquiry archiving does not override expiry; prospect, quote and CRM project expiry follows the owning record. Staff APIs require session plus role; writes create audit events. Role changes are super-admin only and audited; suspension/session revocation is administrator-only and audited. Suspensions revoke sessions, block subsequent logins and cannot disable the last active super-admin. Technical staff see assigned enquiry data only, and management read-only sees aggregates only. Contact and staff pages have CSPs. Quote drafts leave currency/VAT/terms/approval unconfigured by default, use checked integer arithmetic and version snapshots; an audited staff-only review PDF is clearly marked internal and not an offer. There is no quote approval or customer-delivery route. Staff-only SMTP delivery uses complete server-side configuration, a transactional stateful outbox and a stream mock in tests; it remains off unless explicitly enabled. Worker error logs are restricted to validated short error codes rather than provider-supplied messages.

## Priority risks and unknowns

- Production HTTPS/proxy/firewall, secret storage/rotation, database filesystem protection, backups/restore, monitoring and incident readiness are unverified.
- The company role set, offline bootstrap, role-change audit, staff role screen and session revocation now exist. No MFA, general password reset/recovery or production bootstrap authorization exists. Meet admin remains separately scoped.
- Enquiry retention runs in-process and depends on scheduled startup/hourly purge; multiple application replicas, backup expiration and legal holds are not addressed. Production retention/privacy approval is still required.
- Cookie security and origin behavior depend on correct `NODE_ENV` and trusted proxy config.
- Auth, export and enquiry rate limits are process-local and do not coordinate across instances.
- No general password reset endpoint was identified.
- Staff SMTP delivery has no provider credentials or approved sender/recipient configured, and has not been verified against Afrihost. Ambiguous outcomes are held as `uncertain`; there is not yet a staff replay/reconciliation workflow.
- External penetration testing and deployed-header verification have not been completed; the source/package review cannot establish production controls.
- The LiveKit example uses host networking and a wildcard listener for TCP 7880. The deployment guide requires this internal HTTP/Twirp listener to be denied at the host and provider firewall, but actual rules are unavailable in the repository snapshot; verify that boundary before staging or production exposure.
- Public website fetch returned HTTP 520 here; public response headers and live legal pages were not verified.

## Baseline evidence

`npm audit --prefix invoice-studio` returned zero vulnerabilities on 2026-12-03; this is a point-in-time package audit, not a guarantee. Gitleaks 8.30.1 scanned Git history reachable from all local refs with its default rules and redacted reporting; 44 commits were reachable and zero findings were reported. Its Windows release archive was checked against the publisher's checksum. This result does not prove that no credentials exist, and does not assess remote refs absent from this checkout or untracked files. The local Standard Codex Security scan completed with zero reportable findings, partial source coverage and one deferred deployment check for TCP 7880 firewall exposure; its limitations are recorded in the saved scan report. Keep enquiry intake and SMTP delivery disabled until management/legal review and operational controls are complete.
