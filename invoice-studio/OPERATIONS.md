# Invoice Studio operations

## Run locally

Use Node.js 24 or newer. From the Invoice Studio directory, run `npm ci --ignore-scripts` and `npm start`. Open `http://127.0.0.1:8080/tools/`. The double-click `START_TITANBYTE.bat` launcher checks the Node major version, installs dependencies if missing, rebuilds the Meet bundle, checks that port 8080 is available, starts the server in a separate window, waits for `/healthz`, then opens the main site and Studio. Keep its server window open while using TitanByte; close it to stop the server. On Windows the server uses installed Google Chrome when available. For other environments run `npx playwright install chromium` or set `CHROMIUM_PATH`. Automated verification uses an isolated SQLite database and Playwright.

| Setting                                                      | Behaviour                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `HOST` / `PORT`                                              | HTTP listener. Defaults to `127.0.0.1:8080`.                                                                                                                                                                                                                                                                                                                                                                                                            |
| `DATA_DIR`                                                   | Private writable directory for the SQLite database and WAL files. Defaults to `invoice-studio/data`. On Linux, use a dedicated app-owned directory with mode `0700` (and database files `0600`); on Windows, use an ACL limited to the service account and designated operators. `studio.sqlite` must be a regular file with one link; startup rejects symbolic links and files with additional hard links before opening or changing file permissions. |
| `NODE_ENV=production`                                        | Enables secure session cookies and the HTTPS origin check.                                                                                                                                                                                                                                                                                                                                                                                              |
| `CHROMIUM_PATH` / `PLAYWRIGHT_BROWSERS_PATH`                 | Use an installed executable or set the Playwright browser directory.                                                                                                                                                                                                                                                                                                                                                                                    |
| `STUDIO_JOB_INTERVAL_MS`                                     | Run due work and expired-session cleanup every 60,000 milliseconds by default. Use 0 to disable background processing in a test or web-only process. Minimum enabled interval is 1,000 milliseconds.                                                                                                                                                                                                                                                    |
| `SHUTDOWN_GRACE_MS`                                          | Graceful SIGTERM/SIGINT shutdown deadline. Defaults to 30,000 ms; accepted range is 1,000–300,000 ms. Requests and tracked background work drain before SQLite closes; a missed deadline force exits with status 1. Production Compose sets a 35-second stop grace for the default. If you increase `SHUTDOWN_GRACE_MS`, also increase Compose `stop_grace_period` and the host/orchestrator stop timeout beyond the configured drain value.            |
| `STUDIO_PUBLIC_URL`                                          | Public HTTPS origin for secure invoice links.                                                                                                                                                                                                                                                                                                                                                                                                           |
| `STUDIO_MAIL_URL` / `STUDIO_MAIL_TOKEN` / `STUDIO_MAIL_FROM` | HTTPS delivery adapter endpoint, bearer secret and authorised sender. All three are required with the public origin.                                                                                                                                                                                                                                                                                                                                    |

Each account receives exactly one daily credit. The previous configurable `DAILY_CREDITS` value has been replaced by the shared subscription plan matrix.

## Deploy

Build from the project root with `docker build -f invoice-studio/Dockerfile -t titanbyte-studio .`. Mount a persistent private volume at `/data`, expose the Node service through an HTTPS reverse proxy and preserve the public Host header. The scheduler requires an always-on Node process and write access to the same database as the application. Start with one instance and a local disk or block volume that supports SQLite WAL locking. A static site host can preview the marketing pages. The tool and account APIs require the Node service.

Run the tests with `npm test` and check dependencies with `npm audit --omit=dev`. Check the production hostname, TLS, secure cookies, public pricing, sign-in, a PDF export and the scheduler on staging before opening the deployment to customers.

## Subscriptions, records and email

`plans.mjs` is the source of truth for server checks, Studio plan details and public prices. Without a subscription record, a new or existing user receives Free. Paid workspace features can be activated after the operator verifies payment through an approved process. Run the following inside the Studio directory with the correct private data directory configured.

