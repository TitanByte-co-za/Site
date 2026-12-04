# Verification report

Executed on 2 December 2026 against a local Express gateway, SQLite fixture and the official self-hosted LiveKit v1.13.11 server. The browser tests used independent Chromium browser contexts and application URLs. Camera and microphone sources were browser test devices. Screen video was a locally created animated canvas returned by the test's capture adapter. A remote browser sampled changing decoded pixels after LiveKit delivery and checked that presentation media was removed on stop. The application source calls the native Screen Capture API and has no test-media adapter.

## Repeat run on 3 December 2026

Ran `npm test --prefix invoice-studio` with self-hosted LiveKit v1.13.11 bound to loopback at `ws://127.0.0.1:7880`. The full suite passed: 27 tests, 0 failures and 0 skips; the independent-browser media acceptance test passed. To provision the pinned Windows amd64 test server, its archive was downloaded from the official LiveKit release and matched against that release's published `checksums.txt`; verified SHA-256: `5d071ea43339f0140d24a66f0b2ff8a7bf6c4d0dceb19b30abca835670213667`. The temporary SFU process was stopped after the run. This loopback result does not verify physical screen selection, public signaling/ingress, TURN relay, or production network behavior.

A subsequent full-suite run on 3 December used the updated branch and again passed all 35 tests with zero failures and zero skips against the same checksum-verified LiveKit v1.13.11 Windows amd64 binary. The server bound only to 127.0.0.1; the media test passed between independent Chromium browser contexts. This run validates the new shared password-hash limiter alongside the prior app and media coverage. It still does not verify physical screen selection, public signaling/ingress, TURN relay, or production network behavior.

On 3 December, the current branch's dedicated `npm run test:meet --prefix invoice-studio` run passed all 4 Meet tests with zero failures and zero skips, including `real self-hosted media between independent browsers`. It used the checksum-verified LiveKit v1.13.11 Windows amd64 binary bound only to `127.0.0.1:7880`; test server state and logs were kept outside the preserved `work/` directory. The temporary SFU was stopped after the run, and port 7880 was confirmed closed. A full Windows suite on 4 December passed 65 of 68 tests, with 3 skips: two POSIX-only checks and optional LiveKit media when no endpoint is configured. It still does not verify physical screen selection, public signaling/ingress, TURN relay, or production network behavior.

On 4 December, an isolated Ubuntu 24.04/WSL2 validation clone based on `eda5153` with the current tracked source, tests and migrations through 019 ran the full suite on Node 24.19.0. The official Node archive checksum matched; Playwright Chromium ran the browser tests. Results: 68 total, 67 passed, 0 failed and 1 optional LiveKit media skip because no endpoint was configured. The POSIX SQLite alias and SIGTERM drain tests both passed. The test set includes same-day Signature pack reactivation. This still does not verify public ingress, TURN relay, or production network behavior.

The 4 December full-suite route regression confirms that exhausted Meet daily allowances deny new joins and media-token requests; active-room termination remains sweep-based, as described in OPERATIONS.md.

A subsequent loopback acceptance run after the signaling throttle change passed all 4 Meet tests with no failures or skips, including real media between independent browser contexts. The LiveKit 1.13.11 Windows archive matched its published checksum, and the server listened only on `127.0.0.1:7880`; the temporary process was stopped and that port confirmed closed.

After migration 017 and scheduled expired-session cleanup were added, `npm run test:meet --prefix invoice-studio` was repeated against the same checksum-verified server on loopback. The Meet bundle rebuilt at 613.3 KB; all 3 tests passed with zero failures or skips, including independent-browser media acceptance. LiveKit listened only on `127.0.0.1:7880` and was stopped after the run; the listener is confirmed closed. Native screen selection, public ingress, external TURN and production networking remain separate acceptance checks.

## Acceptance matrix

