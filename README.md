# TitanByte · version 3

The complete source includes the TitanByte marketing website, account portal, Invoice Studio, Email Signature Studio and TitanByte Meet. A shared Node gateway serves the website and tools on one origin.

## Version 3

This release adds keyword-aligned service and solution pages, permanent redirects and a generated sitemap. The homepage includes live partner links and three short TitanByte films. The contact wizard uses service mockups and a four-step brief. The Partner Journal features expanded, source-backed articles, ten-second live-site tours and branded social previews. Readers can like or unlike a partner article, and the journal uses shared SQLite vote totals to show the most-liked stories first. Direct enquiry delivery uses the configured mail adapter. The About page includes the founders, real project examples and scroll-expanding benefit headlines. The account Character Studio offers full-body previews and visual pickers for appearance and accessories. Saved characters appear in Meet, with additional styles and a prismatic display name for paid tiers. Revenue intake and the 25 automated workflows run in a synthetic-data sandbox. See the [prelaunch implementation report](docs/PRELAUNCH-IMPLEMENTATION.md) and the [showcase asset record](docs/SHOWCASE-ASSETS.md).

## Run locally

Install Node.js 24 or newer. From the repository root, run:

```sh
npm ci --prefix invoice-studio
npm run --prefix invoice-studio build:meet
npm start --prefix invoice-studio
```

Open [TitanByte](http://127.0.0.1:8080/) or [Tools](http://127.0.0.1:8080/tools/). On Windows, [START_TITANBYTE.bat](START_TITANBYTE.bat) also installs dependencies and builds the Meet browser bundle when needed. Invoice PDF export uses installed Chrome or Playwright Chromium. The [Meet setup guide](invoice-studio/meet/README.md) explains how to start and configure self-hosted LiveKit for calls. Use the [static preview](serve-local.py) to preview the marketing pages only.

## Source and route map

| Route or component | Source |
| --- | --- |
| Homepage, products, services, work, pricing, contact and support | [Marketing site](site/) |
| Themes, ASCII background, refraction and shared navigation | [Website assets](site/assets/) |
| `/tools/` | [Tools directory](site/tools/index.html) |
| `/partnerships/` | [Partner Journal](site/partnerships/) and [article voting API](invoice-studio/partner-likes.mjs) |
| `/account/` | [Account portal](site/account/index.html) and [shared account gateway](invoice-studio/server.mjs) |
| `/tools/invoice-studio/` | [Editor and workspace](invoice-studio/public/) and [Invoice Studio operations](invoice-studio/OPERATIONS.md) |
| `/tools/email-signature-studio/` | [Signature editor and official export](invoice-studio/signature/) |
| `/meet/` | [Meet client, backend and infrastructure](invoice-studio/meet/) |
| `/legal/` | [Legal and Trust hub](site/legal/index.html) and [Version 1.0 legal register](compliance/LEGAL-REGISTER.md) |
| Account, workspace, meeting and signature export storage | [SQLite migrations](invoice-studio/migrations/) |

## Test and deploy

Run `npm test --prefix invoice-studio`. Set `MEET_TEST_LIVEKIT_URL` to an isolated test SFU to run the browser media acceptance test as well. See the [Meet verification report](invoice-studio/meet/VERIFICATION.md) for test coverage.

Use the [gateway Dockerfile](invoice-studio/Dockerfile) with HTTPS and persistent SQLite storage. The [Meet deployment guide](invoice-studio/meet/DEPLOYMENT.md) covers signaling, certificates and firewall rules. Use the [Invoice Studio operations guide](invoice-studio/OPERATIONS.md) for backups, recovery, subscription activation and email delivery.

The historical version 1 ZIP is retained for reference. The committed site and application directories are the version 3 source of truth.
