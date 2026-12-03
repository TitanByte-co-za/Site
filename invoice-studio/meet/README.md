# TitanByte Meet

TitanByte Meet shares the TitanByte site's account cookie, application gateway, styling assets and SQLite deployment. Express handles admission, moderation, meeting history, invitations and short-lived credentials. A separately hosted LiveKit SFU handles signaling, cameras, microphones and screen tracks. Host and participant media travels directly to the SFU via WebRTC. SSE carries room state and temporary chat. No external conferencing account is required.

## Architecture and implementation checklist

| Phase | Implementation |
|---|---|
| Discovery | Inspected the static HTML/ES module site, Express, SQLite migrations, Account, Tools, Invoice Studio, themes and the Dockerfile. The Desktop project is a working folder without Git metadata. No Email Signature Studio route was present. |
| Local infrastructure | Official checksum-verified LiveKit v1.13.11 Windows build, separate process and pinned LiveKit SDKs. The provided Compose files are an alternative. |
| Backend | `routes.mjs` and `config.mjs` use existing accounts, secure random invitations, password hashing, room reservations, waiting-room admission, per-source grants, signaling checks, admin actions, quotas and bounded state retention. Migrations 003–004 are additive. |
| Conferencing | `public/room.mjs` lazy loads only inside rooms. Native display selection happens after an explicit action. SDK receives and decodes separate camera, microphone, screen and optional display-audio sources. A server-owned presenter claim controls who can publish a screen. |
| Site | `/tools/meet/` and `/meet/` share the landing page. TitanByte Tools and the account profile link to Meet. Room, join, new, history, settings, administration and dashboard responses use noindex. |
| Collaboration | Browser previews and device selection, chat, invitations, calendar export, waiting room, role changes, display modes, settings, hand raising and host termination. |
| Verification | See [VERIFICATION.md](VERIFICATION.md) for executed tests and blockers. |
| Deployment | See [DEPLOYMENT.md](DEPLOYMENT.md) and the pinned infrastructure files. Production DNS and services require operator access. |

The relational schema references existing accounts, separates public meeting IDs from browser identity, indexes history and membership, and cascades history deletions to room records. Keeping the existing database means hosting and invites use the same account without a new session exchange or a duplicate user store. The app is currently designed for one gateway writer. A replicated gateway would require shared chat/fan-out and rate state, plus a migration of room state and account access to a multi-writer store. Use a dedicated SFU for this deployment or reserve the `tb-meet-` prefix for this gateway.

## Start locally

Install Node.js 24 and Chrome or Playwright Chromium. From the project root:

```powershell
npm.cmd ci --prefix invoice-studio
npm.cmd run --prefix invoice-studio build:meet
```

With Docker Desktop running:

```powershell
docker compose -f invoice-studio/meet/infrastructure/compose.dev.yml up --build
```

On native Windows, download the [official LiveKit v1.13.11 release](https://github.com/livekit/livekit/releases/tag/v1.13.11) for your architecture and compare the archive SHA-256 with the published checksums. Extract it and run:

```powershell
powershell -ExecutionPolicy Bypass -File invoice-studio/meet/infrastructure/start-meet.ps1 -LiveKitExecutable 'C:\path\to\livekit-server.exe'
```

The development key is for loopback use only. Open [TitanByte Meet](http://127.0.0.1:8080/meet/) and [the local health endpoint](http://127.0.0.1:8080/api/meet/health). To run browser and media tests with native LiveKit already running:

```powershell
$env:MEET_TEST_LIVEKIT_URL = 'ws://127.0.0.1:7880'
npm.cmd test --prefix invoice-studio
```

To configure an external Chrome executable use `CHROMIUM_PATH`. Set `MEET_TEST_SCREENSHOTS` to a writable directory for the test screenshots. Run the forced UDP relay check with `powershell -File invoice-studio/meet/infrastructure/test-relay.ps1 -LiveKitExecutable 'C:\path\to\livekit-server.exe'`. This creates an ephemeral SFU scoped to the host’s active local IPv4 address and uses isolated random credentials. An all-loopback relay did not connect in Chromium on this host. Browser fixtures supply authorised test tracks and do not read an actual desktop. For an app-only run omit `MEET_TEST_LIVEKIT_URL`; the test reporter lists media as skipped.

## API

All JSON routes are under `/api/meet`. Errors return HTTP status with `code` and `error`. Mutations require JSON and accept only same-origin browser requests.

The GET /api/meet/health response has app, configured and media fields. The app field means the gateway route responds; it does not establish media readiness. The configured field reports whether LiveKit settings are present. Media is null when unconfigured or before its first health check, true after a successful check and false after a failed check.

| Method and route | Function |
|---|---|
| GET /health, /account | Media configuration and health, signed-in capabilities |
| GET, POST /meetings | Host history and usage, create with optional Idempotency-Key |
| GET /meetings/:id | Pre-join details with restricted private metadata |
| POST /meetings/:id/join | Join or request waiting-room admission |
| GET /meetings/:id/events | Scoped SSE membership, chat and system state |
| POST /meetings/:id/token | Short-lived LiveKit token for an admitted participant |
| POST /meetings/:id/share | Claim and revoke server-side display publishing permissions |
| POST /meetings/:id/chat, /leave | Send plain-text chat or leave |
| POST /meetings/:id/actions | Admission, moderation, policy, history, termination |
| GET, POST /admin | Explicitly provisioned operator access |
| POST /meet/hooks/livekit | Signed LiveKit webhook, private ingress |
| GET /meet/hooks/signal | Private proxy authorisation for LiveKit signaling |

## Design decisions and remaining work

- Use Express and SQLite to share TitanByte account state and existing migrations. Production Compose targets Linux, reserving Postgres and Redis for a deliberately implemented scale-out architecture.
- Temporary chat is held in process and may disappear during a gateway restart. Opt-in persistent chat is explicitly configured per meeting and follows meeting retention. Account requests use TitanByte’s privacy and contact pages.
- Camera and microphone default off. Audio output selection and display audio are browser-dependent. No operating-system overlay or silent capture is implemented. Recovery never starts screen capture automatically.
- Screen sharing and audio/video are transport-encrypted between clients and SFU. The application does not advertise end-to-end encryption. See the threat model and deployment assumptions in [DEPLOYMENT.md](DEPLOYMENT.md).
- Recording, E2EE key management, virtual backgrounds, streaming telemetry beyond current health counters and billing are outside the active implementation. LiveKit Egress is the supported optional future recording service and requires consent, access controls, deletion, monitoring, and independently hosted storage before it is offered. See the [LiveKit Egress deployment guide](https://docs.livekit.io/transport/self-hosting/egress/) and the disabled-by-default infrastructure template.
- An explicit host action can block a signed-in account or a guest browser identity in that room. A guest who deliberately discards their browser identity may look new. For confidential meetings, use private account entry and the waiting room.
