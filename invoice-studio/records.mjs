import { normalize, totals } from './public/document.mjs';
import { scaled } from './public/decimal.mjs';
import { WorkspaceError, requireFeature, today, addDays } from './plans.mjs';

export const fail = (status, message) => {
  throw new WorkspaceError(status, message);
};
export const clean = (value, max = 240) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';
export const choice = (value, options, fallback) =>
  options.includes(value) ? value : fallback;
export const json = JSON.stringify;
export const decode = JSON.parse;
export const integer = (value, min, max, fallback) => {
  const parsed = Number(value);
  return Number.isSafeInteger(parsed) && parsed >= min && parsed <= max
    ? parsed
    : fallback;
};
export const validDate = (value) =>
  typeof value === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(value) &&
  !Number.isNaN(Date.parse(value + 'T00:00:00Z')) &&
  new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) === value;
export function checkLimit(plan, key, count) {
  const cap = plan.limits[key] ?? 10000;
  if (count >= cap)
    fail(
      409,
      'Your plan limit for ' +
        key +
        ' is ' +
        cap +
        '. See Subscription for available capacity.',
    );
}
export function business(db, uid, id) {
  const result = db
    .prepare('SELECT * FROM businesses WHERE id=? AND uid=?')
    .get(id, uid);
  if (!result) fail(404, 'Business profile not found.');
  return result;
}
export function entity(db, table, bid, id) {
  const row = db
    .prepare('SELECT * FROM ' + table + ' WHERE bid=? AND id=?')
    .get(bid, id);
  if (!row) fail(404, 'Record not found.');
  return row;
}
export function audit(db, bid, action, id) {
  db.prepare(
    'INSERT INTO audit_events(bid,action,record_id,at) VALUES(?,?,?,?)',
  ).run(bid, action, id, new Date().toISOString());
}
export function businessDetails(body) {
  const data = {};
  for (const key of [
    'address',
    'email',
    'phone',
    'registration',
    'vatId',
    'bank',
    'holder',
    'account',
    'branch',
    'swift',
    'paymentInstructions',
  ])
    data[key] = clean(
      body[key],
      key === 'address' || key === 'paymentInstructions' ? 1500 : 160,
    );
  data.vat = body.vat === true;
  if (data.vat && !/^\d{10}$/.test(data.vatId))
    fail(400, 'Enter a 10-digit VAT registration number to enable VAT.');
  data.rate = /^\d{1,2}(\.\d{1,2})?$/.test(String(body.rate))
    ? Number(body.rate)
    : 15;
  data.tax = choice(body.tax, ['exclusive', 'inclusive'], 'exclusive');
  for (const [key, prefix] of [
    ['invoicePrefix', 'INV'],
    ['quotePrefix', 'QUO'],
    ['creditPrefix', 'CN'],
  ]) {
    data[key] = clean(body[key], 15).toUpperCase() || prefix;
    if (!/^[A-Z0-9-]+$/.test(data[key]))
      fail(400, 'Number prefixes can use letters, digits and hyphens.');
  }
  const branding = normalize(body);
  data.logo = branding.logo;
  data.accent = branding.accent;
  data.brandUrl = branding.brandUrl;
  data.yearStart = integer(body.yearStart, 1, 12, 3);
  return data;
}
export function customerDetails(body) {
  const details = {};
  for (const key of [
    'contact',
    'phone',
    'billing',
    'delivery',
    'vatId',
    'registration',
    'notes',
  ])
    details[key] = clean(
      body[key],
      ['billing', 'delivery', 'notes'].includes(key) ? 2000 : 160,
    );
  details.kind = choice(body.kind, ['individual', 'company'], 'company');
  details.terms = integer(body.terms, 0, 365, 30);
  details.reminders = body.reminders !== false;
  if (details.vatId && !/^\d{10}$/.test(details.vatId))
    fail(400, 'Enter a 10-digit customer VAT number.');
  return details;
}
export const taxOptions = ['standard', 'zero', 'exempt'];
export function catalogueDetails(body) {
  if (!/^\d{1,8}(\.\d{1,2})?$/.test(String(body.price)))
    fail(400, 'Enter a positive unit price with up to two decimal places.');
  return {
    description: clean(body.description, 1200),
    price: Number(body.price),
    unit: clean(body.unit, 60),
    category: clean(body.category, 120),
    tax: choice(body.tax, taxOptions, 'standard'),
  };
}
export function nextNumber(db, biz, key) {
  const column = {
    invoice: 'next_invoice',
    quote: 'next_quote',
    credit: 'next_credit',
  }[key];
  const { counter } = db
    .prepare(
      'UPDATE businesses SET ' +
        column +
        '=' +
        column +
        '+1 WHERE id=? RETURNING ' +
        column +
        '-1 AS counter',
    )
    .get(biz.id);
  return (
    decode(biz.details)[key + 'Prefix'] + '-' + String(counter).padStart(5, '0')
  );
}
export const rowView = (row) => ({ ...row, details: decode(row.details) });
export const documentBalance = (row) =>
  Math.max(0, row.total - row.paid - row.credited);
