import { createHash, randomBytes } from 'node:crypto';
import {
  subscription,
  transact,
  requireFeature,
  today,
  addDays,
  addMonths,
} from './plans.mjs';
import { spendCredit } from './plans.mjs';
import {
  decode,
  clean,
  choice,
  entity,
  checkLimit,
  integer,
  validDate,
  fail,
  saveDocument,
  audit,
  ownedDocument,
  documentBalance,
  ledgerSql,
} from './records.mjs';
import { renderDocument, money } from './public/document.mjs';

const frequencies = {
  weekly: [7, 0],
  fortnightly: [14, 0],
  monthly: [0, 1],
  quarterly: [0, 3],
  semiannual: [0, 6],
  annual: [0, 12],
  custom: [1, 0],
};
const digest = (value) => createHash('sha256').update(value).digest('hex');
const now = () => new Date().toISOString();
const defaultOffsets = [-7, -3, 0, 3, 7, 14, 30];
const defaultTemplate =
  'Hello {{customer}},\n\nInvoice {{number}} for {{amount}} has an outstanding balance of {{balance}}. Payment is due on {{due}}.\n\n{{instructions}}\n{{link}}\n\n{{business}}';
const idOf = (value) => integer(value, 1, Number.MAX_SAFE_INTEGER, 0);
const settings = (db, bid) =>
  db.prepare('SELECT * FROM reminder_settings WHERE bid=?').get(bid) || {
    bid,
    offsets: JSON.stringify(defaultOffsets),
    template: defaultTemplate,
    enabled: 0,
  };
const queue = (db, id, key, kind) =>
  db
    .prepare(
      "INSERT OR IGNORE INTO email_jobs(document_id,job_key,kind,status,at,updated) VALUES(?,?,?,'queued',?,?)",
    )
    .run(id, key, kind, now(), now());