| Requested check | Result | Evidence |
|---|---|---|
| Create meeting | Passed | Form/API created a unique room. Retrying with the same creation key returned the same invitation. |
| Guest joins through URL | Passed | Independent guest browser opened the host’s invitation and entered after admission. |
| Two independent participants | Passed | Host and guest in separate browser contexts connected to the same self-hosted room. |
| Entire physical screen capture | Not executed | The automated suite uses authorised test media. The native system chooser and a physical display require the manual check below. |
| Remote presentation | Passed for the test source | Guest browser decoded changing presentation pixels from the SFU. Physical desktop transport remains a separate check. |
| External desktop application | Not executed | Requires choosing the physical screen and interacting with a non-browser application. |
| Microphone transmission | Passed | Guest’s remote audio element contained a live track and playback time advanced from the Chromium fixture source. |
| Camera transmission | Passed | Guest decoded live camera frames from the independent host browser’s test device. |
| Stop sharing | Passed | The app stopped its track and the remote view removed the presentation. |
| Browser-native stop sharing | Passed for the track-ended path | Automated test terminated the capture track and dispatched its ended event. Native browser toolbar interaction remains part of the manual check. |
| Permission denied | Passed for the error path | A denied capture request displayed a user-facing message. |
| Guest without camera | Passed | Guest left its devices off and viewed the presentation. |
| Meeting password | Passed | Invalid password denied and valid password permitted admission. |
| Waiting room | Passed | Guest could not obtain a media token before admission and entered only after host approval. |
| Meeting locked | Passed | A new participant could not enter a locked room. |
| Participant removal | Passed for application state and SFU administration paths | Application removed membership and denied new entry, and a separate connected SFU eviction test caused a new media session to be created only while membership remained authorised. |
| Unauthorised re-entry | Passed for the application and signaling check | Previously valid token passed signaling approval before removal and was denied afterward. Direct production ingress bypass and external proxy behavior require the staging acceptance test. |
| Host sharing restriction | Passed | Participant with host-only sharing policy was refused a presentation claim. Initial media grants excluded display sources. |
| Separate meetings | Passed for room authorization | Cross-room token requests and chat were refused. Grants are scoped to one explicit SFU room. |
| Meeting chat | Passed | A message appeared in the guest browser. The application renders user messages as text or safe HTTP(S) links. |
| Network interruption | Passed for media-session recovery | A test-initiated SFU disconnect restored a new participant SID. Carrier switching, wireless loss and laptop sleep were not executed. |
| Browser refresh | Passed | Guest refreshed and rejoined as the same admitted member. No unsolicited screen capture started. |
| Mobile presentation viewing | Passed at mobile viewport | A 390 px Chromium page displayed decoded media with no horizontal overflow. Physical phone and iOS Safari media checks were not executed. |
| Resource cleanup | Passed for display capture | Captured track ended, the local container was removed and remote video was removed. |
| End meeting | Passed | Both clients reached the ended page, while APIs refused further join. |
| Cross-network meeting | Blocked | No authorised public staging domain, firewall or second independent external network was supplied. |
| TURN relay | Passed locally (UDP) | Forced relay-only ICE across the host’s local network interface. Chrome stats reported a selected relay candidate while guest video and audio were received. Production TLS/443 remains blocked pending staging. |
| Production build | Passed for browser compilation and config validation | esbuild succeeded. Compose configs and the Caddyfile parsed. Docker image build/run remains blocked by the unavailable local engine. |
| Existing TitanByte tools | Passed | Existing ten Invoice Studio tests passed in the full regression run. Tools and the shared gateway reached HTTP 200. |

The final full suite reported 13 passed, zero failed. Additional checks passed for a tablet viewport, existing shared light/dark theme and 390 px presentation layout. Direct browser media tests passed in Chrome and Edge. Firefox, Safari and physical mobile devices are still part of release acceptance. Dependency audit reported zero known production dependency vulnerabilities at the time of testing.

## Local capacity measurement

A checksum-verified LiveKit CLI v2.20.1 ran one combined video/audio publisher plus 24 simulated subscribers for 12 seconds after connection, in one Windows loopback SFU room. Intel Core i7-10700, 16 logical processors, about 7.8 GiB host RAM. All 48 track subscriptions completed, with zero reported packet loss and about 12.2 Mbit/s of summed subscriber bitrate. This was a synthetic media forwarding check, with client and server on the same machine. It does not measure conferencing capacity on a production network, production CPU load, or capacity with 25 cameras. The Windows build reports that SFU capacity management is unavailable.


## Manual release acceptance

1. Deploy a staging gateway with a trusted certificate and the documented DNS and firewall configuration. Have one participant use broadband and another use a separate cellular hotspot or a distinct external network.
2. From outside the host/provider network, confirm that TCP 7880, 8080 and 6789 are not directly reachable, while public signaling succeeds through the Caddy `/rtc` route. Start a private test meeting and confirm a valid admitted participant connects, then remove that participant and verify re-entry is denied through public signaling as well as the application. Scope the test to consenting participants and a desktop with synthetic content.
3. Share **Entire Screen** in the native chooser. Open a prepared non-browser text editor on that display, change a marker and have the receiving participant confirm the changing content in real time. Repeat for the window and tab choices if supported. Stop from the browser-native sharing toolbar and verify that the recipient’s presentation clears.
4. Test microphone, camera, permission denial, device switching and mobile viewing on real Chrome, Edge, Firefox, Safari and phone hardware. Repeat with an access network change, sleep/wake and refresh.
5. For the relay check, use an authorised network policy that denies direct media and permits the dedicated TURN endpoint. Observe a selected relay ICE candidate in browser WebRTC statistics while screen motion and audio continue. Repeat with TLS/443 and a representative restricted network.
6. Confirm the current media node and application logs, backup restore and rollback. Run representative sustained load tests at target tiers before publishing concurrency or latency figures.

## Repeat loopback media acceptance (2026-12-04)

After local commit `76ffca5`, the dedicated `npm run test:meet --prefix invoice-studio` run passed all 5 tests with zero failures or skips, including `real self-hosted media between independent browsers`. The LiveKit v1.13.11 Windows amd64 archive matched the recorded official SHA-256 (`5d071ea43339f0140d24a66f0b2ff8a7bf6c4d0dceb19b30abca835670213667`). The temporary server listened only on `127.0.0.1:7880`, was stopped after the run, and the port was confirmed closed. This remains loopback-only evidence; public ingress, TURN relay, physical screen selection and production network behavior are separate acceptance checks.
