import { randomBytes } from 'node:crypto';
import { transact } from './plans.mjs';
import { createRateLimiter } from './meet/rate-limit.mjs';
import { isSupportedCurrency } from '../site/assets/currency.mjs';

const services = new Set([
  'Web Development',
  'Software Development',
  'SaaS Development',
  'App Development',
  'AI & Automation',
  'Hosting & Maintenance',
  'SEO & Analytics',
  'Other',
]);
const goals = new Set([
  'Build something new',
  'Improve an existing system',
  'Connect existing systems',
  'Get help defining the project',
]);
const roles = new Set([
  'super_admin',
  'admin',
  'project_manager',
  'sales',
  'technical',
  'management_readonly',
]);
const canReadCompanyRecords = new Set([
  'super_admin',
  'admin',
  'project_manager',
  'sales',
]);
const canReadQueue = new Set([...canReadCompanyRecords, 'technical']);
const canReadSummary = new Set([...canReadQueue, 'management_readonly']);
const canManage = new Set(['super_admin', 'admin', 'project_manager', 'sales']);
const canManageStaff = new Set(['super_admin', 'admin']);
const roleOf = (db, uid) =>
  db.prepare('SELECT role FROM company_roles WHERE uid=?').get(uid)?.role;
const clean = (value, max) =>
  typeof value === 'string' ? value.trim().slice(0, max) : '';
const validEmail = (value) =>
  value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
function customerContactDetails(input, current = {}) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const read = (key, column, maximum) => {
    const raw = input[key] === undefined ? (current[column] ?? '') : input[key];
    if (typeof raw !== 'string') return null;
    const value = raw.trim();
    return Array.from(value).length <= maximum ? value : null;
  };
  const name = read('name', 'name', 100),
    contactTitle = read('contactTitle', 'contact_title', 100),
    email = read('email', 'email', 254),
    phone = read('phone', 'phone', 32);
  if (
    name === null ||
    contactTitle === null ||
    email === null ||
    phone === null ||
    Array.from(name).length < 2 ||
    (email && !validEmail(email)) ||
    (phone && phone.replace(/\D/g, '').length < 7) ||
    (!email && !phone)
  )
    return null;
  return { name, contactTitle, email, phone };
}
function quoteLines(value) {
  if (!Array.isArray(value) || value.length < 1 || value.length > 100)
    throw Object.assign(Error('Add between one and 100 quote line items.'), {
      status: 400,
    });
  return value.map((line, index) => {
    const description = clean(line?.description, 300),
      quantityMilli = line?.quantityMilli,
      unitPriceCents = line?.unitPriceCents;
    if (
      !description ||
      !Number.isSafeInteger(quantityMilli) ||
      quantityMilli < 1 ||
      quantityMilli > 1_000_000 ||
      !(
        unitPriceCents === null ||
        unitPriceCents === undefined ||
        (Number.isSafeInteger(unitPriceCents) &&
          unitPriceCents >= 0 &&
          unitPriceCents <= 9_000_000_000_000_000)
      )
    )
      throw Object.assign(
        Error(
          'Check each quote description, quantity and optional unit price.',
        ),
        { status: 400 },
      );
    return {
      position: index + 1,
      description,
      quantityMilli,
      unitPriceCents: unitPriceCents ?? null,
    };
  });
}
function quoteSettings(input = {}, current = {}) {
  if (input === null || typeof input !== 'object' || Array.isArray(input))
    return null;
  const currency =
      input.currency === undefined
        ? (current.currency ?? null)
        : input.currency,
    vatRateBps =
      input.vatRateBps === undefined
        ? (current.vatRateBps ?? null)
        : input.vatRateBps,
    discountCents =
      input.discountCents === undefined
        ? (current.discountCents ?? null)
        : input.discountCents,
    expiresOn =
      input.expiresOn === undefined
        ? (current.expiresOn ?? null)
        : input.expiresOn;
  if (
    !(currency === null || isSupportedCurrency(currency)) ||
    !(
      vatRateBps === null ||
      (Number.isSafeInteger(vatRateBps) &&
        vatRateBps >= 0 &&
        vatRateBps <= 10000)
    ) ||
    !(
      discountCents === null ||
      (Number.isSafeInteger(discountCents) && discountCents >= 0)
    ) ||
    !(
      expiresOn === null ||
      (typeof expiresOn === 'string' &&
        /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(expiresOn) &&
        !Number.isNaN(Date.parse(expiresOn)) &&
        new Date(expiresOn).toISOString().slice(0, 10) === expiresOn)
    )
  )
    return null;
  return { currency, vatRateBps, discountCents, expiresOn };
}
const quoteCurrencyMatchesPrices = (settings, lines) =>
  settings.currency !== null ||
  lines.every((line) => line.unitPriceCents === null);

function quoteAmounts(lines, vatRateBps, discountCents = null) {
  if (lines.some((line) => line.unitPriceCents === null)) {
    if (discountCents !== null && discountCents !== 0)
      throw Object.assign(
        Error('Enter all line prices before applying a draft discount.'),
        { status: 400 },
      );
    return {
      subtotalCents: null,
      discountCents,
      vatBaseCents: null,
      vatCents: null,
      totalCents: null,
    };
  }
  let subtotal = 0n;
  for (const line of lines)
    subtotal +=
      (BigInt(line.quantityMilli) * BigInt(line.unitPriceCents) + 500n) / 1000n;
  if (subtotal > BigInt(Number.MAX_SAFE_INTEGER))
    throw Object.assign(
      Error('Quote total exceeds the supported calculation range.'),
      { status: 400 },
    );
  if (discountCents !== null && BigInt(discountCents) > subtotal)
    throw Object.assign(
      Error('The draft discount cannot exceed the priced subtotal.'),
      { status: 400 },
    );
  const subtotalCents = Number(subtotal),
    discount = BigInt(discountCents ?? 0),
    vatBase = subtotal - discount,
    vatBaseCents = Number(vatBase);
  if (vatRateBps === null)
    return {
      subtotalCents,
      discountCents,
      vatBaseCents,
      vatCents: null,
      totalCents: null,
    };
  const tax = (vatBase * BigInt(vatRateBps) + 5000n) / 10000n;
  if (vatBase + tax > BigInt(Number.MAX_SAFE_INTEGER))
    throw Object.assign(
      Error('Quote total exceeds the supported calculation range.'),
      { status: 400 },
    );
  return {
    subtotalCents,
    discountCents,
    vatBaseCents,
    vatCents: Number(tax),
    totalCents: Number(vatBase + tax),
  };
}
function quoteSnapshot(db, id) {
  const quote = db.prepare('SELECT * FROM company_quotes WHERE id=?').get(id);
  const lines = db
    .prepare(
      'SELECT position,description,quantity_milli quantityMilli,unit_price_cents unitPriceCents FROM company_quote_lines WHERE quote_id=? ORDER BY position',
    )
    .all(id);
  return { ...quote, lines };
}

