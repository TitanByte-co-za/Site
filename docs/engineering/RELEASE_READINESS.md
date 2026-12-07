# Release Readiness

**Assessment date:** 2026-12-07  
**Candidate branch:** `codex/titanbyte-completion`  
**Base at task start:** `origin/main` / `4e209cc04ec48d4a6b88d3794e457c12ce528383`

## Local code gates

| Gate | State | Evidence |
|---|---|---|
| Locked dependency install | PASS | `npm ci --ignore-scripts --prefix invoice-studio` completed on Node 24.22.3. |
| Meet client build | PASS | `npm run --prefix invoice-studio build:meet`; bundle 613.3 KB. |
| Lint and format | PASS | ESLint: 79 files, 0 warnings/errors. Prettier passed. |
| Syntax and repository checks | PASS | 80 JavaScript files, 1,800 internal references across 28 pages, 24 Docker-context exclusions, Meet ingress source policy. |
| Full test suite | PASS WITH SKIP | Latest rerun after parser hardening: 85 total, 84 passed, 0 failed, 1 optional real-media test skipped because no LiveKit SFU was configured. |
| Pricing data unavailable fallback | PASS (local source) | Browser regression simulating HTTP 503 confirms a clear status message and contact link; no browser errors. Public `/api/plans` still returns 404, and this change has not been deployed. |
| Dependency audit | PASS | `npm audit`: 0 vulnerabilities. |
| Secret scan | PASS WITH SCOPE | Gitleaks 8.30.1, SHA-256 verified, redacted; 262 reachable commits and the current checkout scanned, no leaks. Unreachable Git objects and credentials outside the checkout are not covered. |
| Production image and runtime | PASS (isolated) | Image built with BuildKit session CA secret mount in a temporary Dockerfile. Non-root container startup passed; `/healthz` returned 200, Meet `/readyz` returned 503 without an SFU, and temporary container/volume were removed. The tracked Dockerfile grants copied application files read access while keeping `/data` owner-only. |
| Meet ingress readiness source | PASS (source scope) | Compose healthcheck, Caddy active health check, Caddy startup dependency, deploy/rollback wait behavior and Caddyfile validation passed. This does not verify real host/provider firewall or public request routing. |
| Hosted CI / branch protection | PARTIAL | GitHub reports four successful Actions runs on `main`, latest for `4e209cc`, and no open PR. This implementation branch has no hosted run yet. The branch-protection API returned HTTP 403, so required checks/settings remain unverified; confirm with an authorized owner. |

## Security review state

Request-parsing review found additional avoidable work before authentication. Small sensitive routes now use 8 KB bounds, protected Invoice Studio/PDF requests authenticate before shared parsing, ordinary API writes default to 64 KB, and the 12 MB parser is reserved for document writes and PDF exports. Focused regressions pass; see [Security Audit](SECURITY_AUDIT.md) and [Threat Model](THREAT_MODEL.md). The Meet source health gate was also tightened, with an isolated no-SFU negative readiness check. These scoped reviews do not establish zero unresolved application vulnerabilities.

## Production blockers

- Public homepages and `/tools/` return HTTP 200, but apex `/healthz`, `/api/session`, and `/api/meet/health` return HTTP 404; the Node gateway/API routes are not exposed on the current public origin. Hosting support, deployed application version and API routing must be resolved before release.
- Follow-up safe GET checks also found `/api/plans`, `/api/company/enquiries/config`, `/api/legal/registration` and `/admin/` return 404. The local pricing fallback is not yet present on the live static site.
- Live firewall rules, Meet public signaling path and TURN relay have not been tested from the real provider network.
- Production SMTP, account enrollment/recovery, operator identities, backups/restore, retention, monitoring and incident ownership need authorized operators.
- Business registration, legal text, VAT status, prices, signatories, data processing choices, product ownership and customer claims need verified founder/legal input.
- No external production or payment operation was performed in this task.

## Release decision

**Not ready for release to `main` or production.** The local code gate and isolated container check have passing evidence, but the broad completion directive is not complete, hosted CI/protection is unverified, and deployment/business blockers remain. Continue on the implementation branch and update this record when evidence changes.
