import {
  activeAddons,
  bundleOptions,
  includedMeetMinutes,
  meetAllowance,
  signatureAllowance,
} from './bundles.mjs';
import express from 'express';
import {
  plans,
  subscription,
  allowance,
  today,
  transact,
  requireFeature,
} from './plans.mjs';
import {
  decode,
  json,
  clean,
  integer,
  checkLimit,
  business,
  entity,
  audit,
  businessDetails,
  customerDetails,
  catalogueDetails,
  rowView,
  documentView,
  ownedDocument,
  saveDocument,
  ledgerSql,
  recordPayment,
  creditNote,
  fail,
} from './records.mjs';
import { installReports } from './reports.mjs';
import { installAutomation } from './automation.mjs';

const publicPlans = Object.entries(plans).map(([key, plan]) => ({
  key,
  ...plan,
  bestValue: key === 'pro',
  addons: bundleOptions[key],
  includedMeetMinutes,
}));
const pageSize = 30;
const idOf = (value) => integer(value, 1, Number.MAX_SAFE_INTEGER, 0);
export function installWorkspace(app, db, account, exportPdf) {
  app.get('/api/plans', (_req, res) => res.json(publicPlans));
  const routes = express.Router();
  routes.use((req, res, next) => {
    req.user = account(req);
    if (!req.user)
      return res.status(401).json({ error: 'Sign in to use Invoice Studio.' });
    req.plan = subscription(db, req.user.id);
    next();
  });
  routes.get('/account', (req, res) => {
    const credit = allowance(db, req.user.id);
    const businesses = db
      .prepare('SELECT id,name FROM businesses WHERE uid=? ORDER BY id LIMIT 5')
      .all(req.user.id);
    const history = db
      .prepare(
        `SELECT day,bucket,purpose FROM (
          SELECT day,bucket,purpose,created AS happened,id AS sequence,0 AS source
          FROM credit_exports WHERE uid=?
          UNION ALL
          SELECT date(created,'+2 hours'),'signature pack','Email Signature Studio official HTML',created,id,1
          FROM signature_addon_exports WHERE uid=?
        ) ORDER BY happened DESC,source DESC,sequence DESC LIMIT 30`,
      )
      .all(req.user.id, req.user.id);
    const failures = db
      .prepare(
        "SELECT COUNT(*) AS count FROM recurring s JOIN businesses b ON b.id=s.bid WHERE b.uid=? AND s.status='failed'",
      )
      .get(req.user.id).count;
    const addons = activeAddons(db, req.user.id, credit.plan.key);
    const meet = meetAllowance(db, req.user.id);
    const signatureExtra = signatureAllowance(db, req.user.id).extra;
    res.json({
      credit,
      businesses,
      history,
      plans: publicPlans,
      failures,
      addons,
      meet,
      signatureExtra,
    });
  });
  routes.get('/history/:kind', (req, res) => {
    const tables = {
      businesses: 'businesses',
      customers: 'customers',
      catalogue: 'catalogue',
      documents: 'documents',
      payments: 'payments',
      reversals: 'reversals',
      credits: 'credit_notes',
      recurring: 'recurring',
      reminders: 'reminder_settings',
      jobs: 'job_runs',
      emails: 'email_jobs',
      versions: 'document_versions',
    };
    const type = req.params.kind;
    if (!Object.hasOwn(tables, type)) fail(404, 'History category not found.');
    const table = tables[type];
    const foreign = ['payments', 'versions', 'emails'].includes(type);
    const join =
      type === 'businesses'
        ? ''
        : foreign
          ? ' JOIN documents d ON d.id=r.document_id JOIN businesses b ON b.id=d.bid'
          : type === 'jobs'
            ? ' JOIN recurring s ON s.id=r.schedule_id JOIN businesses b ON b.id=s.bid'
            : type === 'reversals'
              ? ' JOIN payments p ON p.id=r.payment_id JOIN documents d ON d.id=p.document_id JOIN businesses b ON b.id=d.bid'
              : ' JOIN businesses b ON b.id=r.bid';
    const where = type === 'businesses' ? 'r.uid' : 'b.uid';
    const page = integer(req.query.page, 1, 100000, 1);
    const result = db
      .prepare(
        'SELECT r.* FROM ' +
          table +
          ' r' +
          join +
          ' WHERE ' +
          where +
          '=? ORDER BY r.rowid LIMIT ? OFFSET ?',
      )
      .all(req.user.id, pageSize, (page - 1) * pageSize);
    res.json({
      records: result,
      page,
      personal:
        type === 'businesses'
          ? db.prepare('SELECT * FROM profiles WHERE uid=?').get(req.user.id)
          : undefined,
    });
  });
  routes.post('/privacy', (req, res) => {
    const detail = clean(req.body?.detail, 2000);
    if (!detail)
      fail(400, 'Describe what you would like corrected or deleted.');
    const request = transact(db, () => {
      if (
        db
          .prepare(
            "SELECT 1 FROM privacy_requests WHERE uid=? AND status='pending'",
          )
          .get(req.user.id)
      )
        fail(409, 'You already have a pending privacy request.');
      return db
        .prepare(
          'INSERT INTO privacy_requests(uid,action,at,detail) VALUES(?,?,?,?) RETURNING id,status',
        )
        .get(
          req.user.id,
          req.body?.action === 'correction' ? 'correction' : 'deletion',
          new Date().toISOString(),
          detail,
        );
    });
    res.status(201).json(request);
  });
  routes.post('/businesses', (req, res) =>
    res.status(201).json(
      transact(db, () => {
        requireFeature(req.plan, 'manage');
        checkLimit(
          req.plan,
          'businesses',
          db
            .prepare('SELECT COUNT(*) AS count FROM businesses WHERE uid=?')
            .get(req.user.id).count,
        );
        const name = clean(req.body?.name);
        if (!name) fail(400, 'Enter a business name.');
        const id = Number(
          db
            .prepare('INSERT INTO businesses(uid,name,details) VALUES(?,?,?)')
            .run(req.user.id, name, json(businessDetails(req.body)))
            .lastInsertRowid,
        );
        audit(db, id, 'business.created', id);
        return { id, name };
      }),
    ),
  );
  routes.use('/businesses/:bid', (req, _res, next) => {
    requireFeature(req.plan, 'manage');
    req.biz = business(db, req.user.id, idOf(req.params.bid));
    const accessible = db
      .prepare('SELECT id FROM businesses WHERE uid=? ORDER BY id LIMIT ?')
      .all(req.user.id, req.plan.limits.businesses);
    if (!accessible.some((row) => row.id === req.biz.id))
      fail(
        403,
        'This archived workspace remains available through Settings → Historical data.',
      );
    next();
  });
  const base = '/businesses/:bid';
  routes.get(base, (req, res) => res.json(rowView(req.biz)));
  routes.put(base, (req, res) =>
    res.json(
      transact(db, () => {
        const name = clean(req.body?.name);
        if (!name) fail(400, 'Enter a business name.');
        const details = businessDetails(req.body);
        db.prepare('UPDATE businesses SET name=?,details=? WHERE id=?').run(
          name,
          json(details),
          req.biz.id,
        );
        audit(db, req.biz.id, 'business.updated', req.biz.id);
        return { name, details };
      }),
    ),
  );
  for (const [table, build, field] of [
    ['customers', customerDetails, 'email'],
    ['catalogue', catalogueDetails, 'sku'],
  ]) {
    const url = base + '/' + table;
    routes.get(url, (req, res) => {
      const search = '%' + clean(req.query.q, 100) + '%';
      const page = integer(req.query.page, 1, 100000, 1);
      const order =
        req.query.sort === 'recent' ? 'id DESC' : 'name COLLATE NOCASE,id';
      const rows = db
        .prepare(
          'SELECT * FROM ' +
            table +
            ' WHERE bid=? AND archived=? AND (name LIKE ? OR ' +
            field +
            ' LIKE ?) ORDER BY ' +
            order +
            ' LIMIT ? OFFSET ?',
        )
        .all(
          req.biz.id,
          req.query.archived === '1' ? 1 : 0,
          search,
          search,
          pageSize + 1,
          (page - 1) * pageSize,
        );
      res.json({
        records: rows.slice(0, pageSize).map(rowView),
        more: rows.length > pageSize,
        page,
      });
    });
    const write = (req, res) =>
      res.json(
        transact(db, () => {
          const body = req.body || {};
          const record = req.params.id
            ? entity(db, table, req.biz.id, idOf(req.params.id))
            : null;
          const name = clean(body.name);
          if (!name) fail(400, 'Enter a name.');
          const code = clean(body[field], 200);
          if (
            field === 'email' &&
            code &&
            !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(code)
          )
            fail(400, 'Enter a valid email address.');
          if (
            !record &&
            db
              .prepare(
                'SELECT COUNT(*) AS count FROM ' + table + ' WHERE bid=?',
              )
              .get(req.biz.id).count >= 10000
          )
            fail(409, 'The storage limit for these records has been reached.');
          const archived = body.archived === true ? 1 : 0;
          if (!archived && (!record || record.archived))
            checkLimit(
              req.plan,
              table,
              db
                .prepare(
                  'SELECT COUNT(*) AS count FROM ' +
                    table +
                    ' WHERE bid=? AND archived=0',
                )
                .get(req.biz.id).count,
            );
          if (
            table === 'customers' &&
            !archived &&
            db
              .prepare(
                "SELECT 1 FROM customers WHERE bid=? AND archived=0 AND id<>? AND ((email<>'' AND email=? COLLATE NOCASE) OR (name=? COLLATE NOCASE AND email=? COLLATE NOCASE))",
              )
              .get(req.biz.id, record?.id ?? 0, code, name, code)
          )
            fail(409, 'A customer with this email or name already exists.');
          const data = build(body);
          const result = record
            ? db
                .prepare(
                  'UPDATE ' +
                    table +
                    ' SET name=?,' +
                    field +
                    '=?,details=?,archived=? WHERE id=? RETURNING *',
                )
                .get(name, code, json(data), archived, record.id)
            : db
                .prepare(
                  'INSERT INTO ' +
                    table +
                    '(name,' +
                    field +
                    ',details,archived,bid) VALUES(?,?,?,?,?) RETURNING *',
                )
                .get(name, code, json(data), archived, req.biz.id);
          audit(
            db,
            req.biz.id,
            table + (archived ? '.archived' : record ? '.updated' : '.created'),
            result.id,
          );
          return rowView(result);
        }),
      );
    routes.post(url, write);
    routes.put(url + '/:id', write);
  }
  const docUrl = base + '/documents';
  routes.get(docUrl, (req, res) => {
    const page = integer(req.query.page, 1, 100000, 1);
    const query = '%' + clean(req.query.q, 100) + '%';
    const kind = req.query.kind === 'Quote' ? 'Quote' : 'Invoice';
    const status = clean(req.query.status);
    const current = today();
    const rows = db
      .prepare(
        'SELECT * FROM (' +
          ledgerSql +
          " WHERE d.bid=? AND d.kind=? AND d.archived=? AND (COALESCE(d.number,'Draft') LIKE ? OR json_extract(d.snapshot,'$.to') LIKE ?) AND (?=0 OR d.customer_id=?)) WHERE ?='' OR (CASE WHEN kind='Quote' OR status NOT IN ('issued','sent') THEN status WHEN total<=paid+credited THEN CASE WHEN paid>0 THEN 'paid' ELSE 'credited' END WHEN due<>'' AND due<? THEN 'overdue' WHEN paid>0 THEN 'partially paid' ELSE status END)=? ORDER BY id DESC LIMIT ? OFFSET ?",
      )
      .all(
        req.biz.id,
        kind,
        req.query.archived === '1' ? 1 : 0,
        query,
        query,
        idOf(req.query.customer),
        idOf(req.query.customer),
        status,
        current,
        status,
        pageSize + 1,
        (page - 1) * pageSize,
      );
    res.json({
      records: rows.slice(0, pageSize).map(documentView),
      more: rows.length > pageSize,
      page,
    });
  });
  routes.get(docUrl + '/:id', (req, res) => {
    const row = ownedDocument(db, req.biz.id, idOf(req.params.id));
    const versions = db
      .prepare(
        'SELECT id,at FROM document_versions WHERE document_id=? ORDER BY id DESC LIMIT 50',
      )
      .all(row.id);
    const payments = db
      .prepare(
        'SELECT p.*,r.reversed_on,r.reason AS reversal_reason FROM payments p LEFT JOIN reversals r ON r.payment_id=p.id WHERE p.document_id=? ORDER BY p.id DESC LIMIT 100',
      )
      .all(row.id);
    const notes = db
      .prepare(
        'SELECT * FROM credit_notes WHERE document_id=? ORDER BY id DESC LIMIT 100',
      )
      .all(row.id);
    res.json({
      ...documentView(row),
      document: decode(row.snapshot),
      versions,
      payments,
      notes,
    });
  });
  routes.get(docUrl + '/:id/versions/:version', (req, res) => {
    const row = ownedDocument(db, req.biz.id, idOf(req.params.id));
    const version = db
      .prepare(
        'SELECT at,snapshot FROM document_versions WHERE document_id=? AND id=?',
      )
      .get(row.id, idOf(req.params.version));
    if (!version) fail(404, 'Version not found.');
    res.json({ at: version.at, document: decode(version.snapshot) });
  });
  const writeDoc = (req, res) =>
    res.json(
      transact(db, () =>
        documentView(
          saveDocument(db, req.plan, req.biz, req.body || {}, {
            id: idOf(req.params.id) || null,
          }),
        ),
      ),
    );
  routes.post(docUrl, writeDoc);
  routes.put(docUrl + '/:id', writeDoc);
  routes.post(docUrl + '/:id/action', (req, res) =>
    res.json(
      transact(db, () => {
        const doc = ownedDocument(db, req.biz.id, idOf(req.params.id));
        const action = req.body?.action;
        if (action === 'duplicate' || action === 'convert') {
          const convert = action === 'convert';
          if (
            convert &&
            (doc.kind !== 'Quote' ||
              doc.status !== 'issued' ||
              db.prepare('SELECT 1 FROM documents WHERE source=?').get(doc.id))
          )
            fail(
              409,
              'This quotation cannot be converted again or is not issued.',
            );
          const kind = convert ? 'Invoice' : doc.kind;
          return documentView(
            saveDocument(
              db,
              req.plan,
              req.biz,
              {
                kind,
                customerId: doc.customer_id,
                document: {
                  ...decode(doc.snapshot),
                  type: kind,
                  issued: today(),
                  due: '',
                },
              },
              { source: convert ? doc.id : null },
            ),
          );
        }
        if (action === 'archive')
          db.prepare('UPDATE documents SET archived=1 WHERE id=?').run(doc.id);
        else if (action === 'restore') {
          if (doc.archived)
            checkLimit(
              req.plan,
              'documents',
              db
                .prepare(
                  'SELECT COUNT(*) AS count FROM documents WHERE bid=? AND archived=0',
                )
                .get(req.biz.id).count,
            );
          db.prepare('UPDATE documents SET archived=0 WHERE id=?').run(doc.id);
        } else if (action === 'sent' && doc.status === 'issued')
          db.prepare("UPDATE documents SET status='sent' WHERE id=?").run(
            doc.id,
          );
        else if (
          ['cancelled', 'void'].includes(action) &&
          ['draft', 'issued', 'sent'].includes(doc.status) &&
          !doc.paid &&
          !doc.credited
        )
          db.prepare('UPDATE documents SET status=? WHERE id=?').run(
            action,
            doc.id,
          );
        else fail(409, 'This status change is unavailable for the document.');
        audit(db, req.biz.id, 'document.' + action, doc.id);
        return documentView(ownedDocument(db, req.biz.id, doc.id));
      }),
    ),
  );
  routes.post(docUrl + '/:id/payment', (req, res) =>
    res.json(
      transact(db, () => {
        const doc = ownedDocument(db, req.biz.id, idOf(req.params.id));
        return documentView(
          recordPayment(db, req.biz, req.plan, doc, req.body || {}),
        );
      }),
    ),
  );
  routes.post(docUrl + '/:id/payment/:payment/reverse', (req, res) =>
    res.json(
      transact(db, () => {
        requireFeature(req.plan, 'partial');
        const doc = ownedDocument(db, req.biz.id, idOf(req.params.id));
        const payment = db
          .prepare('SELECT id FROM payments WHERE id=? AND document_id=?')
          .get(idOf(req.params.payment), doc.id);
        if (!payment) fail(404, 'Payment not found.');
        const reason = clean(req.body?.reason, 1000);
        if (!reason) fail(400, 'Enter a reversal reason.');
        const result = db
          .prepare('INSERT OR IGNORE INTO reversals VALUES(?,?,?)')
          .run(payment.id, today(), reason);
        if (!result.changes) fail(409, 'Payment already reversed.');
        audit(db, req.biz.id, 'payment.reversed', payment.id);
        return documentView(ownedDocument(db, req.biz.id, doc.id));
      }),
    ),
  );
  routes.post(docUrl + '/:id/credit', (req, res) =>
    res.json(
      transact(db, () => {
        const doc = ownedDocument(db, req.biz.id, idOf(req.params.id));
        return { id: creditNote(db, req.biz, req.plan, doc, req.body || {}) };
      }),
    ),
  );
  routes.post(docUrl + '/:id/pdf', (req, res) => {
    const doc = ownedDocument(db, req.biz.id, idOf(req.params.id));
    return exportPdf(
      req.user.id,
      decode(doc.snapshot),
      res,
      'saved document',
      'manage',
    );
  });
  installReports(routes, db, base, exportPdf);
  const automation = installAutomation(app, routes, db, base);
  app.use('/api/studio', routes);
  return automation;
}
