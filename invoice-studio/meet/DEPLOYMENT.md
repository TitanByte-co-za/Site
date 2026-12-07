# Deployment and operating guide

## Starting point

Use a Linux host with an always-on public IP, Docker Engine and Compose v2. The production Compose file uses Linux host networking and runs one shared TitanByte gateway, one dedicated LiveKit SFU and Caddy. Run the gateway and LiveKit as separate services. Keep the gateway and account database on the same host while using SQLite. Move the media process to another host only after migrating the internal API, authenticated webhook, signaling authorisation path and firewall rules to private networking. Use a dedicated media server or reserve its room namespace for this gateway.

The examples assume the existing TitanByte account and Tools pages are served by this gateway under `titanbyte.co.za`. Keep a working existing site until the staging gate passes. If public pages are on static shared hosting, either reverse-proxy the domain paths to the VPS through a compatible ingress or move this integrated gateway to the domain during a planned cutover. A static redirect to a separate domain does not share the host-only TitanByte login cookie and needs an intentional account migration or SSO design.

## Operator steps

1. Back up the existing application and SQLite database. Verify the backup, stage its copy, and set a unique `MEET_APP_TAG` per release. The new SQL migrations are additive. The old executable can read the database with these additional tables. Keep the older image and its configuration for rollback.
2. Point A records for the chosen site, `rtc.titanbyte.co.za` and `turn.titanbyte.co.za` to their public IPs. Set these records to DNS-only when the provider’s HTTP proxy does not support the media traffic. Publish AAAA only after testing the corresponding IPv6 candidates and firewall.
3. Install a trusted certificate whose subject alternative name includes the TURN hostname. Caddy can obtain and rotate site and signaling certificates through ACME. Use the operator’s ACME client for TURN, with DNS-01 or another compatible challenge. Install and rotate `turn-tls/fullchain.pem` and `turn-tls/privkey.pem` on the media host and restart LiveKit to load renewal files. Keep the private key readable only to its operator and media process.
4. From the root of the source package, configure the application and SFU.

```sh
cd invoice-studio/meet/infrastructure
umask 077
cp .env.example .env
cp livekit.yaml.example livekit.yaml
openssl rand -hex 16
openssl rand -hex 32
```

Use the two generated values as the LiveKit key and secret in both files. Set the advertised routable IPv4 address and TURN domain in `livekit.yaml`. Set HTTPS/WSS origins and the actual positive numeric TitanByte operator user IDs in `.env`. Confirm the IDs against existing accounts through a private administrator console before binding the public site. Restrict direct access to the gateway, Twirp and metrics. Do not expose any storage mount or allocation ports as an HTTP route.

Before starting services, verify the effective host **and provider** firewall from an independent external network. Public TCP 7880 must not accept direct LiveKit HTTP/Twirp or WebSocket signaling; ports 8080 and 6789 must remain private. The public `/rtc` WSS endpoint should be reachable only through Caddy's `forward_auth` gate. Repeat the direct-port and re-entry checks on staging after firewall or proxy changes. Do not rely on the Compose file alone to enforce these host-network firewall rules.

The documented production deployment uses the checked-in `Caddyfile` and `compose.production.yml`. Run `npm run check:meet-ingress --prefix invoice-studio` against the release checkout to validate those files before deployment. This static repository check does not inspect effective host/provider firewall rules or replace the external staging acceptance; manually selected Compose overrides need separate review.

```sh
sh deploy.sh
docker compose -f compose.production.yml ps
curl -fsS https://titanbyte.co.za/api/meet/health
```

The production gateway readiness route `/api/meet/readyz` returns HTTP 200 only when LiveKit is configured and its health check succeeds. Compose waits for this route before starting Caddy, Caddy actively checks it before routing site requests, and deploy/rollback wait for the gateway healthcheck. The diagnostic `/api/meet/health` endpoint remains available for the separate `configured` and `media` fields. Set `TRUST_SINGLE_PROXY=1` only with a private single-hop gateway behind Caddy. Use off-host HTTPS probes for the marketing app, API and signaling path. Keep the LiveKit metrics service private. For token or guest issues inspect the HTTP status without logging query strings, raw SDP, tokens, passwords, display names or chat contents.

