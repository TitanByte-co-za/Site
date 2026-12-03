# Email Configuration

The mailer uses Nodemailer SMTP and a transactional SQLite outbox. Nothing is sent unless the worker is explicitly enabled. No Afrihost SMTP values or credentials are assumed, and no DNS/email records are changed.

## Required environment

- `COMPANY_OUTBOX_ENABLED=true` enables the worker. It fails startup if configuration is incomplete.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE` (`true` for implicit TLS; `false` requires STARTTLS), `SMTP_USER`, and `SMTP_PASSWORD` configure authenticated SMTP.
- `COMPANY_EMAIL_FROM` is the approved sender address/display name.
- `COMPANY_NOTIFICATION_TO` is the approved staff recipient.
- `COMPANY_PUBLIC_ORIGIN` must be an HTTPS origin such as `https://titanbyte.co.za`, with no path or credentials. Emails link to `/admin/`.
- `COMPANY_OUTBOX_INTERVAL_MS` controls polling (default 60 seconds; minimum 1 second).

Keep secrets in the selected host's secret store, never source control or logs. Verify the actual SMTP hostname, port, TLS requirement, credentials and authorized sender with Afrihost before enabling. Restrict outbound SMTP network access to the approved host where the environment supports it.

## Message and delivery behavior

The branded staff alert contains the enquiry reference and selected service plus a link to the authenticated queue. It omits the visitor's email address, phone, business name and free-text requirements. Visitor confirmation and quote delivery are not implemented. The worker claims one pending row transactionally, sends it, and records the result. SMTP ambiguity is stored as `uncertain` and is not retried automatically; this avoids duplicate alerts when an SMTP server may have accepted a message before a timeout. Administrators can explicitly acknowledge that uncertainty and queue a retry from the staff overview. That action is audited, may produce a duplicate, and only returns the item to the asynchronous queue; it does not prove or guarantee delivery.

`createMockMailTransport()` uses Nodemailer's stream transport to generate an RFC 822 message without a network connection. Integration tests inspect generated messages and simulate transport failure. No real SMTP call is made in tests. Keep `COMPANY_OUTBOX_ENABLED=false` in development and test environments.
