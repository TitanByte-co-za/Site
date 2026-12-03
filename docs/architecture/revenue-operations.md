# Revenue operations

The shared Node gateway serves static HTML and the existing Studios and Meet. A separate revenue module uses namespaced tables in the same SQLite database. In sandbox the pathway is static service page → test enquiry → contact and immutable event → scheduled jobs → opportunity and sandbox outbox → protected operator reporting. The existing project enquiry route and email fallback remain available.

The runtime serves 25 definitions, deterministic approved FAQ retrieval, consent controls, cancellation checks, retry, dead-letter recovery and a weekly Johannesburg report job. All outbound actions currently record a simulated result. Internal enrichment uses self-declared service context and notes are queued for human review. Calendars, external CRM, checkout, trained models, email, SMS and messaging vendors require adapters and approval.

Protected operations reuse the existing HTTP-only account sessions over HTTPS in production and a separately configured username allowlist for operator permissions. The prototype is single-organisation. A live CRM requires operating roles, approved access reviews, retention and backup controls. See the [activation guide](../automation/activation-guide.md).
