TITANBYTE WEBSITE

The shared site lives in site/. Invoice Studio and the account backend are
in invoice-studio/. Both are served from one origin.

LOCAL PREVIEW
- Install Node.js 24 or newer.
- Double-click START_TITANBYTE.bat, or run npm ci --ignore-scripts and npm start from invoice-studio/.
- Open http://127.0.0.1:8080/?preview=tools-preview-6
- PDF export uses installed Chrome on Windows when available. Otherwise run
  npx playwright install chromium in invoice-studio/, or set CHROMIUM_PATH.
- python serve-local.py serves an optional static preview of the marketing pages.

TOOLS AND ACCOUNTS
- /tools/ lists the tools. /tools/invoice-studio/ requires a signed-in session.
- /account/ supports username/password signup, login, contact details and a
  customizable Open Peeps character. Contact fields do not verify identity.
- Keep invoice-studio/data/ private. SQLite stores accounts, profile details,
  hashed sessions, subscription usage and paid workspace records. Drafts stay in browser storage per
  account. Share/export uses the server to generate PDFs in memory.

DEPLOYMENT
Deploy the integrated site to a Node.js or container host with HTTPS and
persistent storage. Use docker build -f invoice-studio/Dockerfile . from the
project root. Set NODE_ENV=production, HOST, PORT and a persistent DATA_DIR.
Each account receives one daily credit at midnight Africa/Johannesburg.
See invoice-studio/OPERATIONS.md for entitlements, maintenance, scheduling,
email integration, setup, backups and security.
Review production account policies, legal copy and business details before
public release. Uploading static files alone leaves account and PDF features
unavailable.
TITANBYTE MEET
- See invoice-studio/meet/README.md for local browser conferencing setup,
  including the separately hosted LiveKit SFU and optional Docker Compose.
- Open http://127.0.0.1:8080/meet/ once the integrated gateway is running.
- Production and verification are documented inside invoice-studio/meet/.
