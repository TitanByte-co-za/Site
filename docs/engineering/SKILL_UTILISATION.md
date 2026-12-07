# Skill Utilisation

**Review date:** 2026-12-07

This phase used only capabilities relevant to the requested engineering and security work. The broader catalog was discovered; irrelevant tools were not invoked.

| Capability | Availability | Use and evidence | Limit |
|---|---|---|---|
| Cloud environment runtime guidance | Available | Followed selected-machine status, package/cache guidance, Docker socket and CA-secret build instructions. | Does not verify production host configuration. |
| Cloud onboarding setup guidance | Available from preceding environment setup | Existing setup scripts use locked npm install and local gateway health check; reused the configured checkout and Node 24 workflow. | Current mission work is source changes on a new implementation branch. |
| Security scan / deep scan skills | Instructions available; managed scan executor unavailable | Reviewed runtime requirements and performed source-led architecture and route review, then validated the parser control with integration tests. | No managed scan runner was callable; full automated scan is not claimed. |
| Threat-model guidance | Available | Created [Threat Model](THREAT_MODEL.md) from repository architecture and actual control boundaries. | Production-specific flows remain unverified. |
| Specialized review agents | Available and requested by the attached directive | Read-only backend security, frontend/accessibility, and operations reviews; backend finding was independently checked and fixed, ops review surfaced a Meet health-gate follow-up. | Reviews were scoped, not certifications; frontend review did not do manual screen-reader testing. |
| Node/npm and repository CI scripts | Available | Locked install, Meet build, lint, Prettier, syntax, link, Docker-context, ingress, test and npm audit commands executed. | Hosted GitHub Actions remains unverified. |
| Chromium / Playwright | Available | Browser-backed suite passed using installed Chromium at `/usr/bin/chromium`. | No LiveKit SFU was configured for optional media acceptance. |
| Gitleaks 8.30.1 | Downloaded from official release and checksum-verified | Redacted full reachable-history and changed-file scans passed with no leaks. | Does not inspect unreachable Git objects or files outside the scanned checkout. |
| CycloneDX SBOM via npm | Available | Generated `SOFTWARE_BILL_OF_MATERIALS.cdx.json` with 171 components. | Must be regenerated when the lockfile changes. |
| Docker / BuildKit | Available | Standard build failed due missing CA trust; reran with documented session CA secret mount and TLS verification enabled. Built and ran the final image; non-root `/healthz` returned 200 and no-SFU Meet readiness returned 503. | Does not establish hosted image provenance or production networking. |
| GitHub integration / production systems | Read-only Git transport available; deployment settings unknown | Fetched latest `origin/main` and verified the starting commit. | No branch protection, hosted CI, DNS, provider, SMTP, financial or production write was attempted. |
