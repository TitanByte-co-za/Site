import nodemailer from 'nodemailer';
import { transact } from './plans.mjs';

const emailPattern = /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/;
const validAddress = (value) =>
  typeof value === 'string' &&
  value.length <= 254 &&
  !/[\r\n]/.test(value) &&
  (emailPattern.test(value) ||
    (/^[^<>]{1,100}<[^<>]+>$/.test(value) &&
      emailPattern.test(value.slice(value.indexOf('<') + 1, -1).trim())));
const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ],
  );
const active = new WeakSet();

export function smtpSettings(env = process.env) {
  const {
    SMTP_HOST,
    SMTP_PORT,
    SMTP_SECURE,
    SMTP_USER,
    SMTP_PASSWORD,
    COMPANY_EMAIL_FROM,
    COMPANY_NOTIFICATION_TO,
  } = env;
  if (
    !SMTP_HOST ||
    !SMTP_PORT ||
    !SMTP_USER ||
    !SMTP_PASSWORD ||
    !COMPANY_EMAIL_FROM ||
    !COMPANY_NOTIFICATION_TO
  )
    return null;
  const port = Number(SMTP_PORT);
  if (
    !/^[a-z0-9.-]+$/i.test(SMTP_HOST) ||
    !Number.isSafeInteger(port) ||
    port < 1 ||
    port > 65535 ||
    !['true', 'false'].includes(SMTP_SECURE) ||
    !validAddress(COMPANY_EMAIL_FROM) ||
    !validAddress(COMPANY_NOTIFICATION_TO)
  )
    throw new Error('SMTP configuration is invalid.');
  return {
    host: SMTP_HOST,
    port,
    secure: SMTP_SECURE === 'true',
    user: SMTP_USER,
    password: SMTP_PASSWORD,
    from: COMPANY_EMAIL_FROM,
    to: COMPANY_NOTIFICATION_TO,
  };
}

export function createSmtpTransport(env = process.env) {
  const settings = smtpSettings(env);
  if (!settings) return null;
  return nodemailer.createTransport({
    host: settings.host,
    port: settings.port,
    secure: settings.secure,
    requireTLS: !settings.secure,
    auth: { user: settings.user, pass: settings.password },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

export function createMockMailTransport() {
  return nodemailer.createTransport({
    streamTransport: true,
    buffer: true,
    newline: 'windows',
  });
}

export function renderEnquiryNotification(enquiry, origin) {
  const base = new URL(origin);
  if (
    !['https:', 'http:'].includes(base.protocol) ||
    base.username ||
    base.password
  )
    throw new Error('A valid public origin is required.');
  const link = new URL('/admin/', base).toString();
  const reference = esc(enquiry.reference),
    service = esc(enquiry.service);
  return {
    subject: `New TitanByte enquiry ${enquiry.reference}`,
    text: `A new enquiry is waiting in the TitanByte staff queue.\n\nReference: ${enquiry.reference}\nService: ${enquiry.service}\n\nOpen the staff workspace: ${link}\n`,
    html: `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>New TitanByte enquiry</title><body><main><h1>TitanByte enquiry</h1><p>A new enquiry is waiting in the staff queue.</p><dl><dt>Reference</dt><dd>${reference}</dd><dt>Service</dt><dd>${service}</dd></dl><p><a href="${esc(link)}">Open the staff workspace</a></p></main></body></html>`,
  };
}

export async function deliverCompanyOutbox(
  db,
  { from, to, origin, transport, limit = 10 } = {},
) {
  if (active.has(db)) return { sent: 0, failed: 0, uncertain: 0, busy: true };
  if (!transport || !validAddress(from) || !validAddress(to) || !origin)
    return { sent: 0, failed: 0, uncertain: 0, configured: false };
  const base = new URL(origin);
  if (
    !['https:', 'http:'].includes(base.protocol) ||
    base.username ||
    base.password
  )
    return { sent: 0, failed: 0, uncertain: 0, configured: false };
  if (!Number.isSafeInteger(limit) || limit < 1 || limit > 100)
    throw new Error('Outbox limit must be between 1 and 100.');
  active.add(db);
  const result = { sent: 0, failed: 0, uncertain: 0, configured: true };
  try {
    const now = new Date().toISOString();
    const stale = new Date(Date.now() - 120000).toISOString();
    transact(db, () => {
      const interrupted = db
        .prepare(
          "SELECT id FROM company_notification_outbox WHERE status='sending' AND updated_at<?",
        )
        .all(stale);
      for (const row of interrupted) {
        const changed = db
          .prepare(
            "UPDATE company_notification_outbox SET status='uncertain',last_error_category='interrupted',updated_at=? WHERE id=? AND status='sending' AND updated_at<?",
          )
          .run(now, row.id, stale).changes;
        if (changed) {
          db.prepare(
            'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(NULL,?,?,?,?)',
          ).run('notification.interrupted', 'notification', row.id, now);
        }
      }
    });
    const pending = db
      .prepare(
        `SELECT o.id,o.enquiry_id,e.reference,e.service FROM company_notification_outbox o JOIN company_enquiries e ON e.id=o.enquiry_id
      WHERE o.status='pending' ORDER BY o.id LIMIT ?`,
      )
      .all(limit);
    for (const row of pending) {
      const claimed = transact(
        db,
        () =>
          db
            .prepare(
              "UPDATE company_notification_outbox SET status='sending',attempts=attempts+1,updated_at=? WHERE id=? AND status='pending'",
            )
            .run(new Date().toISOString(), row.id).changes,
      );
      if (!claimed) continue;
      let state = 'sent',
        category = null;
      try {
        const content = renderEnquiryNotification(row, origin),
          info = await transport.sendMail({
            from,
            to,
            ...content,
            headers: { 'X-TitanByte-Outbox-ID': String(row.id) },
          });
        if (info.rejected?.length) {
          state = info.accepted?.length ? 'uncertain' : 'failed';
          category = 'recipient_rejected';
        }
      } catch (error) {
        state = 'uncertain';
        category = /auth|credential/i.test(String(error?.code || ''))
          ? 'authentication'
          : 'transport';
      }
      transact(db, () => {
        db.prepare(
          "UPDATE company_notification_outbox SET status=?,last_error_category=?,updated_at=? WHERE id=? AND status='sending'",
        ).run(state, category, new Date().toISOString(), row.id);
        db.prepare(
          'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(NULL,?,?,?,?)',
        ).run(
          'notification.' + state,
          'notification',
          row.id,
          new Date().toISOString(),
        );
      });
      result[state]++;
    }
    return result;
  } finally {
    active.delete(db);
  }
}