const nextDate = (slot) => {
  const [days, months] = frequencies[slot.frequency];
  return months
    ? addMonths(slot.next_date, months, slot.anchor)
    : addDays(
        slot.next_date,
        days * (slot.frequency === 'custom' ? slot.interval_count : 1),
      );
};
function addJobResult(db, slot, status, doc, message) {
  db.prepare(
    `INSERT INTO job_runs(schedule_id,occurrence,status,document_id,message,at) VALUES(?,?,?,?,?,?)
    ON CONFLICT(schedule_id,occurrence) DO UPDATE SET status=excluded.status,document_id=excluded.document_id,message=excluded.message,at=excluded.at`,
  ).run(slot.id, slot.next_date, status, doc, message, now());
}
export function recurringBatch(db, date = today()) {
  const due = db
    .prepare(
      "SELECT id FROM recurring WHERE status='active' AND next_date<=? ORDER BY next_date,id LIMIT 25",
    )
    .all(date);
  for (const entry of due)
    transact(db, () => {
      const slot = db
        .prepare(
          "SELECT * FROM recurring WHERE id=? AND status='active' AND next_date<=?",
        )
        .get(entry.id, date);
      if (!slot) return;
      const business = db
        .prepare('SELECT * FROM businesses WHERE id=?')
        .get(slot.bid);
      const plan = subscription(db, business.uid, date);
      const existing = db
        .prepare(
          'SELECT status FROM job_runs WHERE schedule_id=? AND occurrence=?',
        )
        .get(slot.id, slot.next_date);
      if (existing?.status === 'generated') {
        const next = nextDate(slot);
        db.prepare('UPDATE recurring SET next_date=?,status=? WHERE id=?').run(
          next,
          slot.end_date && next > slot.end_date ? 'completed' : 'active',
          slot.id,
        );
        return;
      }
      db.exec('SAVEPOINT occurrence');
      try {
        requireFeature(plan, 'recurring');
        if (
          db
            .prepare(
              'SELECT COUNT(*) AS count FROM businesses WHERE uid=? AND id<=?',
            )
            .get(business.uid, business.id).count > plan.limits.businesses
        )
          fail(
            403,
            'The business workspace is outside the current subscription allowance.',
          );
        const customer = entity(db, 'customers', slot.bid, slot.customer_id);
        if (customer.archived) fail(409, 'This customer was archived.');
        const doc = saveDocument(
          db,
          plan,
          business,
          {
            customerId: slot.customer_id,
            issue: true,
            document: {
              ...decode(slot.template),
              type: 'Invoice',
              issued: slot.next_date,
              due: addDays(slot.next_date, slot.payment_days),
            },
          },
          { date },
        );
        spendCredit(db, business.uid, 'recurring invoice', date);
        addJobResult(db, slot, 'generated', doc.id, 'Invoice issued.');
        if (slot.auto_email) queue(db, doc.id, 'issue:' + doc.id, 'invoice');
        const next = nextDate(slot);
        db.prepare('UPDATE recurring SET next_date=?, status=? WHERE id=?').run(
          next,
          slot.end_date && next > slot.end_date ? 'completed' : 'active',
          slot.id,
        );
        db.exec('RELEASE occurrence');
      } catch (error) {
        db.exec('ROLLBACK TO occurrence; RELEASE occurrence');
        const message =
          error.status && error.status < 500
            ? error.message
            : 'The invoice could not be generated. Review the schedule and retry.';
        addJobResult(db, slot, 'failed', null, message);
        db.prepare("UPDATE recurring SET status='failed' WHERE id=?").run(
          slot.id,
        );
      }
    });
}
export function reminderBatch(db, date = today()) {
  const offsets = db
    .prepare(
      'SELECT DISTINCT value FROM reminder_settings s,json_each(s.offsets) WHERE s.enabled=1 ORDER BY value',
    )
    .all();
  for (const { value: offset } of offsets) {
    const due = addDays(date, -offset);
    const rows = db
      .prepare(
        ledgerSql +
          ` JOIN reminder_settings s ON s.bid=d.bid AND s.enabled=1
      JOIN businesses b ON b.id=d.bid
      JOIN subscriptions sub ON sub.uid=b.uid AND sub.plan IN ('pro','elite') AND sub.starts<=? AND sub.ends>?
      JOIN customers c ON c.id=d.customer_id AND c.archived=0 AND c.email<>'' AND json_extract(c.details,'$.reminders')=1
      WHERE d.kind='Invoice' AND d.status IN ('issued','sent') AND d.archived=0 AND d.due=?
      AND d.total>COALESCE((SELECT SUM(p.cents) FROM payments p LEFT JOIN reversals r ON r.payment_id=p.id WHERE p.document_id=d.id AND r.payment_id IS NULL),0)
       +COALESCE((SELECT SUM(n.cents) FROM credit_notes n WHERE n.document_id=d.id),0)
      AND EXISTS(SELECT 1 FROM json_each(s.offsets) WHERE value=?)
      AND NOT EXISTS(SELECT 1 FROM email_jobs j WHERE j.job_key='reminder:'||d.id||':'||?)
      ORDER BY d.id LIMIT 25`,
      )
      .all(date, date, due, offset, date);
    for (const row of rows) {
      const b = db
        .prepare('SELECT uid FROM businesses WHERE id=?')
        .get(row.bid);
      if (
        documentBalance(row) > 0 &&
        subscription(db, b.uid, date).features.includes('reminders')
      )
        queue(db, row.id, 'reminder:' + row.id + ':' + date, 'reminder');
    }
  }
}
function deliveryConfig() {
  const {
    STUDIO_MAIL_URL: url,
    STUDIO_MAIL_TOKEN: token,
    STUDIO_PUBLIC_URL: origin,
    STUDIO_MAIL_FROM: from,
  } = process.env;
  try {
    if (
      !token ||
      !from ||
      new URL(url).protocol !== 'https:' ||
      new URL(origin).protocol !== 'https:'
    )
      return null;
  } catch {
    return null;
  }
  return { url, token, origin: new URL(origin).origin, from };
}
function payload(db, job, config, timestamp) {
  const owner = db
    .prepare(
      'SELECT b.uid,b.name,b.id,b.details FROM documents d JOIN businesses b ON b.id=d.bid WHERE d.id=?',
    )
    .get(job.document_id);
  const plan = subscription(db, owner.uid);
  if (
    !plan.features.includes('reminders') ||
    db
      .prepare('SELECT COUNT(*) AS count FROM businesses WHERE uid=? AND id<=?')
      .get(owner.uid, owner.id).count > plan.limits.businesses
  )
    return null;
  const row = ownedDocument(db, owner.id, job.document_id);
  if (
    row.archived ||
    !['issued', 'sent'].includes(row.status) ||
    !documentBalance(row)
  )
    return null;
  const to = row.customer_id
    ? entity(db, 'customers', owner.id, row.customer_id)
    : null;
  const profile = decode(owner.details);
  const settingsRow = settings(db, owner.id);
  if (
    !to?.email ||
    to.archived ||
    !decode(to.details).reminders ||
    (job.kind === 'reminder' &&
      !settingsRow.enabled &&
      !job.job_key.startsWith('manual:'))
  )
    return null;
  const date = today();
  const daily = db
    .prepare(
      `SELECT COUNT(*) AS count FROM email_jobs j JOIN documents d ON d.id=j.document_id
     WHERE d.bid=? AND j.status IN ('accepted','sending') AND j.updated>=? AND j.id<>?`,
    )
    .get(owner.id, timestamp.slice(0, 10), job.id).count;
  if (daily >= 50) return null;
  const token = randomBytes(32).toString('hex');
  db.prepare('INSERT INTO invoice_links VALUES(?,?,?)').run(
    digest(token),
    row.id,
    addDays(date, 14),
  );
  const values = {
    customer: to.name,
    number: row.number,
    amount: money(row.total, row.currency),
    balance: money(documentBalance(row), row.currency),
    due: row.due,
    business: owner.name,
    instructions: profile.paymentInstructions,
    link: config.origin + '/api/invoice-link/' + token,
  };
  const template =
    job.kind === 'invoice'
      ? 'Hello {{customer}},\n\nYour invoice {{number}} is ready.\n{{link}}\n\n{{business}}'
      : settingsRow.template;
  return {
    from: config.from,
    to: to.email,
    subject:
      (job.kind === 'invoice' ? 'Invoice ' : 'Payment reminder for ') +
      row.number,
    text: template.replace(/\{\{(\w+)\}\}/g, (match, key) =>
      Object.hasOwn(values, key) ? values[key] : match,
    ),
  };
}
export async function deliver(db, config, send = fetch) {
  const instant = now();
  db.prepare(
    "UPDATE email_jobs SET status='uncertain',updated=? WHERE status='sending' AND updated<?",
  ).run(instant, new Date(Date.now() - 120000).toISOString());
  if (!config) return;
  const pending = db
    .prepare(
      "SELECT * FROM email_jobs WHERE status='queued' ORDER BY id LIMIT 10",
    )
    .all();
  for (const job of pending) {
    const message = transact(db, () => {
      if (
        !db
          .prepare(
            "UPDATE email_jobs SET status='sending',updated=? WHERE id=? AND status='queued'",
          )
          .run(now(), job.id).changes
      )
        return null;
      const data = payload(db, job, config, instant);
      if (!data)
        db.prepare(
          "UPDATE email_jobs SET status='skipped',updated=? WHERE id=?",
        ).run(now(), job.id);
      return data;
    });
    if (!message) continue;
    let state = 'uncertain';
    try {
      const response = await send(config.url, {
        method: 'POST',
        redirect: 'error',
        signal: AbortSignal.timeout(10000),
        headers: {
          Authorization: 'Bearer ' + config.token,
          'Content-Type': 'application/json',
          'Idempotency-Key': 'titanbyte-email-' + job.id,
        },
        body: JSON.stringify(message),
      });
      state = response.ok ? 'accepted' : 'failed';
      await response.body?.cancel();
    } catch {
      /* Delivery outcome might be ambiguous after a timeout. */
    }
    transact(db, () => {
      db.prepare(
        "UPDATE email_jobs SET status=?,updated=? WHERE id=? AND status='sending'",
      ).run(state, now(), job.id);
      if (state === 'accepted' && job.kind === 'invoice')
        db.prepare(
          "UPDATE documents SET status='sent' WHERE id=? AND status='issued'",
        ).run(job.document_id);
    });
  }
}
export function installAutomation(app, routes, db, base) {
  app.get('/api/invoice-link/:token', (req, res) => {
    const token = req.params.token;
    if (!/^[a-f0-9]{64}$/.test(token)) return res.sendStatus(404);
    const row = db
      .prepare(
        "SELECT d.snapshot,b.uid FROM invoice_links l JOIN documents d ON d.id=l.document_id JOIN businesses b ON b.id=d.bid WHERE l.token_hash=? AND l.expires>? AND d.status IN ('issued','sent')",
      )
      .get(digest(token), today());
    if (!row) return res.sendStatus(404);
    const watermark = subscription(db, row.uid).features.includes(
      'watermarkRemoval',
    )
      ? ''
      : '<footer>Created with TitanByte Invoice Studio</footer>';
    res
      .set({
        'Cache-Control': 'no-store',
        'Referrer-Policy': 'no-referrer',
        'X-Robots-Tag': 'noindex, nofollow',
        'Content-Security-Policy':
          "default-src 'none'; img-src data:; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'",
      })
      .type('html')
      .send(
        '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Invoice</title>' +
          renderDocument(decode(row.snapshot)) +
          watermark +
          '</html>',
      );
  });
  const path = base + '/recurring';
  routes.get(path, (req, res) => {
    requireFeature(req.plan, 'recurring');
    const page = integer(req.query.page, 1, 100000, 1);
    const schedules = db
      .prepare(
        'SELECT id,customer_id,next_date,end_date,frequency,interval_count,status,auto_email,payment_days FROM recurring WHERE bid=? ORDER BY id DESC LIMIT 31 OFFSET ?',
      )
      .all(req.biz.id, (page - 1) * 30);
    const results = db
      .prepare(
        'SELECT j.* FROM job_runs j JOIN recurring s ON s.id=j.schedule_id WHERE s.bid=? ORDER BY j.at DESC LIMIT 30',
      )
      .all(req.biz.id);
    res.json({
      schedules: schedules.slice(0, 30),
      more: schedules.length > 30,
      page,
      results,
      mailConfigured: Boolean(deliveryConfig()),
    });
  });
  routes.get(path + '/:id', (req, res) => {
    requireFeature(req.plan, 'recurring');
    const { template, ...record } = entity(
      db,
      'recurring',
      req.biz.id,
      idOf(req.params.id),
    );
    res.json(record);
  });
  const upsert = (req, res) =>
    res.json(
      transact(db, () => {
        requireFeature(req.plan, 'recurring');
        const body = req.body || {};
        const current = req.params.id
          ? entity(db, 'recurring', req.biz.id, idOf(req.params.id))
          : null;
        const frequency = choice(
          body.frequency,
          Object.keys(frequencies),
          'monthly',
        );
        const start = body.start || today();
        const end = body.end || '';
        const customer = entity(
          db,
          'customers',
          req.biz.id,
          idOf(body.customerId),
        );
        const document = ownedDocument(db, req.biz.id, idOf(body.documentId));
        if (
          customer.archived ||
          document.kind !== 'Invoice' ||
          !validDate(start) ||
          start < today() ||
          (end && (!validDate(end) || end < start))
        )
          fail(
            400,
            'Choose an active customer, an invoice template and a valid future date range.',
          );
        if (!current || current.status !== 'active') activeLimit(db, req);
        const fields = [
          customer.id,
          start,
          end,
          frequency,
          integer(body.intervalCount, 1, 365, 30),
          Number(start.slice(8)),
          document.snapshot,
          body.autoEmail === true ? 1 : 0,
          integer(body.paymentDays, 0, 365, 30),
          document.id,
        ];
        const result = current
          ? db
              .prepare(
                "UPDATE recurring SET customer_id=?,next_date=?,end_date=?,frequency=?,interval_count=?,anchor=?,template=?,auto_email=?,payment_days=?,template_document_id=?,status='active' WHERE id=? RETURNING id",
              )
              .get(...fields, current.id)
          : db
              .prepare(
                "INSERT INTO recurring(customer_id,next_date,end_date,frequency,interval_count,anchor,template,auto_email,payment_days,template_document_id,bid,status) VALUES(?,?,?,?,?,?,?,?,?,?,?,'active') RETURNING id",
              )
              .get(...fields, req.biz.id);
        audit(db, req.biz.id, 'recurring.saved', result.id);
        return result;
      }),
    );
  routes.post(path, upsert);
  routes.put(path + '/:id', upsert);
  function activeLimit(db, req) {
    const count = db
      .prepare(
        "SELECT COUNT(*) AS count FROM recurring s JOIN businesses b ON b.id=s.bid WHERE b.uid=? AND s.status='active'",
      )
      .get(req.user.id).count;
    checkLimit(req.plan, 'recurring', count);
  }
  routes.post(path + '/:id/status', (req, res) =>
    res.json(
      transact(db, () => {
        requireFeature(req.plan, 'recurring');
        const row = entity(db, 'recurring', req.biz.id, idOf(req.params.id));
        const status = choice(
          req.body?.status,
          ['active', 'paused', 'cancelled'],
          '',
        );
        if (!status || ['cancelled', 'completed'].includes(row.status))
          fail(409, 'This schedule cannot change status.');
        if (status === 'active' && row.status !== 'active')
          activeLimit(db, req);
        db.prepare('UPDATE recurring SET status=? WHERE id=?').run(
          status,
          row.id,
        );
        audit(db, req.biz.id, 'recurring.' + status, row.id);
        return { status };
      }),
    ),
  );
  const reminder = base + '/reminders';
  routes.get(reminder, (req, res) => {
    requireFeature(req.plan, 'reminders');
    const record = settings(db, req.biz.id);
    const log = db
      .prepare(
        'SELECT j.id,j.kind,j.status,j.at,j.updated,d.number FROM email_jobs j JOIN documents d ON d.id=j.document_id WHERE d.bid=? ORDER BY j.id DESC LIMIT 50',
      )
      .all(req.biz.id);
    res.json({
      ...record,
      offsets: decode(record.offsets),
      log,
      mailConfigured: Boolean(deliveryConfig()),
    });
  });
  routes.put(reminder, (req, res) =>
    res.json(
      transact(db, () => {
        requireFeature(req.plan, 'reminders');
        const offsets = Array.isArray(req.body?.offsets)
          ? [...new Set(req.body.offsets)]
          : [];
        const template = clean(req.body?.template, 4000);
        if (
          !offsets.length ||
          offsets.length > 15 ||
          offsets.some((n) => !Number.isInteger(n) || Math.abs(n) > 90) ||
          !template
        )
          fail(
            400,
            'Set up to 15 reminder offsets between −90 and 90 days and provide an email template.',
          );
        db.prepare(
          'INSERT INTO reminder_settings VALUES(?,?,?,?) ON CONFLICT(bid) DO UPDATE SET offsets=excluded.offsets,template=excluded.template,enabled=excluded.enabled',
        ).run(
          req.biz.id,
          JSON.stringify(offsets),
          template,
          req.body.enabled === true ? 1 : 0,
        );
        audit(db, req.biz.id, 'reminders.updated', req.biz.id);
        return { saved: true };
      }),
    ),
  );
  routes.post(reminder + '/:id/send', (req, res) =>
    res.status(202).json(
      transact(db, () => {
        requireFeature(req.plan, 'reminders');
        if (!deliveryConfig())
          fail(503, 'Email delivery needs a configured provider.');
        const row = ownedDocument(db, req.biz.id, idOf(req.params.id));
        if (
          row.kind !== 'Invoice' ||
          row.archived ||
          !['issued', 'sent'].includes(row.status) ||
          !documentBalance(row)
        )
          fail(409, 'This invoice has no payable balance.');
        const result = queue(
          db,
          row.id,
          'manual:' + row.id + ':' + today(),
          'reminder',
        );
        if (!result.changes)
          fail(
            409,
            'A manual reminder was already queued for this invoice today.',
          );
        return { status: 'queued' };
      }),
    ),
  );
  routes.post(reminder + '/:id/cancel', (req, res) =>
    res.json(
      transact(db, () => {
        requireFeature(req.plan, 'reminders');
        const result = db
          .prepare(
            "UPDATE email_jobs SET status='cancelled',updated=? WHERE id=? AND status='queued' AND document_id IN (SELECT id FROM documents WHERE bid=?)",
          )
          .run(now(), idOf(req.params.id), req.biz.id);
        if (!result.changes) fail(404, 'Queued reminder not found.');
        return { status: 'cancelled' };
      }),
    ),
  );
  let busy = false;
  return async () => {
    if (busy) return;
    busy = true;
    try {
      const date = today();
      recurringBatch(db, date);
      reminderBatch(db, date);
      await deliver(db, deliveryConfig());
      db.prepare('DELETE FROM invoice_links WHERE expires<=?').run(date);
    } catch {
      console.error('Invoice Studio scheduled processing failed.');
    } finally {
      busy = false;
    }
  };
}