```text
node billing-admin.mjs USERNAME pro month YYYY-MM-DD [YYYY-MM-DD]
node billing-admin.mjs USERNAME elite year YYYY-MM-DD [YYYY-MM-DD]
node billing-admin.mjs USERNAME free
```

Use the actual paid period dates. Keep the original start date when extending an existing allowance cycle. Paid access expires at the beginning of the end date in Johannesburg. Changing the date anchor can start a new monthly allocation. There is no self-serve checkout, automatic charge, payment-provider webhook, refund or bank reconciliation. Pay only through a TitanByte-approved process. Manual payment records in an invoice workspace do not verify that a bank transaction occurred.

Recurring issue commits the issued invoice, usage and execution result together. Opening a saved document is free. A separate PDF export uses another credit. Manual PDFs are rendered in memory and a transaction re-checks the current entitlement and debits the available daily or monthly balance before sending the file. A failed render consumes nothing. A completed export is charged once even if the client disconnects while receiving it. Due schedules run in bounded batches. A failed schedule stays available to review and resume. If the server is offline when a reminder date passes, the manual reminder can be used after recovery.

The email adapter must accept a JSON POST with `from`, `to`, `subject`, `text`, bearer authentication and an `Idempotency-Key` header. Return 2xx only after accepting the message and implement deduplication on the key. A timeout can leave the result uncertain and requires operator review before another send. Provider acceptance is not mailbox delivery. Configure SPF/DKIM and align sender identity before sending live mail. Customer reminders check active account entitlement, business availability, customer preferences and payable balance. Delivery checks the balance again before contacting the provider. A message already handed to a provider cannot be withdrawn. The secure invoice link is a bearer credential and expires at the start of day after its 14-day access window. Redact the token path from proxy and hosting logs.

## Back up and recover

Before deployment, create an encrypted, access-restricted backup of the SQLite database. Use the repository's Node.js online-backup command with an explicit private destination, or stop the service and make a consistent backup of the volume. Copying only `studio.sqlite` while the service is running can miss changes in the WAL. The SQL below illustrates the online backup and validation using the SQLite CLI. Name the backup file in an access-controlled directory.

```sh
DATA_DIR=/data npm run backup:db -- /private-backups/titanbyte
```

The command verifies SQLite integrity and foreign keys before publishing the uniquely named file. It refuses destinations inside `DATA_DIR` or either public web root and requires owner-only permissions on POSIX. It does not encrypt, upload or expire backups; encrypt and transfer the file only under an approved storage and retention process. On Windows, restrict the destination with filesystem ACLs.

To restore a verified snapshot, stop all writers, keep an incident copy of the existing database, and restore to a new or empty private data directory:

```sh
npm run restore:db -- /private-backups/titanbyte-2026-12-03.sqlite /private/recovery-data
```

The restore command uses SQLite's online backup API so committed WAL transactions are included. It validates integrity, foreign keys, required account tables, a contiguous prefix of known TitanByte migrations, and the table, column, index and trigger structure expected from that migration prefix before and after the snapshot. It refuses non-empty directories and public web roots, then atomically creates `studio.sqlite` with private POSIX permissions. It does not replace an existing database or select the matching application version. On Windows, review the target directory's inherited ACLs. Start the matched source version in an isolated recovery environment and verify sign-in and representative records before reopening service.

```text
sqlite3 /data/studio.sqlite ".backup '/private-backups/studio-YYYY-MM-DD.sqlite'"
sqlite3 /private-backups/studio-YYYY-MM-DD.sqlite "PRAGMA integrity_check;"
```

Restore during a maintenance window. Stop all writers, retain an incident copy of the current database directory, and restore into a clean private data directory so no older WAL or SHM files can be replayed. Confirm permissions, run integrity and foreign-key checks, and test sign-in and document retrieval before reopening traffic. The numbered migrations are applied in transactions and keep the original account, session, profile and credit tables. Restore the matched source and database backup to revert a release. Backups include account and customer data and require the same handling as the primary datastore.

## Security and privacy review

