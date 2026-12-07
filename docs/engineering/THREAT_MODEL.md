# TitanByte Application Threat Model

**Assessment date:** 2026-12-07  
**Scope:** source architecture in this repository; production deployment assumptions are not independently verified.

## System and assets

The current source combines a static public site with a Node 24 / Express gateway. The gateway serves the account portal, Invoice Studio, Email Signature Studio and TitanByte Meet. SQLite stores accounts, sessions, product usage, company enquiries, CRM/quotes and meeting records. A separately hosted LiveKit SFU carries Meet media; Caddy routes public web traffic to the gateway and signaling to LiveKit through the gateway's signed authorization endpoint. Optional SMTP outbox delivery is disabled unless explicitly configured.

Assets to protect include account credentials and session tokens, customer contact/enquiry data, CRM and quote content, financial calculations and statuses, privacy requests, administrative permissions and audit history, SMTP credentials, Meet invitations and room state, and any files in operator-controlled backups.

## Actors and attacker capabilities

- Anonymous site visitors can submit public requests and supply arbitrary HTTP headers, paths, query parameters and bounded JSON bodies.
- Authenticated customers can modify their own profile and use account-facing product functionality; they may attempt identifier substitution or cross-account access.
- Staff roles can operate only the company functions granted server-side; administrators can perform more privileged actions and must be audited.
- Meet guests can request admission and interact with permitted room functions; malicious peers can send malformed, repeated or out-of-order requests.
- External network attackers can probe public web, signaling and media endpoints when those are exposed by deployment.
- Repository/dependency/build inputs can affect the shipped code; CI must preserve lockfile, checksum and restricted workflow-permission controls.
- Operators and hosting providers control runtime secrets, databases, DNS, firewalls, backups and production access.

This model does not assume that a request is trusted because it came from a browser, a user role supplied by a client, an unverified profile email, or a successful source-level check.

## Trust boundaries and principal flows

```mermaid
flowchart LR
  Visitor[Visitor or account browser] -->|HTTPS / JSON / cookies| Gateway[Express gateway]
  Gateway -->|parameterized queries| DB[(SQLite data directory)]
  Gateway -->|optional authenticated SMTP| Mail[SMTP provider]
  Browser -->|WebRTC media| SFU[LiveKit SFU]
  Browser -->|signaling request| Caddy[Caddy ingress]
  Caddy -->|forward_auth| Gateway
  Caddy -->|authorized signaling| SFU
  Operator[Operator] -->|restricted credentials and backups| Gateway
  CI[GitHub Actions and npm supply chain] -->|built source and dependencies| Gateway
```

| Boundary | Untrusted input or authority | Enforced controls in source | Residual verification |
|---|---|---|---|
| Browser to gateway | Request body, origin, cookie, IDs, host and query | Same-origin mutation checks, server-side session/role/resource checks, input bounds, CSP, request IDs without request data | Public edge limits, TLS, real browser/network behavior |
| Gateway to SQLite | User fields and concurrent requests | Parameterized statements, migrations, transactions, ownership checks, private POSIX directory/database modes, isolated backup/restore tests | Production filesystem, host-level backup policy and restore drill |
| Gateway to SMTP | Queued content and provider response | Disabled-by-default outbox, validated TLS configuration, retry state/audit, role-gated manual retry | Approved provider/recipient configuration, SPF/DKIM/DMARC and live delivery |
| Browser/Caddy to LiveKit | Signaling path, grants, media packets | Signed admission grants and Caddy `forward_auth` source policy; Meet APIs check membership/roles | Provider firewall, TURN relay, public ingress and rate controls |
| Build and dependency supply chain | Registry content, transitive packages, CI workflow | Lockfile install, scripts disabled during npm ci, pinned GitHub actions, read-only CI permission, dependency audit, Gitleaks, generated CycloneDX SBOM | Hosted CI execution, container registry, release provenance and image scanning |
| Operator to production | Secrets, administrative identities, data and deployment | Documented operator gates and role bootstrap procedures | Identity approval, least-privilege access, secret rotation, monitoring and incident ownership |

## Threats and current controls

- **Credential guessing and password-hash resource exhaustion:** bounded authentication request bodies, rate limits and a bounded scrypt work limiter are present; tests cover rate and capacity behavior. Production reverse-proxy controls remain external.
- **Cross-account access / privilege escalation:** session-derived identities, server-side role checks, ownership predicates and negative integration tests protect account, CRM and staff APIs. A complete independent authorization review remains outstanding.
- **Injection and stored XSS:** parameterized database access, output encoding, restrictive CSP and tests for hostile enquiry markup are present. New output paths require the same review.
- **Resource exhaustion through request bodies:** sensitive account/profile/logout/privacy and company mutation routes have 8 KB bounds; Invoice Studio and PDF routes authenticate before shared parsing. The shared limit is 64 KB, with 12 MB reserved for document writes and PDF exports. This bounds payload size but does not establish edge-level connection/concurrency protection or safe limits for all data shapes.
- **Meet signaling bypass:** checked-in Caddy places `forward_auth` before LiveKit proxying and CI checks route order and loopback gateway layout. Actual host/provider firewall rules are unverified.
- **Data loss or unauthorized disclosure:** SQLite access modes, backup command validation and synthetic restore tests exist; live encrypted/off-host backup and recovery objectives are not established.
- **Supply-chain compromise:** npm lockfile, action pinning, npm audit, checksum-verified Gitleaks and SBOM generation reduce risk; they do not prove the absence of malicious code or hosted-release provenance.
- **Privacy over-collection or unlawful processing:** enquiry intake and mail remain disabled without configuration; legal notices are marked as drafts. Retention/legal basis and operator contact remain management decisions.

## Security invariants

1. Identity and authority come from server-verified sessions and records, not request payloads.
2. Every customer-scoped read/write is bound to the authenticated account or authorized staff role.
3. Small unauthenticated JSON routes reject oversized bodies before the shared general parser.
4. Meet signaling reaches LiveKit only after the gateway authorizes a signed grant.
5. Optional intake and email delivery remain off until approved settings exist.
6. Database backups are treated as sensitive copies and restored only in an isolated validation context.

## Known gaps and review limits

- This is a source-based model, not a verified production data-flow or network diagram.
- No production service, firewall, SMTP endpoint, account recovery channel, payment provider, or customer dataset was accessed.
- Full OWASP ASVS Level 2 verification, complete API authorization review, host/provider hardening, container vulnerability scanning, and manual screen-reader testing remain outstanding.
- Repository-side security tooling did not expose a managed Codex Security scan runner in this session; review evidence is from source inspection, runtime regression tests, npm audit and Gitleaks. Do not describe this as an independent certification or exhaustive security audit.
