# Afrihost Shared-Hosting Deployment Assessment

**Checked:** 2026-12-06  
**Repository:** `TitanByte-co-za/Site`  
**Verified source:** `origin/main` / `5f4f3205877dc43ba0845495e6cd7fa2a145b136`

## Current result

The latest pushed source is available on GitHub and its `Verify` workflow passed. The public homepage responds with HTTP 200, but its heading and content do not match the pushed `site/index.html`. Public `GET /healthz` and `GET /api/session` both return 404, so the current production host is not serving the repository's Express backend at those routes.

The existing Afrihost homepage was left in place. No DNS, email, hosting plan or live files were changed during this assessment.

## Account evidence

The signed-in cPanel account identifies the package as `SilverHome`, cPanel 138.0.36 with the Jupiter theme, Linux on an EL9 kernel, Apache 2.4.71 with PHP-FPM, and MariaDB 10.11.20. The account exposes Git, SSH access, Terminal, Cron Jobs, PHP management, and MariaDB tools. Its Tools list did not expose `Application Manager`, `Setup Node.js App`, or `Web Apps`.

The cPanel Git repository is `/home/titanbq3d9a2/repositories/Site`, points to `https://github.com/TitanByte-co-za/Site.git`, and checks out `main`. When inspected, its HEAD was `fb267bca84b6827363a5cbc129377336fa61c208`, before the latest pushed commit. cPanel reported that Git deployment was unavailable because `.cpanel.yml` was missing; it had no recorded deployment information. The repository has not yet been updated from remote. The cPanel session expired before the PHP version and document root could be confirmed.

## Runtime compatibility

The backend cannot run unchanged based on the features visible in this account. The current application requires Node.js 24+, Express, Node's synchronous SQLite API, persistent SQLite/WAL storage, and Playwright with Chromium for PDF exports. The Meet service also requires a separately running LiveKit media server. The account does not expose a Node application manager, and its available cPanel deployment screen cannot deploy without a repository `.cpanel.yml`.

Afrihost's published Linux-hosting guidance describes PHP/Perl, CGI and cron as available software options, warns that processor-intensive scripts may be disallowed, and points to dedicated or colocated hosting for full server control. cPanel's Node application instructions require provider-installed Passenger/Node support. The account-specific tool list does not show that support. Node 24, persistent Express processes, Chromium/system libraries, and LiveKit networking are therefore unverified and must not be assumed available on SilverHome.

MariaDB is present, but it is not a drop-in replacement for the app's SQLite implementation. The application uses SQLite-specific migrations, transactions, WAL behavior, triggers, indexes and synchronous queries. A PHP/MariaDB backend would require a substantial port and its own regression coverage.

## Feature impact on this plan

Apache can serve the static HTML, CSS, JavaScript and image assets. These pages can be staged separately while preserving the existing document root.

The following backend features are unavailable on the current live host, as verified by the 404 responses or because their required services are absent:

- Account registration, sign-in, session refresh, profile updates and account-wide sign-out.
- Workspace, invoice, catalogue, quote, credits, payment ledger and reporting APIs.
- Company enquiries, CRM, staff administration, quote review, audit history and email-outbox APIs.
- Signature Studio account, export, credit and history APIs.
- Server-rendered invoice and quote PDFs that currently use Playwright/Chromium.
- Meeting authorization, signaling, webhooks and real-time media backed by LiveKit.
- Health/readiness endpoint `/healthz`.

SMTP settings and deliverability were not verified. The browser-based real LiveKit acceptance test is also not a substitute for a production media host.

## Safe route to a reviewable release

1. Keep the current homepage and document root unchanged.
2. After the cPanel user signs back in, verify the document root and confirm a unique preview path does not already contain user files. Deploy only the static `site/` tree to that preview path; do not copy over the root.
3. Ask Afrihost to confirm in writing whether SilverHome permits customer Node.js 24 applications, Passenger or equivalent process management, persistent processes/restarts, SQLite file/WAL storage, Chromium dependencies, reverse-proxy bindings, and LiveKit media networking. The cPanel UI does not currently show these capabilities.
4. If the host does not support those requirements, choose between a separately scoped PHP/MariaDB backend port for explicitly selected features or leaving backend-dependent routes disabled on this plan. Do not imply that static-page deployment makes those APIs available.
5. Before any root cutover, run the complete account/API/PDF/mail/Meet smoke suite on the selected backend, verify backups and restore, and obtain explicit approval to replace the current homepage.

## Outstanding verification

- Re-authenticate to cPanel, then verify the active document root, current PHP version/extensions, and whether account-level Node/Passenger tools remain unavailable.
- Update the cPanel repository from remote and confirm it reaches `5f4f3205877dc43ba0845495e6cd7fa2a145b136` before preparing a preview deployment.
- Obtain Afrihost's answer on Node/Passenger/Chromium/LiveKit support for SilverHome; the account UI alone cannot prove whether a shell `node` binary exists or whether persistent user processes are permitted.
- Keep all root deployment, DNS, email, purchase, and hosting-plan changes out of scope until separately approved.
