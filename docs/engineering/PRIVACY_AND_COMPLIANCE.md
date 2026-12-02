# Privacy and Compliance Implementation Notes

This is an engineering inventory, not legal advice or a determination of TitanByte's legal status, obligations, policy wording or response deadlines. Founder and qualified South African legal review remain required before public reliance or production intake.

For source currency, the repository tracks the 2025 amendment to the POPIA Regulations and the 2026 regulation concerning health-information processing by specified parties in [LEGISLATIVE-REFERENCES.md](../../compliance/LEGISLATIVE-REFERENCES.md). Their applicability to TitanByte's real business and employment practices has not been determined.

## Implemented technical support

- Enquiry intake is off unless `ENQUIRY_INTAKE_ENABLED=true`, a reviewed notice version and a bounded retention value are configured. Submissions record notice version, acknowledgement, timestamp, unique reference and expiry.
- Requests are validated server-side, accept JSON only, require the same origin, use a honeypot and a bounded process-local rate limiter. The contact flow does not ask for marketing consent.
- Authenticated users can submit a category through `POST /api/legal/privacy-requests` and view only their own request list with `GET /api/legal/privacy-requests`. Pending requests are deduplicated by account and category.
- A local operator can list requests and append workflow stages with `invoice-studio/legal-admin.mjs`. Case references and outcome codes are intended to point to a separately restricted case system; the application does not store identity evidence or correspondence in these fields.
- The workflow records stages and does not itself export, correct or delete personal data. Completion requires a separate approved/manual response process. Enquiry records and linked prospect/quote data expire according to configured retention; the scheduled purge is process-local and backups need separate expiry rules.
- Privacy request route behavior and account isolation are covered by synthetic integration fixtures.

## Approval and operational gaps

- Confirm the responsible entity, contact details, Information Officer, purposes, lawful basis, notice text, retention schedule, vendor roles and international data flows with management/legal counsel.
- Define identity verification, due-date calculation, exception handling, secure delivery, correction/deletion execution, audit evidence, appeals and backup deletion for each request type.
- Provide MFA/recovery for staff, accountable admin roles, monitoring, incident response, protected backup storage and a tested restore process before production use.
- The existing online privacy policy is not considered approved based on source presence alone. Check its details, accessibility and deployed version through the approved legal review process.

Do not place customer identity documents, correspondence, credentials or sensitive request narratives in the local CLI history, logs or unrestricted database fields. Do not mark a request completed until the separate approved response has been performed.
