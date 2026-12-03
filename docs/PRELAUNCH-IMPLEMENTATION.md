# TitanByte prelaunch implementation · 3 December 2026

## Website and keyword alignment

Nine dedicated services and six dedicated solutions use the same primary phrase in the canonical URL, title, description and visible H1. Each offer has a unique 300-character alphanumeric introduction. The nine service pages contain 90 original FAQ entries. Eight predecessor URLs respond with HTTP 301 and preserve query parameters. One Johannesburg service-area page and one automation-readiness guide add distinct content. The existing company overview is the central company reference. The software concepts on Products remain concepts. Available tools remain in their existing routes.

The home H1 now states software development and its geographic market. Existing layout, visual effects, legal flags and tool entry points remain in place. A social card uses the supplied TitanByte logo and site typography. The generated sitemap contains 31 public canonical URLs tested on the Node preview.

## Changes by area

- Created search authoring inputs, FAQ knowledge base, keyword map, competitor observations, audits and content reports in `docs/seo/`.
- Created `scripts/build-search.py`, `scripts/build-research.py`, `scripts/validate-search.py` and `scripts/check-prelaunch.py` for generation and verification.
- Created canonical route replacements for eight legacy URLs, two additional services, five additional solution routes, one service-area page and one guide. The relocated solution also has a new canonical route. Existing same-slug pages were expanded in place. See `docs/seo/service-page-inventory.csv` for the complete offer list.
- Updated `site/` marketing links, homepage and existing commercial pages, page metadata, sitemap and robots rules. Added `site/assets/titanbyte-social-card.png` and the sandbox enquiry and analytics scripts.
- Added `invoice-studio/revenue/`, migrations 008 and 009, protected admin routes, tests and an optional authenticated sandbox event receiver. Updated the shared gateway, static preview and Docker build context. The pre-existing marketing enquiry flow remains available.
- Created the read-only Search Console OAuth callback and provider, operations, compliance and testing notes. The master onboarding file was verified against its original SHA-256.

## Verified prelaunch

Raw HTTP and desktop, tablet and mobile checks passed for canonical markup, semantic headings and no-JavaScript content. The sandbox tested all 25 workflow IDs, persistent queues, retry and recovery, suppression, authenticated event replay, consented analytics deduplication and protected administration. Public tests use synthetic contacts. Communication jobs use simulated outcomes; no external mail, SMS, DM or payment was generated.

Research used 22 public competitor pages and produced 270 labelled keyword candidates. Search volumes, ranking data and private market metrics are unavailable. Baseline and after screenshots were saved separately. Local page-load test data and limitations are in the visual regression report. Field Core Web Vitals await public measurements.

## Open launch work

The public domain returned HTTP 520 and the Tools hostname failed TLS hostname validation. Fix origin and certificate issues before public crawl verification. Search Console account connection awaits a Google Desktop OAuth client and verified property. Sitemap submission, production deployment, GA4, provider adapters, live outbound messages, customer processing and actual indexing are pending.
