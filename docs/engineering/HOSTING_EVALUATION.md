# Hosting evaluation

**Reviewed:** 3 December 2026  
**Status:** Preliminary, source-based comparison only. No provider or region is selected, provisioned, or approved.

## Workload to host

The current deployable unit is the Docker image in `invoice-studio/Dockerfile`. It runs Node.js 24, Express, Playwright Chromium, the static site, Invoice Studio, Email Signature Studio, and TitanByte Meet's gateway in one process. The gateway uses `node:sqlite` and a single persistent SQLite database at `/data`; scheduled work and some rate-limit/meeting state are process-local. The Docker image runs as the non-root `node` user and expects writable `/data`.

Meet media uses a separately hosted LiveKit SFU. The application gateway is not that media server. Any candidate must be tested for the required HTTPS/WebSocket ingress, outbound webhook/signaling connectivity, and the selected SFU's WebRTC/UDP/TURN paths. This document does not claim that any candidate meets the Meet network requirements.

## Candidate comparison

| Candidate | Fit with current single-process SQLite image | Main constraint | Assessment |
|---|---|---|---|
| Render paid Docker web service with a persistent disk | Direct Docker support and persistent mount can map to `/data`; service can be configured with the existing `/healthz` check. | Disk is single-instance, prevents scaling beyond one instance, and causes a short outage during redeploy. Published service regions are Oregon, Ohio, Virginia, Frankfurt, and Singapore; none is South Africa. | Lowest-friction candidate for a deliberately single-instance pilot only if management approves the region, outage, recovery, and data-residency trade-offs. Requires measured memory for Chromium and an independent backup/restore drill. |
| Fly Machines with a volume | Docker image and a volume mounted at `/data` fit the current shape. | Each volume belongs to one Machine and one region; it is not replicated. Multi-instance service requires an explicit SQLite replication or database redesign. Single-instance failure/deploy downtime and operational complexity need acceptance. | Viable for operators comfortable managing Machines, volume snapshots, and recovery. No availability or data-location decision can be made from repository evidence. |
| Railway service with a volume | A persistent mount can map to `/data`, and the current image can be deployed as a service. | Replicas cannot use the attached volume; deployments with a mounted volume have downtime. Volume capacity, service sizing, region, and data handling require account-level confirmation. | Viable as a simple single-instance candidate after backup, capacity, region, and shutdown behavior are verified. |
| Cloudflare Workers | Not a drop-in for this Node service: the current application uses Express, `node:sqlite`, a persistent writable SQLite file, Chromium, and long-running scheduled work. Cloudflare's Workers Node compatibility reference lists `node:sqlite` as a non-functional stub. | Would require redesign around Workers-compatible APIs and managed storage rather than running this source unchanged. | Keep Cloudflare in front of or alongside the origin for separately approved edge/DNS/security functions; do not treat Workers as the current application host without a migration project and compatibility tests. |
| Cloudflare Containers | Can run Linux container images, but does not remove the data-lifecycle design requirement. | Container disks are ephemeral by default. Snapshots are point-in-time, immutable filesystem state; containers can restart in another eligible location. Persistent object-backed FUSE has different performance characteristics from a local SQLite disk. | Not selected as a direct SQLite production host. Re-evaluate only after demonstrating durable database semantics, placement/data-residency controls, service lifecycle, and Meet connectivity for this workload. |

This comparison is not a vendor endorsement. Plan limits, availability, regions, pricing, and product behavior can change; re-check the provider documents and account terms before making a decision.

## Decision gates before a provider choice

1. Management supplies a monthly budget ceiling and approves the hosting/data region, including any cross-border processing implications.
2. Management assigns an operational owner and approves availability, maintenance window, RPO, RTO, backup retention, incident response, and support requirements.
3. Measure representative memory/CPU for Chromium PDF generation and concurrent application traffic; estimate SQLite growth and WAL behavior.
4. Choose whether single-instance SQLite downtime and recovery are acceptable. If not, plan and test a database/coordination migration before horizontal scaling.
5. Verify the candidate region, persistent-volume semantics, encryption/access controls, backups, restore procedure, service health checks, log retention, and recovery access in a non-production environment.
6. Independently validate the LiveKit SFU provider, WebRTC/UDP/TURN connectivity, private webhook/signaling path, and firewall rules. A successful HTTP health check does not establish media readiness.
7. Test the exact image, Node version, migrations, session cookies behind the chosen proxy, Chromium PDF generation, background work, graceful shutdown, and backup restoration before any production approval.

Until these gates are answered, keep the existing no-deploy and no-purchase posture. This evaluation makes no DNS, Cloudflare, mail, hosting, or infrastructure changes.

## Sources checked

- [Render persistent disks](https://render.com/docs/disks) and [Render regions](https://render.com/docs/regions)
- [Fly.io volumes](https://fly.io/volumes/)
- [Railway volumes](https://docs.railway.com/volumes/reference)
- [Cloudflare Workers Node.js compatibility](https://developers.cloudflare.com/workers/runtime-apis/nodejs/)
- [Cloudflare Containers lifecycle](https://developers.cloudflare.com/containers/concepts/architecture/) and [instance limits](https://developers.cloudflare.com/containers/platform/limits/)
