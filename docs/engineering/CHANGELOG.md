# Changelog

## Unreleased

### Added

- Allow only the exact synthetic enquiry fixture line on upstream `main` in the redacted Gitleaks history scan; confirm the workflow's command locally across 201 reachable commits.
- Restore the **New quote draft** button after cancelling its form; cover the cancel-and-reopen flow in the staff browser regression.
- Set the production gateway's Compose stop grace to 35 seconds and make the Meet source-policy check reject values that would truncate the default 30-second shutdown drain. Document the required override when operators increase `SHUTDOWN_GRACE_MS`.
- Record a fresh loopback LiveKit media acceptance run: all five Meet tests passed, including media between independent browsers; the temporary listener was stopped and port 7880 was closed.
- Audit stale SMTP outbox sends when recovering them as uncertain after interruption.
- Add a composite quote-status/date index; SQLite query plans verify covering dashboard aggregation and ordered filtered quote lists without temporary sorts.
- Allow more startup time for the Meet test backend in slower concurrent Linux test runs.

- Add a regression test that requires STARTTLS for configured SMTP submission and verifies implicit TLS mode.

- Count unarchived new, in-progress and waiting enquiries as dashboard actions; keep technical staff counts assigned-only and avoid reading global aggregates for that role.
- Recheck staff account activity transactionally after password verification before issuing a session, closing the suspension/login race.
- Add an operator restore command that validates a SQLite snapshot and creates `studio.sqlite` only in a new or empty private data directory; reject corrupt backups, symlink targets and overwrites.
- Restore through SQLite's online backup API so committed WAL transactions are included; validate required tables, contiguous migration history and schema structure against the recorded migrations.
- Harden backup publication by rejecting symlinked or multiply-linked database sources, rechecking source and destination identity and permissions, and publishing with no-overwrite semantics. Reject unsafe restore parents before creating the requested destination.
- Add a CI policy check for Meet Caddy/Compose ingress: public webhook denial, `forward_auth` before LiveKit, loopback gateway binding and no Docker port mappings. It does not validate deployed firewall rules.
- Limit Meet signaling authorization to 120 requests per source IP per minute in the single gateway process, with an integration check for excess requests.
- Charge each deliberate Signature official-export action once, retain idempotent same-request retries across Johannesburg midnight, include signature-pack spends in credit history and restart add-on credit cycles after a lapse, even on same-day reactivation.
- Add migration 018 with an account/request index for cross-day Signature retry lookup.
- Add migration 019 with unique Signature pack activation generations so reactivation on the same day starts a fresh pack cycle.
- Add a checksum-verified, fully redacted Gitleaks history scan to pull-request and main CI without granting write permissions or requiring an organization license.
- Add privacy-minimised JSON request diagnostics and a server-generated correlation ID for API, health and Meet webhook responses.
- Allow authorised staff to restore a saved quote snapshot into an unapproved draft while preserving prior versions and recording a new version and audit event.
- Add quote search by reference, title or customer and server-side status filtering to the staff dashboard.
- Add validated prospect/active/inactive filters to the searchable CRM list.
- Verify Meet join and token denial after the host daily allowance is exhausted; document the active-room sweep interval and possible delay.
- Add migration 017 with an expiry index for account sessions and purge expired sessions during scheduled maintenance.
- Add a role-gated, cursor-paginated quote history endpoint and dashboard view for immutable draft snapshots; keep history read-only and bounded to 20 versions per page.
- Add optional fixed discounts, currency, VAT rate and expiry to quote drafts; calculate the draft VAT base from the explicitly entered discount and keep authority and tax treatment unapproved.
- Document that direct Apache/CDN static hosting must supply and verify security headers because the checked-in `.htaccess` configures caching only.
- Point the CI container build at the tracked `invoice-studio/Dockerfile` with the repository root as context, and enforce both in the Docker-context check.
- Parse public company enquiry JSON with a 64 KB route-level cap before the general 12 MB API parser; verify oversized submissions return 413 without persistence.
- Emit `customer.converted` audit history only when the CRM customer row is first created, so repeated conversion requests do not create duplicate conversion events.
- Expand the API reference to cover account, Invoice Studio, Signature Studio, Meet and company operations routes, including authentication boundaries, product quotas and the unverified Meet signaling ingress controls.
- Reject backup destinations inside `DATA_DIR` before creating destination directories, including paths reached through symlink aliases; assert rejected paths leave no directories behind.
- Label the 35-test loopback LiveKit result as historical in project status and link its dated verification report beside the current test suite summary.
- Reject symbolic and hard links at `studio.sqlite` before opening or changing permissions, and verify on POSIX that the external target retains its mode.
- Drain HTTP requests, Meet streams, scheduled work and outbox delivery on SIGTERM/SIGINT before closing SQLite; force exit with a failure status if the configured shutdown grace expires.
- Throttle full-map Meet rate-limit cleanup scans so saturated-map high-cardinality traffic cannot trigger a synchronous full-map walk on every rejected key.
- Reuse bounded, cooldown-throttled rate-limit storage for account login and registration buckets; release an attempt when shared scrypt capacity rejects the operation.
- Apply the bounded rate-limit helper to Signature exports and public enquiry intake while preserving their per-user/IP quotas and windows.
- Use identity-bound reservation handles so a delayed authentication overload response cannot decrement a replacement IP window.
- Add an authentication-route integration test for the existing 15-request-per-IP, 10-minute quota.
- Add a Signature export route test for the existing 18-request-per-account, one-minute quota.
- Record automated mobile keyboard checks for the skip link, navigation toggle and primary contact controls; verify keyboard access to optional contact details, and record that screen-reader certification remains outstanding.
- Declare the account username and profile display-name inputs as text controls to match their autocomplete metadata, verified by rerunning the Pa11y account audit and the 26-route accessibility pass.
- Add a Playwright regression check for the account and contact name controls to keep their text type and autocomplete metadata aligned.
- Add a mobile keyboard regression test for the contact form skip link, disclosure and optional detail controls, including focus visibility and honeypot exclusion.
- Test SQLite online backup through app restart with synthetic password login, preserved session, role enforcement and enquiry retrieval; document the production recovery requirements still outstanding.
- Add ESLint 10 recommended correctness rules for first-party JavaScript and run lint in CI before syntax checks; remove unused declarations and preserve the original cause of screen-capture errors.
- Establish Prettier 3.10.1 formatting for application and static-site JavaScript, JSON, CSS and HTML, with generated output excluded and a CI format check.
- Declare repository text normalization for predictable Windows/Linux Git checkouts and mark the checked-in ZIP archive as binary.
- Update Playwright to 1.65.2, an upstream dependency-advisory bug-fix release, and verify the refreshed Chromium browser with the full suite.
- Add a dependency-free CI check for 1,800 internal page, asset and fragment references across the public HTML routes, including app routes served by Express.
- Apply and test anti-framing and unused-device permission headers on public static pages.
- Preserve route-specific CSP policies when public-site static files are served, with regression coverage for administrator and contact routes.
- Remove the incomplete Dockerfile-specific ignore override so Docker uses the root context rules for secrets, dependencies, test data and generated bundles.
- Check the Docker build-context exclusion contract in CI, including secret patterns and prevention of an overriding ignore file.
- Exclude the local `work/` scratch directory from Docker build context and guard the rule in CI.
- Apply a restrictive same-origin CSP to public static pages, hash-authorize their checked-in inline scripts, and test all public routes for browser policy violations.
- Add an explicit-destination SQLite online-backup CLI with integrity, foreign-key, public-root exclusion and private-permission checks, and cover success and failure paths with synthetic WAL tests.
- Extend the integration server readiness timeout to 10 seconds after a slow Windows startup exceeded the prior 4-second limit.
- Verify the authenticated account page in desktop/mobile Lighthouse runs: accessibility and best-practices score 100; document the expected SEO score for its `noindex` directive.
- Make the contact name and business-name inputs explicitly text-typed so their autocomplete tokens match valid text controls.
- Replace illustrative dashboard mockup headings with styled labels on five pages, keeping the document heading outline sequential.
- Use sequential H2 semantics for the services overview cards while retaining their existing visual size.
- Add a process-local cap of four concurrent scrypt jobs shared by account authentication and Meet password checks, with retryable overload responses and deterministic saturation/recovery coverage.
- Add Linux test-server teardown escalation after graceful termination fails, and verify the complete Ubuntu 24.04/WSL suite.
- Add browser controls and regression coverage for administrators to queue failed or explicitly acknowledged uncertain staff alerts for retry.
- Add administrator-only, audited notification retry queueing with explicit duplicate-risk acknowledgement for uncertain delivery.
- Add a source-based hosting comparison for the current Node/SQLite/Chromium workload, without selecting or provisioning a provider.
- Add least-privilege GitHub Actions verification workflow for PRs and pushes to `main`, with pinned action commits, Node 24, Chromium-based tests, Meet build and production dependency audit.
- Add configurable, disabled-by-default server enquiry intake, SQLite records and retention, notification outbox, staff roles, searchable/assignable enquiry queue, enquiry-to-CRM conversion, searchable prospect profiles, versioned quote drafts with checked calculations, admin staff role/session controls, page CSP, offline role bootstrap, and API documentation.
- Add a no-store SQLite health endpoint and documented environment/deployment gates.
- Add explicitly gated Nodemailer SMTP delivery for staff enquiry alerts, a durable outbox state machine and network-free stream-transport tests.
- Add an audited, network-isolated internal quote draft PDF, marked unapproved and not an offer, with no credit cost or customer-delivery route.
- Document the existing authenticated privacy request workflow, add account-isolation/deduplication tests, and create the staff administrator guide.
- Add audited staff account suspension/reactivation with session revocation and last-super-admin protection.
- Add audited CRM project metadata with inherited customer expiry and staff status controls.
- Show linked quote summaries in CRM customer profiles.
- Add reversible, audited enquiry archiving and an opt-in archived queue filter.
- Show bounded audited staff activity on CRM customer profiles.
- Add staff dashboard editing for validated CRM contact/company details and status.
- Record a dated legal-source currency check for later POPIA regulation updates, without asserting applicability or compliance.
- Add a dedicated SQLite backup and recovery procedure with explicit unverified production requirements.
- Run a redacted Gitleaks scan across Git history reachable from local refs; no findings were reported.
- Restrict staff suspension to role-bearing accounts and serialize the offline last-super-admin guard.
- Limit SMTP worker error logs to syntax-validated short codes, omitting provider error text.
- Tighten POSIX runtime data-directory/database modes and reclaim expired Meet rate-limit entries during map pressure and periodic sweeping.
- Assert the public Meet page sends its content security, content type, referrer and cache-control headers.
- Mark public legal and accessibility pages as unapproved drafts; remove unsupported claims that supplier particulars are already disclosed.
- Record the November 2026 official POPIA notice with its narrow scope and leave TitanByte applicability undecided.
- Check syntax across all first-party `.js` and `.mjs` files in the app and public site, rather than maintaining a partial file list.
- Verify visitor-supplied enquiry markup stays inert in the staff queue and converted CRM customer list.
- Run a redacted Gitleaks scan across reachable repository history; CI now repeats the scan for pull requests and main pushes.
- Complete the latest partial Standard security review with zero reportable source findings across six selected code/configuration surfaces; preserve production verification and broader repository review as follow-up.
- Document the public legal registration status, account-scoped acceptance records, accepted-document access, and privacy request endpoints in the API reference.
- Record current architecture, security baseline, test evidence, blockers and phased implementation roadmap under `docs/engineering/`.

### Not included

- Customer-facing CRM workflows, approved/customer-deliverable quotations, production SMTP activation, DNS/email changes or production deployment; management requirements remain open.
