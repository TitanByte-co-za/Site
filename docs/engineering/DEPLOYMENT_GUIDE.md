# Deployment Preparation

This guide describes the current source configuration. The Afrihost SilverHome account uses `/home/titanbq3d9a2/public_html` for `titanbyte.co.za` and PHP 8.3 with PHP-FPM. No Node application manager appears in cPanel, and its Git clone could not contact GitHub to update. The account currently serves an older homepage. A static homepage review copy is at `https://titanbyte.co.za/preview-d2672e2/`; it is not an isolated full-site staging environment because its root-relative links and assets resolve against the live root. The existing document root remains unchanged. See the [Afrihost deployment assessment](AFRIHOST_DEPLOYMENT_ASSESSMENT.md) for account evidence and backend limitations.

## Runtime settings

- Node.js 24 is required. Install the locked dependencies with `npm ci --ignore-scripts --prefix invoice-studio`. Install a compatible Chromium browser for server-side PDF rendering with `npm exec --prefix invoice-studio -- playwright install chromium`, or set `CHROMIUM_PATH` to an installed browser executable. The Docker image installs Chromium and its system dependencies during the image build.
- Start with `npm start --prefix invoice-studio`; build the Meet browser bundle first with `npm run build:meet --prefix invoice-studio`.
- `HOST` defaults to `127.0.0.1`; `PORT` defaults to `8080`.
- `DATA_DIR` selects the persistent private SQLite directory. Keep it outside the static site root. On Linux, use a dedicated app-owned directory with mode `0700` and database files with mode `0600`; on Windows, use an ACL limited to the service account and designated operators. Include SQLite WAL state in operational backups.
- Set `NODE_ENV=production` only when serving HTTPS; the session cookie's `Secure` attribute depends on it.
- Set `TRUST_SINGLE_PROXY=1` only when exactly one trusted reverse proxy fronts the app. Rate limiting and origin checks require correct proxy configuration.
- `STUDIO_JOB_INTERVAL_MS` controls existing recurring work (default 60 seconds; `0` disables its worker).
- `SHUTDOWN_GRACE_MS` controls SIGTERM/SIGINT drain time (default 30 seconds; allowed range 1–300 seconds). Set the service/container stop timeout longer than this grace period; for Docker, use `docker stop --time 35 <container>` with the default setting.
- Online enquiry collection is off by default. Enable it only after review using `ENQUIRY_INTAKE_ENABLED=true`, `ENQUIRY_PRIVACY_NOTICE_VERSION=<approved-version>`, and `ENQUIRY_RETENTION_DAYS=<approved-1-to-3650-days>`. Define backup expiration separately.

API, health and Meet webhook responses include a server-generated `X-Request-Id`. The gateway emits one-line JSON request events to standard output with only that ID, a normalized method, response status and duration. It does not log paths, query strings, client addresses, account identity or request bodies. HTTP error events in the gateway, Meet, Signature and company quote-PDF paths include the same request ID. Background-job events may not be associated with a request. The application does not persist or rotate these logs; configure protected collection, retention and alerting through the selected host before relying on them operationally.

`GET /healthz` checks SQLite readiness. Before traffic, run migrations from the matching source version, confirm writable persistent storage, perform an encrypted SQLite backup and restore validation, verify SMTP/Cloudflare/hosting controls through their own approved procedures, and test account recovery and operational alerting. Staff enquiry SMTP delivery is implemented but gated; see [EMAIL_CONFIGURATION.md](EMAIL_CONFIGURATION.md). Pending outbox rows remain queued while the worker is disabled.

The Express gateway attaches CSP and related security headers when it serves the static pages. The checked-in `site/.htaccess` currently sets caching behavior and a 404 page only. If the selected host or CDN serves the static site directly, configure the needed security headers there and verify the actual staging responses before public traffic.

Follow the dedicated [Backup and Recovery](BACKUP_AND_RECOVERY.md) guide and [Invoice Studio OPERATIONS.md](../../invoice-studio/OPERATIONS.md) before any production rollout. Keep the current document root intact while preparing a review preview. Do not replace the live homepage, change Afrihost DNS/email, purchase services or enable production intake without the required approval and management/legal decisions.
