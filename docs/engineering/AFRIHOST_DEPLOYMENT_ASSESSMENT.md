# Afrihost Shared-Hosting Deployment Assessment

**Checked:** 2026-12-06  
**Repository:** `TitanByte-co-za/Site`  
**Verified source:** `origin/main` / `d2672e2af53b55afeaef6f3de788008692654a99` (the static site tree staged below is unchanged from `391874e7296a416f28bb7c3de77a091fe8619a58`)

## Current result

The latest pushed source is available on GitHub at `d2672e2af53b55afeaef6f3de788008692654a99`, matching `origin/main`. The `Verify` workflow passed on the preceding code commit `391874e7296a416f28bb7c3de77a091fe8619a58` (run 47592467748); the later docs-only commit has no workflow run. The public homepage responds with HTTP 200, but its heading and content do not match the pushed `site/index.html`. Public `GET /healthz` and `GET /api/session` both return 404, so the current production host is not serving the repository's Express backend at those routes.

The existing Afrihost homepage was left in place. A static copy of `site/` from code commit `391874e7296a416f28bb7c3de77a091fe8619a58` was extracted at `https://titanbyte.co.za/preview-d2672e2/`; the live root was not changed. Directories are 0755 and regular files are 0644, and the uploaded archive was moved outside `public_html`. This is a visual homepage review copy only: the source uses root-relative links and `/assets/...` paths, so navigation and assets resolve against the existing live root rather than staying within the preview. Backend APIs remain unavailable. No DNS, email, hosting plan or root files were changed.

## Account evidence

The signed-in cPanel account identifies the package as `SilverHome`, cPanel 138.0.36 with the Jupiter theme, Linux on an EL9 kernel, Apache 2.4.71 with PHP-FPM, and MariaDB 10.11.20. The account exposes Git, SSH access, Terminal, Cron Jobs, PHP management, and MariaDB tools. Its Tools list did not expose `Application Manager`, `Setup Node.js App`, or `Web Apps`.

The primary domain's document root is `/home/titanbq3d9a2/public_html`. MultiPHP Manager shows PHP 8.3 (ea-php83) with PHP-FPM for `titanbyte.co.za`; the system default is also PHP 8.3. The cPanel Git repository is `/home/titanbq3d9a2/repositories/Site`, points to `https://github.com/TitanByte-co-za/Site.git`, and checks out `main`. Its HEAD remains `fb267bca84b6827363a5cbc129377336fa61c208`, before the latest pushed commit. cPanel reported that Git deployment was unavailable because `.cpanel.yml` was missing; it had no recorded deployment information. An attempt to update this clone from remote failed with cPanel's message, "The system could not contact the remote repository." The verified document root has not been changed.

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
2. The isolated static copy is staged at `/home/titanbq3d9a2/public_html/preview-d2672e2/`. Use it only to review the copied homepage markup; its root-relative navigation and assets point at the current live root. The cPanel Git clone could not be refreshed, so this static copy came from the checked-out `site/` tree for verified code commit `391874e7296a416f28bb7c3de77a091fe8619a58` (the same static content as latest `origin/main`, `d2672e2...`).
3. Ask Afrihost to confirm in writing whether SilverHome permits customer Node.js 24 applications, Passenger or equivalent process management, persistent processes/restarts, SQLite file/WAL storage, Chromium dependencies, reverse-proxy bindings, and LiveKit media networking. The cPanel UI does not currently show these capabilities.
4. If the host does not support those requirements, choose between a separately scoped PHP/MariaDB backend port for explicitly selected features or leaving backend-dependent routes disabled on this plan. Do not imply that static-page deployment makes those APIs available.
5. Before any root cutover, run the complete account/API/PDF/mail/Meet smoke suite on the selected backend, verify backups and restore, and obtain explicit approval to replace the current homepage.

## Outstanding verification

- Make the preview self-contained (including root-relative links/assets) before using it as a full-site staging environment.
- Diagnose why cPanel Git cannot contact the GitHub remote; the cPanel clone remains at `fb267bca84b6827363a5cbc129377336fa61c208`.
- Obtain Afrihost's answer on Node/Passenger/Chromium/LiveKit support for SilverHome; the account UI alone cannot prove whether a shell `node` binary exists or whether persistent user processes are permitted.
- Keep all root deployment, DNS, email, purchase, and hosting-plan changes out of scope until separately approved.
