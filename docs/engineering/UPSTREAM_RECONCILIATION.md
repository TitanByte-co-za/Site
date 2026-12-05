# Upstream Reconciliation Review

**Checked:** 2026-12-06 · **Feature branch:** `codex/production-readiness-foundation` at `15a906e` · **Upstream:** locally cached `origin/main` at `fb267bc` · **Common base:** `86c3590`

This is a read-only review record. No merge or branch integration was performed. A fresh `git merge-tree --write-tree origin/main HEAD` preview at `15a906e` found 47 content conflicts: 14 under `invoice-studio/` and 33 under `site/` (26 HTML pages and 7 other files). Of 55 paths changed on both sides, eight are eligible for automatic merge. The feature branch is 246 commits ahead of the common base; `origin/main` is five commits ahead. These counts describe the locally cached refs; no remote fetch occurred after the comparison. Refresh before integration.

The five upstream commits refresh Version 3, enquiry and partner content, the partner journal, About/Character Studio, and mobile navigation. The overlaps combine substantial independent work, so resolve them by behavior and content rather than choosing one whole side. The feature branch adds extensive account, quote, billing, CRM, security and operations work; upstream includes new public-facing content and premium character experiences.

## Site pages and assets

- Adopt upstream navigation, cache-busting, mobile styling, canonical service routes and moved-page redirects where they match current assets. Carry local account privacy-request controls, dynamic pricing, form IDs/field names/status hooks, and consent or disabled-intake behavior into the refreshed page shell.
- Keep the local draft-for-review notice and substantive qualifications on privacy, terms, cookies and security pages. Retain the explicit limit that Meet transport encryption is not end-to-end encryption. Do not restore claims about an operational incident channel, evidence intake, response ownership or policy schedule until verified.
- The upstream About page names founders and presents staff/project material. Confirm company/legal description, roles, project evidence and image/testimonial rights before publishing those claims. Do not select between `enquiries@titanbyte.co.za` and `sha-lai@titanbyte.co.za` without an owner decision.
- Upstream redirects legacy service URLs to canonical pages. Retarget internal links to the canonical routes and preserve the redirects; move local service copy only after review. Keep plan display driven by the current plan data module rather than replacing it with fixed claims.
- When adopting Character Studio markup or premium identity assets, carry its matching profile/API and asset dependencies. Preserve public-page CSP and account privacy boundaries; verify guest and signed-in flows.
- The upstream `app.js` removes the local generic enquiry-form handler because upstream contact HTML loads a new API-backed enquiry module. Do not remove the local contact validation, mailto/download flow, disabled-intake behavior or status hooks unless migrating the page, consent, privacy notice, idempotency and server route together. The new route accepts personal information and has sandbox/live-delivery behavior that must stay explicitly configured.
- The upstream account module expects matching Character Studio markup, styles, profile support and `/api/character.svg`. Keep existing account authentication/session behavior, and make server-side subscription entitlement the authority for premium avatar fields; UI locking alone is insufficient.
- Upstream plan changes remove the public pricing-page bundle selector while retaining workspace subscription selection. Keep plan descriptions and price data aligned with `studio-plans.mjs`; carry `bundle-options.mjs` changes and styles only where the workspace still uses them. Character option lists, the profile API and premium-field validation must move together, including safe handling of the existing neutral profile value.
- Partner carousel and showcase styling depends on the matching markup, media assets and script versions. Preserve reduced-motion behavior, keyboard focus treatment and current accessibility fixes while carrying over upstream visual changes.

## Invoice Studio and Meet

- Preserve the local `server.mjs` middleware order and protections: the 64 KB public enquiry parser before the general parser, origin and JSON guards, correlation logging, CSP, private data-directory setup, company operations/mail, auth/session controls, and graceful shutdown. Add upstream raw-body webhook handling and route installers in deliberate positions; do not replace the file wholesale.
- Port premium character fields and entitlement filtering through the profile API. Preserve account ownership and validation. Wire profile changes to active Meet rooms while keeping `meetLifecycle.close()` and its draining behavior.
- Meet may adopt upstream character display and avatar features only from server-normalized identity data. Never accept guest-supplied premium status or avatar identity. Keep local CSRF/fetch-metadata checks, private cookies, no-store responses, signaling authorization and rate limits, webhook validation, room cleanup and task draining.
- Stale-room cleanup now has a tested `media.exists()` adapter backed by a room-name-filtered LiveKit query. Preserve this implementation and its regression when reconciling `config.mjs` and `routes.mjs`.
- Keep the local workspace billing, payment, reports, reminders and recurring flows; merge upstream theme synchronization and plan comparison as additive UI behavior. Keep Signature official-export credit and idempotency behavior while applying any safe premium-name display updates.
- Preserve database migrations and route/schema dependencies added on the feature branch. Do not copy upstream source files over the local branch as a whole.
- The upstream `automation.mjs` change exports `deliveryConfig()`. Carry that small API addition without replacing the local reminder, recurring-job, SMTP and outbox behavior.

## Review gates for an approved integration

After owner authorization and before any PR, resolve this on an isolated integration branch and review the complete diff. Run the workspace's full test suite, lint, syntax and formatting checks, site-link, Docker-context and Meet-ingress gates, dependency audit and secret-history scan. Add focused coverage for profile entitlement and Meet identity refresh, webhook raw-signature verification, enquiry/partner flows, canonical redirects, workspace theme/plan selection and Signature credit behavior. Re-run browser and loopback media acceptance where available. A green local result does not prove GitHub-hosted CI, a Docker image build, public firewall rules, deployment behavior or legal approval.

Current release blockers remain in [BLOCKERS.md](BLOCKERS.md). The checked `main` branch has no required status checks and no workflow runs; repository settings and branch integration remain owner decisions.