export const ledgerSql = `SELECT d.*,
  COALESCE((SELECT SUM(p.cents) FROM payments p LEFT JOIN reversals r ON r.payment_id=p.id WHERE p.document_id=d.id AND r.payment_id IS NULL),0) AS paid,
  COALESCE((SELECT SUM(n.cents) FROM credit_notes n WHERE n.document_id=d.id),0) AS credited
  FROM documents d`;
export function documentStatus(row, date = today()) {
  if (row.kind === 'Quote' || !['issued', 'sent'].includes(row.status))
    return row.status;
  if (!documentBalance(row)) return row.paid ? 'paid' : 'credited';
  if (row.due && row.due < date) return 'overdue';
  if (row.paid) return 'partially paid';
  return row.status;
}
export function documentView(row) {
  const { snapshot, ...detail } = row;
  return {
    ...detail,
    lifecycle: row.status,
    status: documentStatus(row),
    balance: documentBalance(row),
  };
}
export function ownedDocument(db, bid, id) {
  const row = db.prepare(ledgerSql + ' WHERE d.bid=? AND d.id=?').get(bid, id);
  if (!row) fail(404, 'Document not found.');
  return row;
}
export function snapshotFor(db, biz, body, kind, customerId, writeDate) {
  const profile = decode(biz.details);
  const customer = customerId
    ? entity(db, 'customers', biz.id, customerId)
    : null;
  const details = customer ? decode(customer.details) : {};
  const input = body.document || {};
  const buyFrom = [
    profile.address,
    profile.registration && 'Registration ' + profile.registration,
    profile.email,
    profile.phone,
  ]
    .filter(Boolean)
    .join('\n');
  const billTo = [
    details.billing,
    details.contact,
    customer?.email,
    details.phone,
    details.registration && 'Registration ' + details.registration,
  ]
    .filter(Boolean)
    .join('\n');
  const doc = normalize({
    ...input,
    type: kind,
    from: biz.name,
    fromDetails: buyFrom,
    to: customer?.name || input.to,
    toDetails: customer ? billTo : input.toDetails,
    toVatId: details.vatId || input.toVatId,
    logo: profile.logo,
    accent: profile.accent,
    brandUrl: profile.brandUrl,
    bank: profile.bank,
    holder: profile.holder,
    account: profile.account,
    branch: profile.branch,
    swift: profile.swift,
    vat: profile.vat,
    vatId: profile.vatId,
    rate: profile.rate,
    taxMode: profile.tax,
    currency: 'ZAR',
    issued: validDate(input.issued) ? input.issued : writeDate,
    due: validDate(input.due)
      ? input.due
      : addDays(
          validDate(input.issued) ? input.issued : writeDate,
          details.terms ?? 30,
        ),
  });
  doc.paymentInstructions = profile.paymentInstructions;
  if (doc.due < doc.issued)
    fail(400, 'The due date must be on or after the issue date.');
  return doc;
}
export function saveDocument(
  db,
  plan,
  biz,
  body,
  { id = null, source = null, date = today() } = {},
) {
  requireFeature(plan, 'manage');
  const current = id ? ownedDocument(db, biz.id, id) : null;
  if (current?.status && current.status !== 'draft')
    fail(
      409,
      'Issued documents are immutable. Create a correction or duplicate the document.',
    );
  if (
    !current &&
    db
      .prepare('SELECT COUNT(*) AS count FROM documents WHERE bid=?')
      .get(biz.id).count >= 10000
  )
    fail(409, 'This business has reached the 10,000-document storage limit.');
  if (
    current &&
    !body.issue &&
    db
      .prepare(
        'SELECT COUNT(*) AS count FROM document_versions WHERE document_id=?',
      )
      .get(current.id).count >= 49
  )
    fail(
      409,
      'This draft has reached its version limit. Issue it or create a duplicate.',
    );
  if (!current)
    checkLimit(
      plan,
      'documents',
      db
        .prepare(
          'SELECT COUNT(*) AS count FROM documents WHERE bid=? AND archived=0',
        )
        .get(biz.id).count,
    );
  const kind =
    current?.kind ||
    (body.kind === 'Quote' || body.document?.type === 'Quote'
      ? 'Quote'
      : 'Invoice');
  const customerId = integer(body.customerId, 1, Number.MAX_SAFE_INTEGER, null);
  const doc = snapshotFor(db, biz, body, kind, customerId, date);
  const financial = totals(doc);
  const issuing = body.issue === true;
  if (
    issuing &&
    (doc.issued > date ||
      !doc.to ||
      !doc.items.length ||
      !doc.blocks.some((block) => block.kind === 'items') ||
      doc.items.some((item) => !item.description || item.quantity <= 0) ||
      financial.total <= 0 ||
      financial.total > 10_000_000_000)
  )
    fail(
      400,
      'Enter a valid issue date, customer, line items and a total between R0.01 and R100 million.',
    );
  const customerBilling = customerId
    ? decode(entity(db, 'customers', biz.id, customerId).details).billing
    : doc.toDetails;
  if (
    issuing &&
    doc.vat &&
    (!decode(biz.details).address ||
      (!customerBilling && financial.total >= 500000))
  )
    fail(
      400,
      'Add the supplier address and, for a full tax invoice, the recipient’s address.',
    );
  const number = issuing
    ? nextNumber(db, biz, kind === 'Quote' ? 'quote' : 'invoice')
    : null;
  doc.number = number || 'Draft';
  const snapshot = json(doc);
  if (Buffer.byteLength(snapshot) > 2_000_000)
    fail(413, 'This saved document exceeds 2 MB.');
  const fields = [
    customerId,
    number,
    issuing ? 'issued' : 'draft',
    doc.issued,
    doc.due,
    doc.currency,
    financial.total,
    financial.tax,
    snapshot,
  ];
  let documentId = id;
  if (current)
    db.prepare(
      'UPDATE documents SET customer_id=?,number=?,status=?,issued=?,due=?,currency=?,total=?,vat=?,snapshot=? WHERE id=?',
    ).run(...fields, id);
  else
    documentId = Number(
      db
        .prepare(
          'INSERT INTO documents(bid,kind,customer_id,number,status,issued,due,currency,total,vat,snapshot,source) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)',
        )
        .run(biz.id, kind, ...fields, source).lastInsertRowid,
    );
  db.prepare(
    'INSERT INTO document_versions(document_id,at,snapshot) VALUES(?,?,?)',
  ).run(documentId, new Date().toISOString(), snapshot);
  audit(db, biz.id, issuing ? 'document.issued' : 'document.saved', documentId);
  return ownedDocument(db, biz.id, documentId);
}
export function positiveCents(value) {
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(String(value)))
    fail(400, 'Enter a positive amount with up to two decimal places.');
  const sum = Number(scaled(value, 2));
  if (!sum) fail(400, 'Enter a positive amount.');
  return sum;
}
export const methods = [
  'EFT',
  'Cash',
  'Credit card',
  'Debit card',
  'Online payment',
  'Other',
];
export function recordPayment(db, biz, plan, doc, body) {
  requireFeature(plan, 'payments');
  if (
    doc.kind !== 'Invoice' ||
    !['issued', 'sent'].includes(doc.status) ||
    !documentBalance(doc)
  )
    fail(409, 'This invoice has no payable balance.');
  const partial = plan.features.includes('partial');
  if (!partial && body.amount !== '' && body.amount != null)
    requireFeature(plan, 'partial');
  const amount =
    partial && body.amount !== '' && body.amount != null
      ? positiveCents(body.amount)
      : documentBalance(doc);
  if (amount > documentBalance(doc))
    fail(400, 'The payment exceeds the outstanding balance.');
  const paidOn = body.date ?? today();
  if (!validDate(paidOn) || paidOn < doc.issued || paidOn > today())
    fail(400, 'Choose a payment date from the issue date through today.');
  const id = Number(
    db
      .prepare(
        'INSERT INTO payments(document_id,cents,paid_on,method,reference) VALUES(?,?,?,?,?)',
      )
      .run(
        doc.id,
        amount,
        paidOn,
        partial ? choice(body.method, methods, 'Other') : 'Other',
        clean(body.reference, 160),
      ).lastInsertRowid,
  );
  audit(db, biz.id, 'payment.recorded', id);
  return ownedDocument(db, biz.id, doc.id);
}
export function creditNote(db, biz, plan, doc, body) {
  requireFeature(plan, 'creditNotes');
  if (doc.kind !== 'Invoice' || !['issued', 'sent'].includes(doc.status))
    fail(409, 'Credit notes require an issued invoice.');
  const reason = clean(body.reason, 1500);
  const amount = positiveCents(body.amount);
  const vat = body.vat && Number(body.vat) !== 0 ? positiveCents(body.vat) : 0;
  const creditedVat = db
    .prepare(
      'SELECT COALESCE(SUM(vat),0) AS total FROM credit_notes WHERE document_id=?',
    )
    .get(doc.id).total;
  if (
    !reason ||
    amount > doc.total - doc.credited ||
    vat > doc.vat - creditedVat ||
    vat > amount
  )
    fail(
      400,
      'Check the adjustment reason, remaining invoice value and remaining VAT.',
    );
  const id = Number(
    db
      .prepare(
        'INSERT INTO credit_notes(document_id,bid,number,cents,vat,issued,reason) VALUES(?,?,?,?,?,?,?)',
      )
      .run(
        doc.id,
        biz.id,
        nextNumber(db, biz, 'credit'),
        amount,
        vat,
        today(),
        reason,
      ).lastInsertRowid,
  );
  audit(db, biz.id, 'credit.issued', id);
  return id;
}
