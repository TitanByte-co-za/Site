import { createHash, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { transact } from './plans.mjs';

const terms = readFileSync(
  new URL('../site/legal/terms/index.html', import.meta.url),
  'utf8',
);
const publicContact = '/contact/';
const production = process.env.NODE_ENV === 'production';
const approval = process.env.TITANBYTE_LEGAL_APPROVAL_FILE
  ? JSON.parse(readFileSync(process.env.TITANBYTE_LEGAL_APPROVAL_FILE, 'utf8'))
  : null;
const article = terms.match(
  /<article class="feature legal-document">[\s\S]*?<\/article>/,
)[0];
const checksum = createHash('sha256').update(article).digest('hex');
const documentId = 'TB-LEG-003';
const version = '1.0';
const requiredApproval = [
  'authorisationReference',
  'legalName',
  'legalStatus',
  'registrationParticulars',
  'businessAddress',
  'serviceAddress',
  'telephone',
  'email',
  'informationOfficer',
  'informationOfficerContact',
  'paiaManualReference',
  'deploymentInventoryReference',
];
const approved =
  approval?.termsSha256 === checksum &&
  typeof approval.effectiveDate === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(approval.effectiveDate) &&
  Number.isFinite(Date.parse(approval.effectiveDate)) &&
  new Date(approval.effectiveDate)
    .toISOString()
    .startsWith(approval.effectiveDate) &&
  approval.effectiveDate <=
    new Date().toLocaleDateString('en-CA', {
      timeZone: 'Africa/Johannesburg',
    }) &&
  requiredApproval.every(
    (key) => typeof approval[key] === 'string' && approval[key].trim(),
  );

export const registrationLegal = {
  required: production || Boolean(approval),
  available: !production || Boolean(approved),
  documentId,
  version,
  checksum,
  effectiveDate: approved ? approval.effectiveDate : null,
  terms: '/legal/terms/',
  privacy: '/legal/privacy/',
};

export function recordAcceptance(
  db,
  uid,
  method,
  transactionRef = '',
  acceptedAt = new Date().toISOString(),
) {
  db.prepare('INSERT OR IGNORE INTO legal_documents values(?,?)').run(
    checksum,
    article,
  );
  db.prepare(
    `INSERT INTO legal_acceptances VALUES(?,?,?,?,?,?,?,?)
    ON CONFLICT(uid,document_id,document_version,transaction_ref) DO NOTHING`,
  ).run(
    randomUUID(),
    uid,
    documentId,
    version,
    acceptedAt,
    transactionRef,
    method,
    checksum,
  );
}

export function assertCommercialAcceptance(db, uid, ref) {
  if (!registrationLegal.required) return;
  if (!approved || approval.commercialDisclosuresEnabled !== true)
    throw Error(
      'Verified supplier details, transaction disclosures and legal publication are required for paid activation.',
    );
  const receipt = db
    .prepare(
      `SELECT id FROM legal_acceptances WHERE uid=? AND document_id=? AND document_version=?
    AND document_sha256=? AND transaction_ref=? AND acceptance_method='verified-external-acceptance'`,
    )
    .get(uid, documentId, version, checksum, ref || '');
  if (!ref || !receipt)
    throw Error(
      'Transaction-specific acceptance is required before paid activation.',
    );
}

const categories = [
  'access',
  'correction',
  'deletion',
  'objection',
  'withdraw-consent',
  'direct-marketing',
  'export',
  'retention-restriction',
  'complaint',
];

export function installLegal(app, db, account) {
  app.get('/api/legal/registration', (_req, res) =>
    res.json(registrationLegal),
  );
  app.get('/api/legal/acceptances', (req, res) => {
    const user = account(req);
    if (!user) return res.sendStatus(401);
    const records = db
      .prepare(
        `SELECT id,document_id,document_version,document_sha256,accepted_at,transaction_ref,acceptance_method
      FROM legal_acceptances WHERE uid=? ORDER BY accepted_at DESC`,
      )
      .all(user.id);
    res.json({ records, terms: registrationLegal.terms });
  });
  app.get('/api/legal/accepted-document/:id', (req, res) => {
    const user = account(req);
    if (!user) return res.sendStatus(401);
    const document = db
      .prepare(
        `SELECT d.html FROM legal_documents d JOIN legal_acceptances a ON a.document_sha256=d.checksum
      WHERE a.uid=? AND a.id=?`,
      )
      .get(user.id, req.params.id);
    if (!document) return res.sendStatus(404);
    res.set(
      'Content-Security-Policy',
      "default-src 'none'; base-uri 'none'; frame-ancestors 'none'",
    );
    res
      .type('html')
      .send(
        '<!doctype html><html lang="en-ZA"><head><meta charset="utf-8"><title>Accepted TitanByte terms</title></head><body><main><h1>Accepted Terms of Use and Service</h1>' +
          document.html +
          '</main></body></html>',
      );
  });
  app.get('/api/legal/privacy-requests', (req, res) => {
    const user = account(req);
    if (!user) return res.sendStatus(401);
    const requests = db
      .prepare(
        `SELECT r.id,r.action AS category,r.at AS submitted_at,coalesce(e.stage,r.status) AS stage FROM privacy_requests r
      LEFT JOIN privacy_request_events e ON e.id=(SELECT max(id) FROM privacy_request_events WHERE request_id=r.id)
      WHERE r.uid=? ORDER BY r.at DESC`,
      )
      .all(user.id);
    res.json({ requests, categories, contact: publicContact });
  });
  app.post('/api/legal/privacy-requests', (req, res) => {
    const user = account(req);
    if (!user) return res.sendStatus(401);
    const category = req.body?.category;
    if (!categories.includes(category))
      return res
        .status(400)
        .json({ error: 'Choose a privacy request category.' });
    const { created, request } = transact(db, () => {
      const existing = db
        .prepare(
          "SELECT id,action AS category,at AS submitted_at FROM privacy_requests WHERE uid=? AND action=? AND status='pending' ORDER BY id DESC LIMIT 1",
        )
        .get(user.id, category);
      if (existing) return { created: false, request: existing };
      const request = db
        .prepare(
          "INSERT INTO privacy_requests(uid,action,at,detail) VALUES(?,?,?,'') RETURNING id,action AS category,at AS submitted_at",
        )
        .get(user.id, category, new Date().toISOString());
      return { created: true, request };
    });
    res.status(created ? 201 : 200).json(request);
  });
}
