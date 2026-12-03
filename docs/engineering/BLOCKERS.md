# Management Blockers

These questions affect lawful data handling, access, commercial terms or irreversible operations; do not guess.

1. **Company/legal:** verified entity/status, registration/address, Information Officer/privacy contact, approved public particulars and legal reviewer.
2. **Enquiry data:** approve the notice version and wording, retention period, lawful basis, legal-hold approach and internal notification recipients before setting `ENQUIRY_INTAKE_ENABLED=true`. Technical controls now require explicit configuration and expire stored rows, but do not constitute legal approval.
3. **Staff/admin and account recovery:** identities to bootstrap, role assignment authority, MFA requirement, and session/audit policy. Password recovery must wait for an approved recovery channel and a verified account-email lifecycle: the current profile email is optional, editable, and unverified, so it cannot establish account ownership. Management must also decide how existing accounts are enrolled and how staff/bootstrap accounts are recovered. Do not send reset links to current profile addresses.
4. **Quotes:** approve quote numbering, currency, price list, VAT registration/tax settings, discount authority, validity/expiry, service/acceptance/payment/cancellation terms and authorized signatory. Drafts remain unapproved and cannot be sent. An internal-only PDF is marked not an offer and omits approved legal/commercial terms.
5. **Email:** approved provider/SMTP host/port/TLS, sender and recipients, credential storage/rotation, delivery/retry/bounce handling. Never send credentials in chat or commit them.
6. **Hosting/data:** target provider/region, data residency, availability/RPO/RTO, budget, backup retention and operational owner. See the preliminary [hosting evaluation](HOSTING_EVALUATION.md); it does not select a provider. Afrihost DNS/email must remain unchanged.
7. **Products:** live vs concept status and customer/support evidence for each tool/product.
8. **Release authority:** who approves merge, staging and production; access to production, CI secrets and incident notifications.
9. **CRM documents:** no private file storage or upload path exists. Before adding one, choose an approved private storage location and define allowed types/size, malware scanning, access/audit, expiry, backup and deletion handling. Do not use public web roots for customer files.
10. **Customer communications:** the current CRM timeline shows audited staff actions only. Actual email/call/message history, customer confirmations and quote delivery need approved channels, consent/retention rules, templates, delivery-state handling and access policy. Staff enquiry-alert SMTP is not a customer messaging system.
11. **Meet ingress acceptance:** verify the real host/provider firewall denies direct TCP 7880 and restricts application/administration ports before staging; prove public signaling reaches the gateway's signed-grant admission check only through Caddy `forward_auth`, and verify upstream abuse controls. The application has no separate signaling-request throttle, and repository configuration cannot prove deployed rules.
12. **Horizontal scaling:** account, Meet, export and enquiry admission controls are process-local. Before adding gateway replicas, choose and verify shared rate/concurrency controls alongside the SQLite migration and session strategy.

Until answered, keep production intake disabled and implement only reversible engineering that does not change external services.
