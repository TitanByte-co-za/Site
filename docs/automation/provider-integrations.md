# Provider integration readiness

| Provider family | Current boundary | Required connection |
| --- | --- | --- |
| Email, SMS and DM | Sandbox outbox only | Authorised operator, sender identity, templates, channel-specific permissions, send idempotency and delivery callbacks |
| CRM and calendar | Local prospect stages and externally entered event contracts | Approved tenant, scope-limited service credentials, duplicate strategies and calendar event verification |
| Payments | Signed-event shape supported in sandbox; no charging | Approved processor, verified signatures and replay controls, transaction reconciliation; card data remains with processor |
| AI | Exact match against approved FAQ corpus; escalation on misses | Approved model and retention terms, redaction, evaluation, grounded retrieval and a human-review path |
| Search Console | Read-only OAuth loopback callback prepared | Google Desktop OAuth client file, enabled API and verified TitanByte property |
| Analytics | First-party sandbox count API | Approved GA4 property and consent policy; validate events with no personal information |
| Enrichment | Self-declared service context | Approved lawful sources and provenance for every additional data item |

The optional sandbox event receiver uses an HMAC-SHA256 over the 13-digit millisecond timestamp, a literal dot and the original request bytes. Supply X-TitanByte-Timestamp and X-TitanByte-Signature. A private key of at least 32 characters is required. Events are scoped to an existing synthetic contact and duplicate keys are ignored. Verify each provider in its own adapter before normalising events. The event receiver does not handle Google authentication.