export function installCompanyOperations(
  app,
  db,
  account,
  { renderQuoteDraftPdf } = {},
) {
  const enabled = process.env.ENQUIRY_INTAKE_ENABLED === 'true';
  const notice = process.env.ENQUIRY_PRIVACY_NOTICE_VERSION || '';
  const retentionDays = Number(process.env.ENQUIRY_RETENTION_DAYS || 0);
  const configured =
    enabled &&
    Boolean(notice) &&
    Number.isSafeInteger(retentionDays) &&
    retentionDays >= 1 &&
    retentionDays <= 3650;
  const attempts = createRateLimiter({ maxKeys: 5000 });
  app.get('/api/company/enquiries/config', (_req, res) =>
    res.json({
      enabled: configured,
      privacyNoticeVersion: configured ? notice : null,
    }),
  );
  app.post('/api/company/enquiries', (req, res) => {
    if (!configured)
      return res.status(503).json({
        error:
          'Online enquiry submission is currently unavailable. Use the email option instead.',
      });
    if (clean(req.body?.website, 120))
      return res.status(200).json({ reference: null });
    const key = req.ip || 'unknown';
    if (!attempts.hit(key, { limit: 5, windowMs: 600_000 }))
      return res
        .status(429)
        .json({ error: 'Please wait before submitting another enquiry.' });
    const b = req.body || {};
    const name = clean(b.name, 100),
      email = clean(b.email, 254),
      phone = clean(b.phone, 32),
      service = clean(b.service, 80),
      goal = clean(b.goal, 100);
    const business = clean(b.business, 150),
      budget = clean(b.budget, 80),
      requirements = clean(b.requirements, 3000);
    if (
      name.length < 2 ||
      (email && !validEmail(email)) ||
      (phone && phone.replace(/\D/g, '').length < 7) ||
      (!phone && !email) ||
      !services.has(service) ||
      !goals.has(goal) ||
      b.privacyNoticeVersion !== notice ||
      b.privacyAcknowledged !== true
    )
      return res.status(400).json({
        error: 'Check the required fields and privacy acknowledgement.',
      });
    const created = new Date().toISOString();
    const reference =
      'TB-' +
      new Date().toISOString().slice(0, 10).replaceAll('-', '') +
      '-' +
      randomBytes(4).toString('hex').toUpperCase();
    const expiresAt = new Date(
      Date.now() + retentionDays * 86400000,
    ).toISOString();
    const result = transact(db, () => {
      const inserted = db
        .prepare(
          `INSERT INTO company_enquiries(reference,name,email,phone,service,goal,business,budget,requirements,privacy_notice_version,created_at,updated_at,expires_at)
        VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        )
        .run(
          reference,
          name,
          email,
          phone,
          service,
          goal,
          business,
          budget,
          requirements,
          notice,
          created,
          created,
          expiresAt,
        );
      db.prepare(
        "INSERT INTO company_notification_outbox(enquiry_id,kind,created_at,updated_at) VALUES(?,'staff_enquiry_alert',?,?)",
      ).run(inserted.lastInsertRowid, created, created);
      return inserted;
    });
    res.status(201).json({ reference, id: result.lastInsertRowid });
  });
  const purge = () => {
    const now = new Date().toISOString();
    db.prepare('DELETE FROM company_customers WHERE expires_at<=?').run(now);
    db.prepare('DELETE FROM company_enquiries WHERE expires_at<=?').run(now);
  };
  purge();
  const retentionTimer = setInterval(purge, 60 * 60 * 1000);
  retentionTimer.unref();
  app.get('/api/company/admin', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canReadSummary.has(role))
      return res.status(403).json({ error: 'Company staff access required.' });
    const assignedOnly = role === 'technical';
    const stats = assignedOnly
      ? db
          .prepare(
            `SELECT COUNT(*) total, COALESCE(SUM(status='new'),0) new, COALESCE(SUM(status='in_progress'),0) inProgress, COALESCE(SUM(status='waiting'),0) waiting, COALESCE(SUM(status='converted'),0) converted, COALESCE(SUM(status='closed'),0) closed FROM company_enquiries WHERE assigned_to=?`,
          )
          .get(user.id)
      : db
          .prepare(
            `SELECT COUNT(*) total, COALESCE(SUM(status='new'),0) new, COALESCE(SUM(status='in_progress'),0) inProgress, COALESCE(SUM(status='waiting'),0) waiting, COALESCE(SUM(status='converted'),0) converted, COALESCE(SUM(status='closed'),0) closed FROM company_enquiries`,
          )
          .get();
    const query = clean(req.query.q, 100),
      status = req.query.status || '',
      includeArchived = req.query.includeArchived === 'true';
    if (
      status &&
      !['new', 'in_progress', 'waiting', 'converted', 'closed'].includes(status)
    )
      return res.status(400).json({ error: 'Invalid enquiry status filter.' });
    if (
      req.query.includeArchived !== undefined &&
      !['true', 'false'].includes(req.query.includeArchived)
    )
      return res.status(400).json({ error: 'Invalid archived filter.' });
    const restricted = role === 'management_readonly';
    const where = [],
      params = [];
    if (assignedOnly) {
      where.push('e.assigned_to=?');
      params.push(user.id);
    }
    if (status) {
      where.push('e.status=?');
      params.push(status);
    }
    if (!includeArchived) where.push('e.archived_at IS NULL');
    if (query) {
      where.push(
        "(e.name LIKE ? ESCAPE '\\' OR e.email LIKE ? ESCAPE '\\' OR e.reference LIKE ? ESCAPE '\\' OR e.service LIKE ? ESCAPE '\\')",
      );
      const pattern =
        '%' + query.replace(/[\\%_]/g, (char) => '\\' + char) + '%';
      params.push(pattern, pattern, pattern, pattern);
    }
    const sql = `SELECT e.id,e.reference,e.name,e.email,e.phone,e.service,e.goal,e.status,e.created_at createdAt,e.updated_at updatedAt,e.archived_at archivedAt,e.assigned_to assignedTo,u.username assignee
      FROM company_enquiries e LEFT JOIN users u ON u.id=e.assigned_to ${where.length ? 'WHERE ' + where.join(' AND ') + ' ' : ''}ORDER BY e.created_at DESC LIMIT 100`;
    const enquiries = restricted ? [] : db.prepare(sql).all(...params);
    const assignees = canManage.has(role)
      ? db
          .prepare(
            "SELECT u.id,u.username FROM company_roles r JOIN users u ON u.id=r.uid WHERE r.role IN ('super_admin','admin','project_manager','sales','technical') AND u.disabled_at IS NULL ORDER BY u.username COLLATE NOCASE",
          )
          .all()
      : [];
    res.json({ role, stats, enquiries, assignees, restricted });
  });
  app.patch('/api/company/admin/enquiries/:id', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot update enquiries.' });
    const id = Number(req.params.id),
      body = req.body || {};
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(400).json({ error: 'Invalid enquiry id.' });
    const current = db
      .prepare(
        'SELECT id,status,assigned_to,archived_at FROM company_enquiries WHERE id=?',
      )
      .get(id);
    if (!current) return res.status(404).json({ error: 'Enquiry not found.' });
    const status = body.status === undefined ? current.status : body.status;
    if (
      !['new', 'in_progress', 'waiting', 'converted', 'closed'].includes(status)
    )
      return res.status(400).json({ error: 'Invalid enquiry status.' });
    if (current.status === 'converted' && status !== 'converted')
      return res.status(409).json({
        error:
          'A converted enquiry cannot be reopened; update the linked customer record instead.',
      });
    let assigned = current.assigned_to;
    if (body.assignedTo !== undefined) {
      assigned = body.assignedTo === null ? null : Number(body.assignedTo);
      if (
        assigned !== null &&
        (!Number.isSafeInteger(assigned) ||
          !db
            .prepare(
              'SELECT 1 FROM company_roles r JOIN users u ON u.id=r.uid WHERE r.uid=? AND u.disabled_at IS NULL',
            )
            .get(assigned))
      )
        return res.status(400).json({
          error: 'Assignee must be an active TitanByte staff account.',
        });
    }
    const now = new Date().toISOString();
    if (body.archived !== undefined && typeof body.archived !== 'boolean')
      return res.status(400).json({ error: 'Archived must be true or false.' });
    const archivedAt =
      body.archived === undefined
        ? current.archived_at
        : body.archived
          ? current.archived_at || now
          : null;
    transact(db, () => {
      db.prepare(
        'UPDATE company_enquiries SET status=?,assigned_to=?,archived_at=?,updated_at=? WHERE id=?',
      ).run(status, assigned, archivedAt, now, id);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'enquiry.updated', 'enquiry', id, now);
      if (
        body.archived !== undefined &&
        Boolean(current.archived_at) !== body.archived
      )
        db.prepare(
          'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
        ).run(
          user.id,
          body.archived ? 'enquiry.archived' : 'enquiry.restored',
          'enquiry',
          id,
          now,
        );
      if (status === 'converted') {
        const enquiry = db
          .prepare('SELECT * FROM company_enquiries WHERE id=?')
          .get(id);
        const createdCustomer = db
          .prepare(
            `INSERT INTO company_customers(source_enquiry_id,name,email,phone,business,created_by,created_at,updated_at,expires_at)
          VALUES(?,?,?,?,?,?,?,?,?) ON CONFLICT(source_enquiry_id) DO NOTHING`,
          )
          .run(
            id,
            enquiry.name,
            enquiry.email,
            enquiry.phone,
            enquiry.business,
            user.id,
            now,
            now,
            enquiry.expires_at,
          );
        if (createdCustomer.changes)
          db.prepare(
            'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
          ).run(user.id, 'customer.converted', 'enquiry', id, now);
      }
      if (body.note !== undefined) {
        const note = clean(body.note, 2000);
        if (!note)
          throw Object.assign(Error('Note cannot be empty.'), { status: 400 });
        db.prepare(
          'INSERT INTO company_enquiry_notes(enquiry_id,author_uid,note,created_at) VALUES(?,?,?,?)',
        ).run(id, user.id, note, now);
      }
    });
    const customer =
      status === 'converted'
        ? db
            .prepare(
              'SELECT id FROM company_customers WHERE source_enquiry_id=?',
            )
            .get(id)?.id
        : null;
    res.json({
      id,
      status,
      assignedTo: assigned,
      archivedAt,
      updatedAt: now,
      ...(customer ? { customerId: customer } : {}),
    });
  });
  app.get('/api/company/admin/customers', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canReadCompanyRecords.has(role))
      return res.status(403).json({ error: 'Company staff access required.' });
    const query = clean(req.query.q, 100),
      status = req.query.status || '';
    if (
      (req.query.q !== undefined && typeof req.query.q !== 'string') ||
      (status && !['prospect', 'active', 'inactive'].includes(status))
    )
      return res.status(400).json({ error: 'Invalid CRM search or status.' });
    const where = [],
      params = [];
    if (status) {
      where.push('c.status=?');
      params.push(status);
    }
    if (query) {
      where.push(
        "(c.name LIKE ? ESCAPE '\\' OR c.email LIKE ? ESCAPE '\\' OR c.business LIKE ? ESCAPE '\\')",
      );
      const pattern =
        '%' + query.replace(/[\\%_]/g, (char) => '\\' + char) + '%';
      params.push(pattern, pattern, pattern);
    }
    const rows = db
      .prepare(
        `SELECT c.id,c.name,c.email,c.phone,c.business,c.status,c.created_at createdAt,e.reference enquiryReference,e.service
      FROM company_customers c JOIN company_enquiries e ON e.id=c.source_enquiry_id ${where.length ? 'WHERE ' + where.join(' AND ') + ' ' : ''}ORDER BY c.created_at DESC,c.id DESC LIMIT 100`,
      )
      .all(...params);
    res.json({ customers: rows });
  });
  app.get('/api/company/admin/customers/:id', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canReadCompanyRecords.has(role))
      return res.status(403).json({ error: 'Company staff access required.' });
    const id = Number(req.params.id),
      customer = db
        .prepare(
          `SELECT c.*,e.reference enquiryReference,e.service,e.goal,e.requirements FROM company_customers c JOIN company_enquiries e ON e.id=c.source_enquiry_id WHERE c.id=?`,
        )
        .get(id);
    if (!customer)
      return res.status(404).json({ error: 'Customer not found.' });
    const notes = db
      .prepare(
        'SELECT n.id,n.note,n.created_at createdAt,u.username author FROM company_customer_notes n JOIN users u ON u.id=n.author_uid WHERE n.customer_id=? ORDER BY n.id',
      )
      .all(id);
    const contacts = db
      .prepare(
        'SELECT c.id,c.name,c.contact_title contactTitle,c.email,c.phone,c.created_at createdAt,c.updated_at updatedAt,u.username createdBy FROM company_customer_contacts c LEFT JOIN users u ON u.id=c.created_by WHERE c.customer_id=? ORDER BY c.created_at DESC,c.id DESC LIMIT 100',
      )
      .all(id);
    const communications = db
      .prepare(
        'SELECT c.id,c.channel,c.direction,c.summary,c.created_at createdAt,u.username author FROM company_customer_communications c JOIN users u ON u.id=c.author_uid WHERE c.customer_id=? ORDER BY c.created_at DESC,c.id DESC LIMIT 100',
      )
      .all(id);
    const projects = db
      .prepare(
        'SELECT id,reference,title,description,status,created_at createdAt,updated_at updatedAt FROM company_projects WHERE customer_id=? ORDER BY created_at DESC LIMIT 100',
      )
      .all(id);
    const quotes = db
      .prepare(
        'SELECT id,reference,title,status,currency,discount_cents discountCents,subtotal_cents subtotalCents,total_cents totalCents,created_at createdAt FROM company_quotes WHERE customer_id=? ORDER BY created_at DESC LIMIT 100',
      )
      .all(id);
    const activity = db
      .prepare(
        `SELECT a.action,a.entity_type entityType,a.entity_id entityId,a.created_at createdAt,u.username actor FROM company_audit_log a LEFT JOIN users u ON u.id=a.actor_uid
      WHERE (a.entity_type='enquiry' AND a.entity_id=?) OR (a.entity_type='customer' AND a.entity_id=?)
        OR (a.entity_type='project' AND a.entity_id IN (SELECT id FROM company_projects WHERE customer_id=?))
        OR (a.entity_type='quote' AND a.entity_id IN (SELECT id FROM company_quotes WHERE customer_id=?))
      ORDER BY a.id DESC LIMIT 100`,
      )
      .all(customer.source_enquiry_id, id, id, id);
    res.json({
      customer,
      notes,
      contacts,
      communications,
      projects,
      quotes,
      activity,
    });
  });
  app.post('/api/company/admin/customers/:id/contacts', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot manage customer contacts.' });
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: 'Customer not found.' });
    if (!db.prepare('SELECT 1 FROM company_customers WHERE id=?').get(id))
      return res.status(404).json({ error: 'Customer not found.' });
    const details = customerContactDetails(req.body);
    if (!details)
      return res
        .status(400)
        .json({ error: 'Check the customer contact details.' });
    const now = new Date().toISOString();
    const contactId = transact(db, () => {
      const inserted = db
        .prepare(
          'INSERT INTO company_customer_contacts(customer_id,name,contact_title,email,phone,created_by,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)',
        )
        .run(
          id,
          details.name,
          details.contactTitle,
          details.email,
          details.phone,
          user.id,
          now,
          now,
        );
      const contactId = Number(inserted.lastInsertRowid);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'customer.contact_created', 'customer', id, now);
      return contactId;
    });
    res
      .status(201)
      .json({ id: contactId, customerId: id, ...details, createdAt: now });
  });
  app.patch('/api/company/admin/customer-contacts/:contactId', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot manage customer contacts.' });
    const contactId = Number(req.params.contactId),
      current = Number.isSafeInteger(contactId)
        ? db
            .prepare('SELECT * FROM company_customer_contacts WHERE id=?')
            .get(contactId)
        : null;
    if (!current) return res.status(404).json({ error: 'Contact not found.' });
    const details = customerContactDetails(req.body, current);
    if (!details)
      return res
        .status(400)
        .json({ error: 'Check the customer contact details.' });
    const now = new Date().toISOString();
    transact(db, () => {
      db.prepare(
        'UPDATE company_customer_contacts SET name=?,contact_title=?,email=?,phone=?,updated_at=? WHERE id=?',
      ).run(
        details.name,
        details.contactTitle,
        details.email,
        details.phone,
        now,
        contactId,
      );
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(
        user.id,
        'customer.contact_updated',
        'customer',
        current.customer_id,
        now,
      );
    });
    res.json({
      id: contactId,
      customerId: current.customer_id,
      ...details,
      updatedAt: now,
    });
  });
  app.delete('/api/company/admin/customer-contacts/:contactId', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot manage customer contacts.' });
    const contactId = Number(req.params.contactId),
      current = Number.isSafeInteger(contactId)
        ? db
            .prepare(
              'SELECT customer_id FROM company_customer_contacts WHERE id=?',
            )
            .get(contactId)
        : null;
    if (!current) return res.status(404).json({ error: 'Contact not found.' });
    const now = new Date().toISOString();
    transact(db, () => {
      db.prepare('DELETE FROM company_customer_contacts WHERE id=?').run(
        contactId,
      );
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(
        user.id,
        'customer.contact_deleted',
        'customer',
        current.customer_id,
        now,
      );
    });
    res.json({ id: contactId, customerId: current.customer_id, deleted: true });
  });
  app.post('/api/company/admin/customers/:id/communications', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot log customer communications.' });
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: 'Customer not found.' });
    if (!db.prepare('SELECT 1 FROM company_customers WHERE id=?').get(id))
      return res.status(404).json({ error: 'Customer not found.' });
    const { channel, direction, summary } = req.body || {};
    const cleanSummary = typeof summary === 'string' ? summary.trim() : '';
    const summaryLength = Array.from(cleanSummary).length;
    if (
      !['email', 'phone', 'meeting', 'other'].includes(channel) ||
      !['inbound', 'outbound', 'internal'].includes(direction) ||
      summaryLength < 2 ||
      summaryLength > 1000
    )
      return res.status(400).json({
        error:
          'Choose a valid channel and direction, and enter a 2 to 1000 character summary.',
      });
    const now = new Date().toISOString();
    const communicationId = transact(db, () => {
      const inserted = db
        .prepare(
          'INSERT INTO company_customer_communications(customer_id,author_uid,channel,direction,summary,created_at) VALUES(?,?,?,?,?,?)',
        )
        .run(id, user.id, channel, direction, cleanSummary, now);
      const communicationId = Number(inserted.lastInsertRowid);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'customer.communication_logged', 'customer', id, now);
      return communicationId;
    });
    res.status(201).json({
      id: communicationId,
      customerId: id,
      channel,
      direction,
      summary: cleanSummary,
      createdAt: now,
    });
  });
  app.post('/api/company/admin/customers/:id/projects', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot create CRM projects.' });
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: 'Customer not found.' });
    const customer = db
      .prepare('SELECT id,expires_at FROM company_customers WHERE id=?')
      .get(id);
    if (!customer)
      return res.status(404).json({ error: 'Customer not found.' });
    const title = clean(req.body?.title, 120),
      description = clean(req.body?.description, 2000);
    if (title.length < 3)
      return res.status(400).json({ error: 'Enter a project title.' });
    const now = new Date().toISOString(),
      reference =
        'PROJ-TB-' +
        new Date().toISOString().slice(0, 10).replaceAll('-', '') +
        '-' +
        randomBytes(4).toString('hex').toUpperCase();
    const projectId = transact(db, () => {
      const inserted = db
        .prepare(
          "INSERT INTO company_projects(reference,customer_id,title,description,status,created_by,created_at,updated_at,expires_at) VALUES(?,?,?,?,'planning',?,?,?,?)",
        )
        .run(
          reference,
          id,
          title,
          description,
          user.id,
          now,
          now,
          customer.expires_at,
        );
      const projectId = Number(inserted.lastInsertRowid);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'project.created', 'project', projectId, now);
      return projectId;
    });
    res.status(201).json({
      id: projectId,
      reference,
      title,
      description,
      status: 'planning',
      createdAt: now,
      expiresAt: customer.expires_at,
    });
  });
  app.patch('/api/company/admin/projects/:id', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot update CRM projects.' });
    const id = Number(req.params.id),
      current = db.prepare('SELECT * FROM company_projects WHERE id=?').get(id);
    if (!Number.isSafeInteger(id) || id < 1 || !current)
      return res.status(404).json({ error: 'Project not found.' });
    const title =
        req.body?.title === undefined
          ? current.title
          : clean(req.body.title, 120),
      description =
        req.body?.description === undefined
          ? current.description
          : clean(req.body.description, 2000),
      status =
        req.body?.status === undefined ? current.status : req.body.status;
    if (
      title.length < 3 ||
      !['planning', 'active', 'on_hold', 'completed', 'cancelled'].includes(
        status,
      )
    )
      return res
        .status(400)
        .json({ error: 'Check the project title and status.' });
    const now = new Date().toISOString();
    transact(db, () => {
      db.prepare(
        'UPDATE company_projects SET title=?,description=?,status=?,updated_at=? WHERE id=?',
      ).run(title, description, status, now, id);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'project.updated', 'project', id, now);
    });
    res.json({
      id,
      reference: current.reference,
      title,
      description,
      status,
      updatedAt: now,
    });
  });
  app.patch('/api/company/admin/customers/:id', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot update customers.' });
    const id = Number(req.params.id),
      body = req.body || {},
      current = db
        .prepare('SELECT * FROM company_customers WHERE id=?')
        .get(id);
    if (!current) return res.status(404).json({ error: 'Customer not found.' });
    const name = body.name === undefined ? current.name : clean(body.name, 100),
      email = body.email === undefined ? current.email : clean(body.email, 254),
      phone = body.phone === undefined ? current.phone : clean(body.phone, 32),
      business =
        body.business === undefined
          ? current.business
          : clean(body.business, 150),
      status = body.status === undefined ? current.status : body.status;
    if (
      name.length < 2 ||
      (email && !validEmail(email)) ||
      (phone && phone.replace(/\D/g, '').length < 7) ||
      !['prospect', 'active', 'inactive'].includes(status)
    )
      return res
        .status(400)
        .json({ error: 'Check the customer details and status.' });
    const now = new Date().toISOString();
    transact(db, () => {
      db.prepare(
        'UPDATE company_customers SET name=?,email=?,phone=?,business=?,status=?,updated_at=? WHERE id=?',
      ).run(name, email, phone, business, status, now, id);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'customer.updated', 'customer', id, now);
      if (body.note !== undefined) {
        const note = clean(body.note, 2000);
        if (!note)
          throw Object.assign(Error('Note cannot be empty.'), { status: 400 });
        db.prepare(
          'INSERT INTO company_customer_notes(customer_id,author_uid,note,created_at) VALUES(?,?,?,?)',
        ).run(id, user.id, note, now);
      }
    });
    res.json({ id, name, email, phone, business, status, updatedAt: now });
  });
  app.get('/api/company/admin/enquiries/:id/notes', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canReadQueue.has(role))
      return res.status(403).json({ error: 'Company staff access required.' });
    const id = Number(req.params.id),
      visible =
        role === 'technical'
          ? db
              .prepare(
                'SELECT 1 FROM company_enquiries WHERE id=? AND assigned_to=?',
              )
              .get(id, user.id)
          : db.prepare('SELECT 1 FROM company_enquiries WHERE id=?').get(id);
    if (!visible) return res.status(404).json({ error: 'Enquiry not found.' });
    res.json({
      notes: db
        .prepare(
          'SELECT n.id,n.note,n.created_at createdAt,u.username author FROM company_enquiry_notes n JOIN users u ON u.id=n.author_uid WHERE n.enquiry_id=? ORDER BY n.id',
        )
        .all(id),
    });
  });
  app.get('/api/company/admin/summary', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canReadSummary.has(role))
      return res.status(403).json({ error: 'Company staff access required.' });
    if (role === 'technical') {
      const assignedEnquiries = db
        .prepare(
          "SELECT COUNT(*) n FROM company_enquiries WHERE assigned_to=? AND archived_at IS NULL AND status IN ('new','in_progress','waiting')",
        )
        .get(user.id).n;
      return res.json({
        role,
        assignedEnquiries,
        outstandingActions: assignedEnquiries,
      });
    }
    const quotes = db
      .prepare(
        `SELECT status,COUNT(*) count FROM company_quotes GROUP BY status`,
      )
      .all();
    const notificationStatus = db
      .prepare(
        "SELECT COALESCE(SUM(status IN ('pending','sending')),0) pending,COALESCE(SUM(status='failed'),0) failed,COALESCE(SUM(status='uncertain'),0) uncertain FROM company_notification_outbox",
      )
      .get();
    const pendingNotifications = notificationStatus.pending;
    const openEnquiries = db
      .prepare(
        "SELECT COUNT(*) n FROM company_enquiries WHERE archived_at IS NULL AND status IN ('new','in_progress','waiting')",
      )
      .get().n;
    const quoteDrafts = db
      .prepare("SELECT COUNT(*) n FROM company_quotes WHERE status='draft'")
      .get().n;
    const pendingNotificationRows = db
      .prepare(
        "SELECT o.id,o.status,o.created_at createdAt,e.reference FROM company_notification_outbox o JOIN company_enquiries e ON e.id=o.enquiry_id WHERE o.status IN ('pending','sending','failed','uncertain') ORDER BY o.id DESC LIMIT 20",
      )
      .all();
    if (role === 'management_readonly')
      return res.json({
        role,
        customerCount: db
          .prepare('SELECT COUNT(*) n FROM company_customers')
          .get().n,
        quotes,
        pendingNotifications,
        failedNotifications: notificationStatus.failed,
        uncertainNotifications: notificationStatus.uncertain,
        outstandingActions:
          openEnquiries +
          quoteDrafts +
          notificationStatus.failed +
          notificationStatus.uncertain,
      });
    res.json({
      role,
      customerCount: db
        .prepare('SELECT COUNT(*) n FROM company_customers')
        .get().n,
      quotes,
      pendingNotifications,
      failedNotifications: notificationStatus.failed,
      uncertainNotifications: notificationStatus.uncertain,
      pendingNotificationRows,
      outstandingActions:
        openEnquiries +
        quoteDrafts +
        notificationStatus.failed +
        notificationStatus.uncertain,
      recentActivity: db
        .prepare(
          'SELECT action,entity_type entityType,entity_id entityId,created_at createdAt FROM company_audit_log ORDER BY id DESC LIMIT 20',
        )
        .all(),
    });
  });
  app.post('/api/company/admin/notifications/:id/retry', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    if (!canManageStaff.has(roleOf(db, user.id)))
      return res.status(403).json({ error: 'Administrator access required.' });
    const id = Number(req.params.id),
      body = req.body;
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: 'Notification not found.' });
    if (
      !body ||
      typeof body !== 'object' ||
      Array.isArray(body) ||
      Object.keys(body).some((key) => key !== 'acknowledgePossibleDuplicate') ||
      (body.acknowledgePossibleDuplicate !== undefined &&
        typeof body.acknowledgePossibleDuplicate !== 'boolean')
    )
      return res.status(400).json({ error: 'Invalid retry request.' });
    const result = transact(db, () => {
      const notification = db
        .prepare('SELECT status FROM company_notification_outbox WHERE id=?')
        .get(id);
      if (!notification) return { status: 'missing' };
      if (!['failed', 'uncertain'].includes(notification.status))
        return { status: 'conflict' };
      if (
        notification.status === 'uncertain' &&
        body.acknowledgePossibleDuplicate !== true
      )
        return { status: 'acknowledgement_required' };
      const now = new Date().toISOString();
      const changed = db
        .prepare(
          "UPDATE company_notification_outbox SET status='pending',last_error_category=NULL,updated_at=? WHERE id=? AND status=?",
        )
        .run(now, id, notification.status).changes;
      if (!changed) return { status: 'conflict' };
      const action =
        notification.status === 'uncertain'
          ? 'notification.uncertain_retry_acknowledged'
          : 'notification.retry_queued';
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, action, 'notification', id, now);
      return {
        status: 'queued',
        duplicateRiskAccepted: notification.status === 'uncertain',
      };
    });
    if (result.status === 'missing')
      return res.status(404).json({ error: 'Notification not found.' });
    if (result.status === 'conflict')
      return res.status(409).json({
        error:
          'Only failed or uncertain notifications can be queued for retry.',
      });
    if (result.status === 'acknowledgement_required')
      return res.status(409).json({
        error:
          'This delivery may already have reached the recipient. Explicitly acknowledge the possible duplicate before retrying.',
      });
    res.status(202).json({
      id,
      status: 'pending',
      queueOnly: true,
      duplicateRiskAccepted: result.duplicateRiskAccepted,
    });
  });
  app.get('/api/company/admin/quotes', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canReadCompanyRecords.has(role))
      return res.status(403).json({ error: 'Company staff access required.' });
    const query = clean(req.query.q, 100),
      status = req.query.status || '';
    if (
      (req.query.q !== undefined && typeof req.query.q !== 'string') ||
      (status && !['draft', 'review'].includes(status))
    )
      return res.status(400).json({ error: 'Invalid quote search or status.' });
    const where = [],
      params = [];
    if (status) {
      where.push('q.status=?');
      params.push(status);
    }
    if (query) {
      where.push(
        "(q.reference LIKE ? ESCAPE '\\' OR q.title LIKE ? ESCAPE '\\' OR c.name LIKE ? ESCAPE '\\')",
      );
      const pattern =
        '%' + query.replace(/[\\%_]/g, (char) => '\\' + char) + '%';
      params.push(pattern, pattern, pattern);
    }
    const quotes = db
      .prepare(
        `SELECT q.id,q.reference,q.title,q.status,q.currency,q.vat_rate_bps vatRateBps,q.discount_cents discountCents,q.subtotal_cents subtotalCents,q.vat_cents vatCents,q.total_cents totalCents,q.expires_on expiresOn,q.created_at createdAt,c.id customerId,c.name customerName
      FROM company_quotes q JOIN company_customers c ON c.id=q.customer_id ${where.length ? 'WHERE ' + where.join(' AND ') + ' ' : ''}ORDER BY q.created_at DESC,q.id DESC LIMIT 100`,
      )
      .all(...params);
    res.json({ quotes });
  });
  app.post('/api/company/admin/customers/:id/quotes', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot create quote drafts.' });
    const customerId = Number(req.params.id),
      customer = db
        .prepare('SELECT id,expires_at FROM company_customers WHERE id=?')
        .get(customerId);
    if (!customer)
      return res.status(404).json({ error: 'Customer not found.' });
    const title = clean(req.body?.title, 160),
      lines = quoteLines(req.body?.lineItems),
      settings = quoteSettings(req.body);
    if (title.length < 2)
      return res.status(400).json({ error: 'Enter a quote title.' });
    if (!settings || !quoteCurrencyMatchesPrices(settings, lines))
      return res.status(400).json({
        error:
          'Choose a supported ISO currency before entering priced line items; check the optional VAT rate, discount and expiry date.',
      });
    const amounts = quoteAmounts(
        lines,
        settings.vatRateBps,
        settings.discountCents,
      ),
      now = new Date().toISOString();
    const reference =
      'DRAFT-TB-' +
      new Date().toISOString().slice(0, 10).replaceAll('-', '') +
      '-' +
      randomBytes(4).toString('hex').toUpperCase();
    const id = transact(db, () => {
      const inserted = db
        .prepare(
          `INSERT INTO company_quotes(reference,customer_id,title,status,currency,vat_rate_bps,discount_cents,subtotal_cents,vat_cents,total_cents,expires_on,created_by,created_at,updated_at,expires_at)
        VALUES(?,?,?,'draft',?,?,?,?,?,?,?,?,?,?,?)`,
        )
        .run(
          reference,
          customerId,
          title,
          settings.currency,
          settings.vatRateBps,
          settings.discountCents,
          amounts.subtotalCents,
          amounts.vatCents,
          amounts.totalCents,
          settings.expiresOn,
          user.id,
          now,
          now,
          customer.expires_at,
        );
      const quoteId = Number(inserted.lastInsertRowid);
      const insertLine = db.prepare(
        'INSERT INTO company_quote_lines(quote_id,position,description,quantity_milli,unit_price_cents) VALUES(?,?,?,?,?)',
      );
      for (const line of lines)
        insertLine.run(
          quoteId,
          line.position,
          line.description,
          line.quantityMilli,
          line.unitPriceCents,
        );
      const snapshot = quoteSnapshot(db, quoteId);
      db.prepare(
        'INSERT INTO company_quote_versions(quote_id,author_uid,snapshot,created_at) VALUES(?,?,?,?)',
      ).run(quoteId, user.id, JSON.stringify(snapshot), now);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'quote.draft_created', 'quote', quoteId, now);
      return quoteId;
    });
    const quote = quoteSnapshot(db, id);
    res.status(201).json({
      id,
      reference,
      status: quote.status,
      title,
      lines: quote.lines,
      ...amounts,
      ...settings,
      termsVersion: null,
      approved: false,
    });
  });
  app.get('/api/company/admin/quotes/:id', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canReadCompanyRecords.has(role))
      return res.status(403).json({ error: 'Company staff access required.' });
    const quote = quoteSnapshot(db, Number(req.params.id));
    if (!quote)
      return res.status(404).json({ error: 'Quote draft not found.' });
    res.json({
      ...quote,
      approved: false,
    });
  });
  app.patch('/api/company/admin/quotes/:id/status', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot change quote review status.' });
    const id = Number(req.params.id),
      requested = req.body?.status;
    if (
      !Number.isSafeInteger(id) ||
      id < 1 ||
      !req.body ||
      Array.isArray(req.body) ||
      Object.keys(req.body).length !== 1 ||
      !['draft', 'review'].includes(requested)
    )
      return res.status(400).json({ error: 'Invalid quote review status.' });
    const current = db
      .prepare('SELECT status FROM company_quotes WHERE id=?')
      .get(id);
    if (!current)
      return res.status(404).json({ error: 'Quote draft not found.' });
    if (!(
      (current.status === 'draft' && requested === 'review') ||
      (current.status === 'review' && requested === 'draft')
    ))
      return res
        .status(409)
        .json({ error: 'Quote review status has already changed.' });
    const now = new Date().toISOString();
    const changed = transact(db, () => {
      const updated = db
        .prepare(
          'UPDATE company_quotes SET status=?,updated_at=? WHERE id=? AND status=?',
        )
        .run(requested, now, id, current.status).changes;
      if (!updated) return false;
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(
        user.id,
        requested === 'review'
          ? 'quote.review_requested'
          : 'quote.review_returned_to_draft',
        'quote',
        id,
        now,
      );
      return true;
    });
    if (!changed)
      return res
        .status(409)
        .json({ error: 'Quote review status has already changed.' });
    res.json({ ...quoteSnapshot(db, id), approved: false, termsVersion: null });
  });
  app.get('/api/company/admin/quotes/:id/versions', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canReadCompanyRecords.has(role))
      return res.status(403).json({ error: 'Company staff access required.' });
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: 'Quote draft not found.' });
    if (!db.prepare('SELECT id FROM company_quotes WHERE id=?').get(id))
      return res.status(404).json({ error: 'Quote draft not found.' });
    const limitValue = req.query.limit,
      beforeValue = req.query.before,
      limit =
        limitValue === undefined
          ? 20
          : typeof limitValue === 'string' && /^\d+$/.test(limitValue)
            ? Number(limitValue)
            : Number.NaN,
      before =
        beforeValue === undefined
          ? null
          : typeof beforeValue === 'string' && /^\d+$/.test(beforeValue)
            ? Number(beforeValue)
            : Number.NaN;
    if (
      !Number.isSafeInteger(limit) ||
      limit < 1 ||
      limit > 20 ||
      (before !== null && (!Number.isSafeInteger(before) || before < 1))
    )
      return res.status(400).json({
        error: 'Use a version page size from 1 to 20 and a positive cursor.',
      });
    const rows = db
      .prepare(
        `SELECT id,author_uid authorUid,snapshot,created_at createdAt
        FROM company_quote_versions
        WHERE quote_id=? AND (? IS NULL OR id<?)
        ORDER BY id DESC LIMIT ?`,
      )
      .all(id, before, before, limit + 1);
    const hasMore = rows.length > limit,
      page = rows.slice(0, limit);
    res.json({
      versions: page.map(({ snapshot, ...version }) => ({
        ...version,
        snapshot: JSON.parse(snapshot),
      })),
      nextBefore: hasMore ? page.at(-1).id : null,
    });
  });
  app.post(
    '/api/company/admin/quotes/:id/versions/:versionId/restore',
    (req, res) => {
      const user = account(req);
      if (!user) return res.status(401).json({ error: 'Sign in required.' });
      const role = roleOf(db, user.id);
      if (!role || !canManage.has(role))
        return res
          .status(403)
          .json({ error: 'This role cannot restore quote drafts.' });
      const id = Number(req.params.id),
        versionId = Number(req.params.versionId);
      if (
        !Number.isSafeInteger(id) ||
        id < 1 ||
        !Number.isSafeInteger(versionId) ||
        versionId < 1
      )
        return res.status(404).json({ error: 'Quote draft not found.' });
      const current = quoteSnapshot(db, id);
      if (!current)
        return res.status(404).json({ error: 'Quote draft not found.' });
      if (current.status !== 'draft')
        return res
          .status(409)
          .json({ error: 'Only unapproved draft quotes can be restored.' });
      const version = db
        .prepare(
          'SELECT snapshot FROM company_quote_versions WHERE quote_id=? AND id=?',
        )
        .get(id, versionId);
      if (!version)
        return res.status(404).json({ error: 'Quote version not found.' });
      let snapshot;
      try {
        snapshot = JSON.parse(version.snapshot);
      } catch {
        return res
          .status(409)
          .json({ error: 'This saved quote version cannot be restored.' });
      }
      const title = clean(snapshot?.title, 160);
      let lines;
      try {
        lines = Array.isArray(snapshot?.lines)
          ? quoteLines(snapshot.lines)
          : null;
      } catch {
        return res
          .status(409)
          .json({ error: 'This saved quote version cannot be restored.' });
      }
      const settings = quoteSettings({
        currency: snapshot?.currency ?? null,
        vatRateBps: snapshot?.vat_rate_bps ?? null,
        discountCents: snapshot?.discount_cents ?? null,
        expiresOn: snapshot?.expires_on ?? null,
      });
      if (
        title.length < 2 ||
        !lines ||
        !settings ||
        !quoteCurrencyMatchesPrices(settings, lines)
      )
        return res
          .status(409)
          .json({ error: 'This saved quote version cannot be restored.' });
      let amounts;
      try {
        amounts = quoteAmounts(
          lines,
          settings.vatRateBps,
          settings.discountCents,
        );
      } catch {
        return res
          .status(409)
          .json({ error: 'This saved quote version cannot be restored.' });
      }
      const now = new Date().toISOString();
      const restoredSuccessfully = transact(db, () => {
        const updated = db
          .prepare(
            "UPDATE company_quotes SET title=?,currency=?,vat_rate_bps=?,discount_cents=?,subtotal_cents=?,vat_cents=?,total_cents=?,expires_on=?,updated_at=? WHERE id=? AND status='draft'",
          )
          .run(
            title,
            settings.currency,
            settings.vatRateBps,
            settings.discountCents,
            amounts.subtotalCents,
            amounts.vatCents,
            amounts.totalCents,
            settings.expiresOn,
            now,
            id,
          );
        if (!updated.changes) return false;
        db.prepare('DELETE FROM company_quote_lines WHERE quote_id=?').run(id);
        const insertLine = db.prepare(
          'INSERT INTO company_quote_lines(quote_id,position,description,quantity_milli,unit_price_cents) VALUES(?,?,?,?,?)',
        );
        for (const line of lines)
          insertLine.run(
            id,
            line.position,
            line.description,
            line.quantityMilli,
            line.unitPriceCents,
          );
        db.prepare(
          'INSERT INTO company_quote_versions(quote_id,author_uid,snapshot,created_at) VALUES(?,?,?,?)',
        ).run(id, user.id, JSON.stringify(quoteSnapshot(db, id)), now);
        db.prepare(
          'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
        ).run(user.id, 'quote.draft_version_restored', 'quote', id, now);
        return true;
      });
      if (!restoredSuccessfully)
        return res
          .status(409)
          .json({ error: 'Only unapproved draft quotes can be restored.' });
      const restored = quoteSnapshot(db, id);
      res.json({
        ...restored,
        approved: false,
        restoredFromVersionId: versionId,
      });
    },
  );
  app.get('/api/company/admin/quotes/:id/draft.pdf', async (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canReadCompanyRecords.has(role))
      return res.status(403).json({ error: 'Company staff access required.' });
    const id = Number(req.params.id);
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: 'Quote draft not found.' });
    const quote = db
      .prepare(
        `SELECT q.id,q.reference,q.title,q.status,q.currency,q.vat_rate_bps,q.discount_cents,q.subtotal_cents,q.vat_cents,q.total_cents,q.expires_on,q.created_at,c.name customer_name,c.business customer_business
      FROM company_quotes q JOIN company_customers c ON c.id=q.customer_id WHERE q.id=?`,
      )
      .get(id);
    if (!quote || quote.status !== 'draft')
      return res.status(404).json({ error: 'Quote draft not found.' });
    if (typeof renderQuoteDraftPdf !== 'function')
      return res
        .status(503)
        .json({ error: 'Internal draft PDF generation is unavailable.' });
    const lines = db
      .prepare(
        'SELECT description,quantity_milli,unit_price_cents FROM company_quote_lines WHERE quote_id=? ORDER BY position',
      )
      .all(id);
    try {
      const pdf = await renderQuoteDraftPdf({ ...quote, lines });
      transact(db, () =>
        db
          .prepare(
            'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
          )
          .run(
            user.id,
            'quote.draft_pdf_generated',
            'quote',
            id,
            new Date().toISOString(),
          ),
      );
      res
        .set({
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Content-Disposition': `attachment; filename="${quote.reference}.pdf"`,
        })
        .type('application/pdf')
        .send(pdf);
    } catch (error) {
      if (error?.status === 503)
        return res
          .status(503)
          .json({ error: 'The PDF queue is busy. Try again shortly.' });
      console.error(
        JSON.stringify({
          event: 'company.quote_pdf.failed',
          requestId: req.requestId,
        }),
      );
      res
        .status(500)
        .json({ error: 'The internal draft PDF could not be generated.' });
    }
  });
  app.patch('/api/company/admin/quotes/:id', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!role || !canManage.has(role))
      return res
        .status(403)
        .json({ error: 'This role cannot update quote drafts.' });
    const id = Number(req.params.id),
      current = quoteSnapshot(db, id);
    if (!current)
      return res.status(404).json({ error: 'Quote draft not found.' });
    if (current.status !== 'draft')
      return res
        .status(409)
        .json({ error: 'Only draft quotes can be edited.' });
    const title =
      req.body?.title === undefined
        ? current.title
        : clean(req.body.title, 160);
    const lines =
      req.body?.lineItems === undefined
        ? current.lines
        : quoteLines(req.body.lineItems);
    const settings = quoteSettings(req.body, {
      currency: current.currency,
      vatRateBps: current.vat_rate_bps,
      discountCents: current.discount_cents,
      expiresOn: current.expires_on,
    });
    if (
      title.length < 2 ||
      !settings ||
      !quoteCurrencyMatchesPrices(settings, lines)
    )
      return res.status(400).json({
        error:
          'Choose a supported ISO currency before entering priced line items; check the draft title, optional VAT rate, discount and expiry date.',
      });
    const amounts = quoteAmounts(
        lines,
        settings.vatRateBps,
        settings.discountCents,
      ),
      now = new Date().toISOString();
    transact(db, () => {
      db.prepare(
        'UPDATE company_quotes SET title=?,currency=?,vat_rate_bps=?,discount_cents=?,subtotal_cents=?,vat_cents=?,total_cents=?,expires_on=?,updated_at=? WHERE id=?',
      ).run(
        title,
        settings.currency,
        settings.vatRateBps,
        settings.discountCents,
        amounts.subtotalCents,
        amounts.vatCents,
        amounts.totalCents,
        settings.expiresOn,
        now,
        id,
      );
      db.prepare('DELETE FROM company_quote_lines WHERE quote_id=?').run(id);
      const insertLine = db.prepare(
        'INSERT INTO company_quote_lines(quote_id,position,description,quantity_milli,unit_price_cents) VALUES(?,?,?,?,?)',
      );
      for (const line of lines)
        insertLine.run(
          id,
          line.position,
          line.description,
          line.quantityMilli,
          line.unitPriceCents,
        );
      db.prepare(
        'INSERT INTO company_quote_versions(quote_id,author_uid,snapshot,created_at) VALUES(?,?,?,?)',
      ).run(id, user.id, JSON.stringify(quoteSnapshot(db, id)), now);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'quote.draft_updated', 'quote', id, now);
    });
    res.json({
      id,
      reference: current.reference,
      status: 'draft',
      title,
      lines,
      ...amounts,
      ...settings,
      termsVersion: null,
      approved: false,
    });
  });
  app.put('/api/company/admin/staff/:id/role', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    if (roleOf(db, user.id) !== 'super_admin')
      return res
        .status(403)
        .json({ error: 'Only a super administrator can change staff roles.' });
    const id = Number(req.params.id),
      nextRole = req.body?.role,
      target = db.prepare('SELECT id FROM users WHERE id=?').get(id);
    if (!target || !Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: 'Account not found.' });
    if (!roles.has(nextRole))
      return res
        .status(400)
        .json({ error: 'Select a supported company role.' });
    const now = new Date().toISOString();
    const result = transact(db, () => {
      const current = roleOf(db, id) || null;
      if (id === user.id && current !== nextRole)
        return {
          error: 'Use another super administrator to change your own role.',
        };
      if (
        current === 'super_admin' &&
        nextRole !== 'super_admin' &&
        db
          .prepare(
            "SELECT COUNT(*) n FROM company_roles r JOIN users u ON u.id=r.uid WHERE r.role='super_admin' AND u.disabled_at IS NULL",
          )
          .get().n <= 1
      )
        return { error: 'The last super administrator cannot be removed.' };
      if (current === nextRole) return { changed: false };
      db.prepare(
        'INSERT INTO company_roles(uid,role,created_at) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET role=excluded.role',
      ).run(id, nextRole, now);
      db.prepare(
        'INSERT INTO company_role_history(target_uid,actor_uid,old_role,new_role,source,created_at) VALUES(?,?,?,?,?,?)',
      ).run(id, user.id, current, nextRole, 'admin_api', now);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'staff.role_changed', 'staff', id, now);
      return { changed: true };
    });
    if (result.error) return res.status(409).json({ error: result.error });
    res.json({ id, role: nextRole, changed: result.changed });
  });
  app.get('/api/company/admin/staff', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    const role = roleOf(db, user.id);
    if (!canManageStaff.has(role))
      return res.status(403).json({ error: 'Administrator access required.' });
    const staff = db
      .prepare(
        "SELECT u.id,u.username,r.role,CASE WHEN u.disabled_at IS NULL THEN 'active' ELSE 'suspended' END status FROM company_roles r JOIN users u ON u.id=r.uid ORDER BY u.username COLLATE NOCASE",
      )
      .all();
    res.json({
      staff,
      canChangeRoles: role === 'super_admin',
      actorId: user.id,
    });
  });
  app.put('/api/company/admin/staff/:id/status', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    if (!canManageStaff.has(roleOf(db, user.id)))
      return res.status(403).json({ error: 'Administrator access required.' });
    const id = Number(req.params.id),
      status = req.body?.status;
    if (!Number.isSafeInteger(id) || id < 1)
      return res.status(404).json({ error: 'Account not found.' });
    if (!['active', 'suspended'].includes(status))
      return res
        .status(400)
        .json({ error: 'Select active or suspended status.' });
    if (id === user.id && status === 'suspended')
      return res.status(409).json({
        error:
          'Use a separate administrator account to suspend your own account.',
      });
    const now = new Date().toISOString();
    const result = transact(db, () => {
      const target = db
        .prepare('SELECT id,disabled_at FROM users WHERE id=?')
        .get(id);
      if (!target || !roleOf(db, id)) return { missing: true };
      const current = target.disabled_at ? 'suspended' : 'active';
      if (current === status) return { changed: false, revokedSessions: 0 };
      if (
        status === 'suspended' &&
        roleOf(db, id) === 'super_admin' &&
        db
          .prepare(
            "SELECT COUNT(*) n FROM company_roles r JOIN users u ON u.id=r.uid WHERE r.role='super_admin' AND u.disabled_at IS NULL",
          )
          .get().n <= 1
      )
        return {
          error: 'The last active super administrator cannot be suspended.',
        };
      if (
        roleOf(db, id) === 'super_admin' &&
        roleOf(db, user.id) !== 'super_admin'
      )
        return {
          error:
            'Only a super administrator can change another super administrator account status.',
        };
      const disabledAt = status === 'suspended' ? now : null,
        disabledBy = status === 'suspended' ? user.id : null;
      db.prepare('UPDATE users SET disabled_at=?,disabled_by=? WHERE id=?').run(
        disabledAt,
        disabledBy,
        id,
      );
      const revokedSessions =
        status === 'suspended'
          ? Number(
              db.prepare('DELETE FROM sessions WHERE uid=?').run(id).changes,
            )
          : 0;
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(
        user.id,
        status === 'suspended' ? 'staff.suspended' : 'staff.reactivated',
        'staff',
        id,
        now,
      );
      return { changed: true, revokedSessions };
    });
    if (result.missing)
      return res.status(404).json({ error: 'Account not found.' });
    if (result.error) return res.status(409).json({ error: result.error });
    res.json({
      id,
      status,
      changed: result.changed,
      revokedSessions: result.revokedSessions,
    });
  });
  app.post('/api/company/admin/staff/:id/sessions/revoke', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({ error: 'Sign in required.' });
    if (!canManageStaff.has(roleOf(db, user.id)))
      return res.status(403).json({ error: 'Administrator access required.' });
    const id = Number(req.params.id);
    if (
      !Number.isSafeInteger(id) ||
      id < 1 ||
      !db.prepare('SELECT id FROM users WHERE id=?').get(id)
    )
      return res.status(404).json({ error: 'Account not found.' });
    if (id === user.id)
      return res.status(409).json({
        error: 'Use a separate administrator account to revoke your sessions.',
      });
    const now = new Date().toISOString();
    const count = transact(db, () => {
      const result = db.prepare('DELETE FROM sessions WHERE uid=?').run(id);
      db.prepare(
        'INSERT INTO company_audit_log(actor_uid,action,entity_type,entity_id,created_at) VALUES(?,?,?,?,?)',
      ).run(user.id, 'staff.sessions_revoked', 'staff', id, now);
      return Number(result.changes);
    });
    res.json({ id, revokedSessions: count });
  });
  return { close: () => clearInterval(retentionTimer) };
}

export function assignCompanyRole(db, uid, role) {
  if (!Number.isSafeInteger(uid) || uid < 1 || !roles.has(role))
    throw new Error('A valid existing user id and company role are required.');
  if (!db.prepare('SELECT 1 FROM users WHERE id=?').get(uid))
    throw new Error('User does not exist.');
  transact(db, () => {
    const current = roleOf(db, uid);
    if (current === role) return;
    if (
      current === 'super_admin' &&
      role !== 'super_admin' &&
      db
        .prepare(
          "SELECT COUNT(*) n FROM company_roles r JOIN users u ON u.id=r.uid WHERE r.role='super_admin' AND u.disabled_at IS NULL",
        )
        .get().n <= 1
    )
      throw new Error('The last super administrator cannot be removed.');
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO company_roles(uid,role,created_at) VALUES(?,?,?) ON CONFLICT(uid) DO UPDATE SET role=excluded.role',
    ).run(uid, role, now);
    db.prepare(
      'INSERT INTO company_role_history(target_uid,actor_uid,old_role,new_role,source,created_at) VALUES(?,NULL,?,?,?,?)',
    ).run(uid, current || null, role, 'offline_bootstrap', now);
  });
}