Studio reuses scrypt credentials and hashed session tokens. JSON mutations use same-origin checks and same-site cookies. Workspace routes check plan, account and business ownership before record access. Secure invoice links use random hashed tokens. SQL uses bound values and allowlisted report names. The PDF browser blocks network requests. CSV text is escaped against formula injection and XLSX writes user content as literal cells.

Settings offers account-owned historical downloads on all tiers and records correction or deletion requests. Assign a TitanByte privacy owner to review the pending requests, verify the requester, determine applicable retention requirements, respond and record resolution. With the private DATA_DIR set, use `node privacy-admin.mjs pending`, `node privacy-admin.mjs inspect REQUEST_ID` and `node privacy-admin.mjs resolve REQUEST_ID` after handling the request. Inspect displays contact and request details to the local operator. The system does not auto-delete financial documents. Establish a retention schedule for production records, closed accounts, delivery logs and backups before collecting live data. Secure the database volume and backups, restrict operator access and review proxy logs, provider handling, email limits and dependency notices.

South African VAT uses integer cents, recorded line treatment and the saved VAT registration details. The VAT report is an invoice-basis summary. Supplier and recipient fields, supporting evidence, applicable dates and the user’s VAT registration still need review for the intended use. See [SARS tax invoice requirements](https://www.sars.gov.za/businesses-and-employers/government/tax-invoices/), the [SARS VAT 404 guide](https://www.sars.gov.za/wp-content/uploads/Ops/Guides/Legal-Pub-Guide-VAT404-VAT-404-Guide-for-Vendors.pdf) and the [Information Regulator’s POPIA forms](https://inforegulator.org.za/popia-forms/).

## Infrastructure costs

| Cost driver          | How to estimate it                                                                                                                                                                                     |
| -------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| PDF generation       | Measure average CPU and memory per document against successful exports. The service reuses Chromium, permits three simultaneous renders and streams results without saving PDFs.                       |
| Database and storage | Measure mean document and snapshot size, account growth, WAL size and encrypted backup retention. Version and document limits bound growth. Large image-rich workspaces should be measured separately. |
| Email delivery       | Apply the provider’s cost per send to actual accepted daily jobs. Delivery limits and recipient opt-out reduce volume.                                                                                 |
| Scheduled processing | Measure CPU and database time per batch on the always-on service. Recurring and reminder work is bounded per tick.                                                                                     |
| Payment processing   | No gateway is configured. Model the selected provider’s fixed and percentage fees per completed purchase, and compare them with monthly and annual revenue separately.                                 |

## Implementation and verification map

| Area                              | Source and status                                                                                                                                                                                                                                         |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Account continuity and migrations | `server.mjs`, `migrate.mjs`, `migrations/` add the workspace without dropping existing users, profiles or credits.                                                                                                                                        |
| Subscription and credits          | `plans.mjs`, `billing-admin.mjs` and `server.mjs` implement plan checks, cycle resets, export history and manual entitlement activation. Live checkout is external work.                                                                                  |
| Workspace and editor              | `workspace.mjs`, `records.mjs`, `public/workspace*`, `public/editor-library.mjs`, `public/studio.mjs` and `public/index.html` implement paid business profiles, customers, catalogue, versioned invoices and quotes, payments and application navigation. |
| Localisation and reports          | `reports.mjs`, `public/decimal.mjs` and `public/document.mjs` implement ZAR invoice calculations, receivables analytics, VAT, statements, credit-note PDFs and CSV/XLSX.                                                                                  |
| Automation                        | `automation.mjs` implements durable schedules, execution history, delivery adapter, reminders and expiring invoice access links. Live delivery requires the HTTPS adapter and sender configuration.                                                       |
| Marketing                         | `site/pricing/index.html`, `site/tools/index.html`, `site/assets/studio-plans.mjs`, `site/assets/style.css` and `site/assets/account.mjs` link subscription pricing and Tools to the Studio. Project pricing remains in the public pricing page.          |
| Deployment and checks             | `Dockerfile`, `package.json`, `package-lock.json`, `finance.test.mjs` and `document.test.mjs` cover delivery setup, report calculations, browser navigation, integration and compatibility. See the test output from `npm test` for current results.      |

Live payment, live email delivery, production hosting capacity, legal review and formal privacy request response handling depend on the operator configuration.

## Verification on 30 November 2026

- `npm test` passed all 10 tests. This included a pre-migration account fixture, plan restrictions, plan limits, concurrent and failed PDF exports, SAST credit reset boundaries, quotation conversion, payment and credit-note reconciliation, recurring jobs without a browser, reminder cancellation after payment and account isolation.
- Playwright exercised the running app in Chrome for public pricing, signup, all four plans, customer and catalogue entry, issued quotes and invoices, payment recording, business switching, and dark mode at a 390 px mobile viewport.
- A separate browser check exercised the existing login flow, live PDF watermark and link, editable profile and character settings, sign-out, and mobile site navigation.
- A test delivery adapter returned acceptance and rejection responses and checked an expiring invoice URL. Live email delivery requires an actual provider.
- `npm audit --omit=dev` reported zero known vulnerabilities at verification. The local Node app served the Tools page and shared plan data on port 8080. The Docker CLI was installed, and the local engine connection was unavailable during verification.

## Studio bundles

Invoice Studio and Email Signature Studio official exports share the tier’s daily and monthly credit balances. Free and Starter retain the watermark. Pro and Elite remove it from both products. Browser-local signature exports do not spend a credit. The optional Signature export pack is consumed after shared credits and can only be spent on official signatures.

| Tier    | Meet add-on per month | Daily hosting with add-on | Signature pack per month | Extra official signatures monthly |
| ------- | --------------------- | ------------------------- | ------------------------ | --------------------------------- |
| Elite   | R16                   | 6 hours                   | R12                      | 100                               |
| Pro     | R12                   | 4 hours                   | R10                      | 50                                |
| Starter | R9                    | 2 hours                   | R7                       | 25                                |
| Free    | R6                    | 1 hour                    | R5                       | 10                                |

Each base tier includes 30 minutes of Meet hosting per South African calendar day. A Meet add-on raises that daily limit. Hosted time counts while a room is running and is shared across the host’s rooms. New joins and media-token requests are refused after the allowance is exhausted. Active media rooms are ended by the usage sweep, which normally runs every five seconds when LiveKit media is configured; a busy or delayed sweep can extend an active room beyond the precise allowance boundary. End a meeting to stop its usage. Joining another host’s meeting uses that host’s allowance.

The enquiry selector quotes the monthly price and does not collect payment. An operator who has verified payment may activate or remove add-ons from the Invoice Studio directory. Set the private DATA_DIR if it differs from the default. These commands assign an add-on to the current tier and the stated activation period.

    node bundle-admin.mjs USERNAME meet activate YYYY-MM-DD
    node bundle-admin.mjs USERNAME signature activate YYYY-MM-DD
    node bundle-admin.mjs USERNAME signature remove

The optional date is the exclusive end date. Activation defaults to one month and never extends past an active paid base plan. Extending an active add-on preserves its credit-cycle start. Reactivating an expired or removed add-on starts a fresh cycle on the current Johannesburg date, so previous pack exports do not consume the new activation's credits. If the base tier changes, review the add-on and activate it for the new tier at the correct price. Only the operator can grant an entitlement. No payment gateway or recurring charge is invoked by these commands.

# Legal governance

See the [legal register](../compliance/LEGAL-REGISTER.md) for policy versions and publication controls. The account Legal and privacy records page uses the existing workspace privacy request queue. On the trusted host, use legal-admin.mjs privacy-list and legal-admin.mjs privacy-event REQUEST_ID STAGE RESTRICTED_CASE_REFERENCE DUE_DATE [OUTCOME_CODE]. Store identity and correspondence evidence in a restricted case system. Record receipt, verification, due date, assessment, any retention restrictions and completion. Privacy events never delete data. Use a separate secure delivery route for authorised information copies.