## Port matrix

| Port | Direction and service |
|---|---|
| TCP 80 | Public ACME or HTTPS redirect where needed |
| TCP 443 | Public Caddy HTTPS and WSS for the site and signaling |
| TCP 7881 | Public LiveKit ICE/TCP fallback |
| UDP 7882 | Public LiveKit multiplexed media |
| UDP 3478 | Public embedded TURN/UDP |
| TCP 443 (TURN host) / TCP 5349 (SFU backend) | A separate L4 listener on the TURN hostname accepts TLS on 443 and passes through to LiveKit on 5349. Restrict the backend port to the L4 ingress. |
| TCP 7880 | LiveKit HTTP and Twirp. Deny public access at host and provider firewall. Caddy forwards only signaling paths. |
| TCP 8080 | Loopback application gateway |
| TCP 6789 | Private Prometheus metrics |
| TCP 22 | Operator addresses only, or via a controlled management network |

LiveKit v1.13.11 advertises TURN/TLS on port 443. The sample binds the SFU backend on 5349 and therefore needs a dedicated L4 TLS passthrough listener on the TURN hostname at 443. That public listener cannot share the same address and port as the sample Caddy ingress. Point the TURN DNS record at the L4 listener and set its TCP backend to the LiveKit host’s 5349 endpoint. For a dual-address host, the two listeners can instead bind separate addresses and LiveKit can listen on 443 directly after configuring its bind addresses. Keep TURN peer restrictions enabled. For deployments behind NAT that need a private SFU target, allow only the specific address needed and check that relay users cannot access other private services. Review the vendor’s current [deployment guide](https://docs.livekit.io/transport/self-hosting/deployment/) and [port matrix](https://docs.livekit.io/transport/self-hosting/ports-firewall/). The local UDP relay test restricts relay peers to one host interface and uses temporary credentials. Its configuration must never be substituted for production.

## Re-entry, security and privacy

The app checks admission before issuing a 45-second initial LiveKit grant. The production reverse proxy also invokes the gateway for new signaling requests and compares the signed room, identity and publish sources against current state. LiveKit administration disconnects users on removal and deletes the SFU room on termination. Signed webhooks and a periodic reconciliation enforce state if the first admin call fails. Do not permit public access to the internal LiveKit HTTP listener because direct signaling bypasses the gateway. Self-hosted LiveKit does not invalidate a previously minted token itself and the upstream SFU may send refreshed connection tokens. Initial token TTL alone does not bound the lifetime of an already refreshed token. Treat any detection or eviction delay as residual risk and validate the ingress on staging. See [LiveKit grants and revocation](https://docs.livekit.io/frontends/reference/tokens-grants/).

HTML uses a CSP and restricts camera, microphone and screen capture to the site. JSON mutation APIs enforce a same-origin policy. Guest cookies are room API scoped and secure in production. Room IDs have 144 bits of randomness and guest browser identifiers have 256 bits of randomness. Passwords use per-meeting scrypt salts. Strict source permissions apply to both the browser UI and the SFU. Room activity uses audit event identifiers and timestamps. No raw media is stored by default. This is transport encryption through an SFU, with TitanByte retaining infrastructure control.

Document the data inventory before production. Include existing user identity, display names, invitations, member session hashes, admission and moderation events, duration, and opt-in chat. Keep session logs and backup access restricted. On a verified data request, use TitanByte’s existing privacy process, review retention and contractual constraints, and record disposition. No automatic deletion of existing TitanByte accounts is added. Document how to locate records, redact or delete after verification, and remove expired backups. Obtain review of privacy, recording consent, retention, terms, acceptable use and incident response material before production. See the [Information Regulator’s security compromise guidance](https://inforegulator.org.za/2025/08/19/fact-sheet-handling-of-security-compromises/).

## Recovery, rollback and monitoring

Back up with SQLite’s online .backup command or take a cold consistent volume copy. Never copy only the main SQLite file while its WAL is active. Encrypt backups and regularly restore to a private staging directory. To roll back the app image, keep the older local image and run:

```sh
sh rollback.sh PRIOR_LOCAL_IMAGE_TAG
```

Rollback does not automatically reverse the schema. For destructive changes, stop all writers, retain an incident copy, restore the source-matched backup into an empty volume and run integrity and foreign-key checks. Confirm accounts, Studio and room pages after recovery. Monitor host CPU, packet loss, selected candidate type, active rooms, reconnects, p95 latency and egress through LiveKit and host metrics. The shipped admin interface shows application health and room activity. Alert routing, long-term metrics and carrier-specific measurements require staging integration.

- A token error means the browser could not obtain permission, the ingress gate denied the token, or clocks/secrets disagree. Verify both roles and host time sync.
- A session with no remote video usually indicates an unshared track, ICE routing or blocked media ports. Inspect the selected candidate's type in WebRTC stats and compare remote decoding counters.
- If a client returns from sleep without a presentation, start sharing again from a user click. Browser permission never persists across reloads.
- If health says `configured: false`, load Meet credentials and restart the gateway. If `media: false`, check the internal LiveKit address and firewall before changing browser code.
- If port 8080 already runs another TitanByte preview on Windows, stop that preview or pass another port to `start-meet.ps1`. Close it normally to stop its child media process.

## Sizing and cost model

These are starting estimates, not measured capacity. Count all subscribed streams, not just publishing devices. For a presentation-led call, assume one 2 Mbit/s screen, four 0.3 Mbit/s camera thumbnails and three 0.04 Mbit/s speaker tracks visible per viewer. Approximate payload egress is 3.32 Mbit/s per receiving seat. Add at least 30% engineering headroom for layers, packet overhead and load variation. Gallery-heavy or higher-resolution calls can cost much more.

| Scenario | Initial compute to test | Approximate payload egress |
|---|---|---|
| Native development | 4 CPU threads, 8 GB RAM total | Loopback |
| Small production pilot | 4 dedicated vCPU, 8 GB, 80 GB SSD, 1 Gbps | About 33 Mbit/s for 10 viewers |
| 25 participants | 4 dedicated vCPU, 8–16 GB, 1 Gbps | About 83 Mbit/s |
| 50 participants | 8 dedicated vCPU, 16 GB, 1 Gbps | About 166 Mbit/s |
| 100 participants | 16 dedicated vCPU, 32 GB, 1–10 Gbps | About 332 Mbit/s |

For capacity testing use the [LiveKit CLI](https://docs.livekit.io/reference/developer-tools/livekit-cli/perf/) against staging, then compare results with real remote browsers. Benchmark room composition, active speakers, 720p/1080p shares, audio interruptions, CPU, memory, packet loss, egress, TURN use and reconnects. The local browser gate covers two clients, not 25/50/100-seat capacity.

A 25-viewer room at this profile uses about 37 GB per active hour before headroom. At 40 room-hours per month that is roughly 1.49 TB of egress, or 1.94 TB with 30% headroom. At 40 room-hours the 50- and 100-viewer profiles model roughly 3.9 TB and 7.8 TB with headroom. Budget additional bandwidth for TURN if the hosting provider bills relay legs independently or TURN leaves the media host. For example, 20% relayed traffic would add 0.39 TB at the 25-seat profile if one additional publicly billed relay leg applies.

Example monthly worksheet using assumptions, not vendor quotes: infrastructure R1,500, backups R180, monitoring R120, storage included, recordings R0 and 1 TB of included egress. An assumed R0.50/GB excess egress across the 1.94 TB monthly example adds about R470 for a modeled R2,270 subtotal before VAT and relay. Add about R195 if the same excess rate applies to another 0.39 TB of billable relay. SQLite has no separate database subscription. For future recording, model about 0.9 GB per recorded hour at 2 Mbit/s, then multiply by retained hours, replicas, storage and download charges. Recalculate against a local provider’s current pricing and region latency before selecting a host.
