import { zipSync, strToU8 } from 'fflate';
import { today, addDays, addMonths, requireFeature } from './plans.mjs';
import {
  ledgerSql,
  documentStatus,
  documentBalance,
  clean,
  fail,
  validDate,
  integer,
  decode,
  entity,
} from './records.mjs';
import { decimal } from './public/decimal.mjs';
import { esc, money, normalize, totals } from './public/document.mjs';

export function range(query, yearStart = 3, date = today()) {
  const month = date.slice(0, 7) + '-01';
  const previous = addMonths(month, -1);
  const weekday = new Date(date + 'T00:00:00Z').getUTCDay() || 7;
  const fiscal =
    Number(date.slice(0, 4)) - (Number(date.slice(5, 7)) < yearStart ? 1 : 0);
  const quarter = Number(month.slice(5, 7));
  const options = {
    today: [date, date],
    week: [addDays(date, 1 - weekday), date],
    month: [month, date],
    previous: [previous, addDays(month, -1)],
    quarter: [addMonths(month, -((quarter - 1) % 3)), date],
    year: [fiscal + '-' + String(yearStart).padStart(2, '0') + '-01', date],
    custom: [query.from, query.to],
  };
  const [from, to] = options[query.period] ?? options.month;
  if (!validDate(from) || !validDate(to) || to < from)
    fail(400, 'Choose a valid date range.');
  return { from, to };
}
const total = (rows, field) => rows.reduce((sum, row) => sum + row[field], 0);
const days = (a, b) => (Date.parse(a) - Date.parse(b)) / 86400000;
const posted = (row) => ['issued', 'sent'].includes(row.status);
const reportingLedger = ledgerSql.replace(
  'd.*',
  "d.id,d.kind,d.status,d.issued,d.due,d.number,d.total,d.vat,d.customer_id,d.archived,json_extract(d.snapshot,'$.to') AS recipient",
);
const validInvoice = (db, bid) =>
  db
    .prepare(
      reportingLedger +
        " WHERE d.bid=? AND d.kind='Invoice' AND d.status IN ('issued','sent') LIMIT 10001",
    )
    .all(bid);
function movements(db, bid) {
  return db
    .prepare(
      `SELECT p.paid_on AS date,p.cents, 'Payment' AS kind,p.id AS id,d.number,d.customer_id,d.id AS invoice_id FROM payments p JOIN documents d ON d.id=p.document_id WHERE d.bid=?
    UNION ALL SELECT r.reversed_on,-p.cents,'Reversal',p.id,d.number,d.customer_id,d.id FROM reversals r JOIN payments p ON p.id=r.payment_id JOIN documents d ON d.id=p.document_id WHERE d.bid=?
    UNION ALL SELECT n.issued,n.cents,'Credit note',n.id,n.number,d.customer_id,d.id FROM credit_notes n JOIN documents d ON d.id=n.document_id WHERE d.bid=?
    ORDER BY 1,4 LIMIT 30001`,
    )
    .all(bid, bid, bid);
}
function guard(rows, max = 10000) {
  if (rows.length > max)
    fail(413, 'This report exceeds the workspace processing limit.');
  return rows;
}
const groupSum = (rows, key, value) =>
  rows.reduce((groups, row) => {
    const label = key(row);
    groups[label] = (groups[label] || 0) + value(row);
    return groups;
  }, Object.create(null));
export function metrics(db, biz, plan, query, date = today()) {
  requireFeature(plan, 'analytics');
  const period = range(query, decode(biz.details).yearStart, date);
  const inRange = (value) => value >= period.from && value <= period.to;
  const all = guard(validInvoice(db, biz.id));
  const entries = guard(movements(db, biz.id), 30000);
  const cash = entries.filter((row) => row.kind !== 'Credit note');
  const invoices = all.filter((row) => inRange(row.issued));
  const outstanding = invoices.filter(documentBalance);
  const overdue = outstanding.filter((row) => row.due < date);
  const invoiced = total(invoices, 'total');
  const allocated = invoices.reduce(
    (sum, row) => sum + Math.min(row.paid, row.total - row.credited),
    0,
  );
  const receivables = invoiced - total(invoices, 'credited');
  const span = 1 + days(period.to, period.from);
  const preceding = addDays(period.from, -span);
  const previous = all.filter(
    (row) => row.issued >= preceding && row.issued < period.from,
  );
  const previousTotal = total(previous, 'total');
  const monthlyInvoices = groupSum(
    invoices,
    (row) => row.issued.slice(0, 7),
    (row) => row.total,
  );
  const monthlyPayments = groupSum(
    cash.filter((row) => inRange(row.date)),
    (row) => row.date.slice(0, 7),
    (row) => row.cents,
  );
  const statuses = groupSum(
    invoices,
    (row) => documentStatus(row, date),
    () => 1,
  );
  const customers = groupSum(
    invoices,
    (row) => row.recipient || 'Unassigned',
    (row) => row.total,
  );
  const recurring = db
    .prepare(
      "SELECT id,next_date FROM recurring WHERE bid=? AND status='active' ORDER BY next_date LIMIT 10",
    )
    .all(biz.id);
  const recent = db
    .prepare(
      "SELECT action,record_id,at FROM audit_events WHERE bid=? AND action LIKE 'customers.%' ORDER BY id DESC LIMIT 10",
    )
    .all(biz.id);
  const output = {
    period,
    invoiced,
    received: total(
      cash.filter((row) => inRange(row.date)),
      'cents',
    ),
    outstanding: outstanding.reduce(
      (sum, row) => sum + documentBalance(row),
      0,
    ),
    overdueValue: overdue.reduce((sum, row) => sum + documentBalance(row), 0),
    outstandingCount: outstanding.length,
    overdueCount: overdue.length,
    average: invoices.length ? Math.round(invoiced / invoices.length) : 0,
    collectionRate: receivables ? allocated / receivables : 0,
    monthlyInvoices,
    monthlyPayments,
    statuses,
    customers,
    recurring,
    recent,
    previousTotal,
  };
  if (plan.features.includes('advanced')) {
    const ageing = { Current: 0, '1–30': 0, '31–60': 0, '61–90': 0, '91+': 0 };
    for (const row of all) {
      const late = days(date, row.due);
      ageing[
        late <= 0
          ? 'Current'
          : late <= 30
            ? '1–30'
            : late <= 60
              ? '31–60'
              : late <= 90
                ? '61–90'
                : '91+'
      ] += documentBalance(row);
    }
    const activity = db
      .prepare(
        `SELECT json_extract(item.value,'$.description') AS description,
      SUM(json_extract(item.value,'$.quantity')) AS quantity
      FROM documents d,json_each(d.snapshot,'$.items') item WHERE d.bid=? AND d.kind='Invoice' AND d.status IN ('issued','sent')
        AND d.issued BETWEEN ? AND ? GROUP BY description ORDER BY quantity DESC LIMIT 100`,
      )
      .all(biz.id, period.from, period.to);
    const profile = decode(biz.details);
    const projections = db
      .prepare(
        "SELECT next_date,template FROM recurring WHERE bid=? AND status='active' ORDER BY next_date,id LIMIT 20",
      )
      .all(biz.id)
      .map((row) => ({
        date: row.next_date,
        total: totals(
          normalize({
            ...decode(row.template),
            vat: profile.vat,
            taxMode: profile.tax,
            rate: profile.rate,
          }),
        ).total,
      }));
    const receivedByInvoice = Map.groupBy(cash, (row) => row.invoice_id);
    const paidInDays = invoices
      .filter((row) => row.paid > 0 && !documentBalance(row))
      .flatMap((row) => {
        const entries = receivedByInvoice.get(row.id) || [];
        const reversed = new Set(
          entries
            .filter((payment) => payment.kind === 'Reversal')
            .map((payment) => payment.id),
        );
        const payments = entries.filter(
          (payment) => payment.kind === 'Payment' && !reversed.has(payment.id),
        );
        return payments.length ? [days(payments.at(-1).date, row.issued)] : [];
      });
    const businesses = db
      .prepare(
        `SELECT b.name,COALESCE(SUM(d.total),0) AS invoiced FROM businesses b LEFT JOIN documents d
      ON d.bid=b.id AND d.kind='Invoice' AND d.status IN ('issued','sent') AND d.issued BETWEEN ? AND ?
      WHERE b.uid=? GROUP BY b.id ORDER BY b.id`,
      )
      .all(period.from, period.to, biz.uid);
    output.advanced = {
      ageing,
      concentration: Object.fromEntries(
        Object.entries(customers).map(([name, cents]) => [
          name,
          invoiced ? cents / invoiced : 0,
        ]),
      ),
      growth: previousTotal ? (invoiced - previousTotal) / previousTotal : null,
      paidInDays: paidInDays.length
        ? paidInDays.reduce((a, b) => a + b, 0) / paidInDays.length
        : null,
      products: Object.fromEntries(
        activity.map((row) => [row.description, row.quantity]),
      ),
      businesses,
      projections,
    };
  }
  return output;
}
function statement(db, biz, id, query) {
  const customer = entity(db, 'customers', biz.id, id);
  const period = range(query, decode(biz.details).yearStart);
  const rows = guard(validInvoice(db, biz.id))
    .filter((row) => row.customer_id === id)
    .map((row) => ({
      date: row.issued,
      number: row.number,
      kind: 'Invoice',
      change: row.total,
    }));
  rows.push(
    ...guard(movements(db, biz.id), 30000)
      .filter((row) => row.customer_id === id)
      .map((row) => ({
        date: row.date,
        number: row.number,
        kind: row.kind,
        change: -row.cents,
      })),
  );
  rows.sort(
    (a, b) => a.date.localeCompare(b.date) || a.kind.localeCompare(b.kind),
  );
  const opening = total(
    rows.filter((row) => row.date < period.from),
    'change',
  );
  const activity = rows.filter(
    (row) => row.date >= period.from && row.date <= period.to,
  );
  return {
    customer: customer.name,
    period,
    opening,
    activity,
    closing: opening + total(activity, 'change'),
  };
}
function vat(db, biz, query) {
  const period = range(query, decode(biz.details).yearStart);
  const rows = guard(validInvoice(db, biz.id)).filter(
    (row) => row.issued >= period.from && row.issued <= period.to,
  );
  const notes = db
    .prepare(
      'SELECT number,issued,vat,cents FROM credit_notes WHERE bid=? AND issued BETWEEN ? AND ? LIMIT 10001',
    )
    .all(biz.id, period.from, period.to);
  const credited = total(guard(notes), 'vat');
  return {
    period,
    invoiceVat: total(rows, 'vat'),
    creditVat: credited,
    netVat: total(rows, 'vat') - credited,
    invoices: rows
      .filter((row) => row.vat)
      .map(({ number, issued, vat, total }) => ({
        number,
        issued,
        vat,
        total,
      })),
    notes,
  };
}
const formulaSafe = (value) =>
  /^[\s\u0000-\u001f]*[=+\-@]/.test(value) || /^[\t\r\n]/.test(value)
    ? "'" + value
    : value;
export function csv(rows) {
  return (
    '\uFEFF' +
    rows
      .map((row) =>
        row
          .map(
            (value) =>
              '"' +
              formulaSafe(String(value ?? '')).replaceAll('"', '""') +
              '"',
          )
          .join(','),
      )
      .join('\r\n')
  );
}
export function xlsx(rows) {
  const xml = (body) =>
    strToU8('<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' + body);
  const ns = 'http://schemas.openxmlformats.org/';
  const relationships = ns + 'officeDocument/2006/relationships';
  return zipSync({
    '[Content_Types].xml': xml(
      '<Types xmlns="' +
        ns +
        'package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    ),
    '_rels/.rels': xml(
      '<Relationships xmlns="' +
        ns +
        'package/2006/relationships"><Relationship Id="rId1" Type="' +
        relationships +
        '/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    ),
    'xl/workbook.xml': xml(
      '<workbook xmlns="' +
        ns +
        'spreadsheetml/2006/main" xmlns:r="' +
        relationships +
        '"><sheets><sheet name="TitanByte" sheetId="1" r:id="rId1"/></sheets></workbook>',
    ),
    'xl/_rels/workbook.xml.rels': xml(
      '<Relationships xmlns="' +
        ns +
        'package/2006/relationships"><Relationship Id="rId1" Type="' +
        relationships +
        '/worksheet" Target="worksheets/sheet1.xml"/></Relationships>',
    ),
    'xl/worksheets/sheet1.xml': xml(
      '<worksheet xmlns="' +
        ns +
        'spreadsheetml/2006/main"><sheetData>' +
        rows
          .map(
            (row) =>
              '<row>' +
              row
                .map((value) =>
                  typeof value === 'number'
                    ? '<c><v>' + value + '</v></c>'
                    : '<c t="inlineStr"><is><t xml:space="preserve">' +
                      esc(
                        String(value ?? '').replace(
                          /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,
                          '',
                        ),
                      ) +
                      '</t></is></c>',
                )
                .join('') +
              '</row>',
          )
          .join('') +
        '</sheetData></worksheet>',
    ),
  });
}
function exportRows(db, biz, plan, key, query) {
  const period = range(query, decode(biz.details).yearStart);
  if (key === 'analytics')
    return Object.entries(metrics(db, biz, plan, query)).map(
      ([name, value]) => [
        name,
        typeof value === 'object' ? JSON.stringify(value) : value,
      ],
    );
  if (key === 'vat') {
    requireFeature(plan, 'vat');
    const report = vat(db, biz, query);
    return [
      ['Number', 'Date', 'VAT (ZAR)', 'Type'],
      ...report.invoices.map((row) => [
        row.number,
        row.issued,
        decimal(row.vat),
        'Invoice',
      ]),
      ...report.notes.map((row) => [
        row.number,
        row.issued,
        decimal(-row.vat),
        'Credit note',
      ]),
    ];
  }
  if (key === 'audit') {
    requireFeature(plan, 'audit');
    return [
      ['Date', 'Action', 'Record'],
      ...guard(
        db
          .prepare(
            'SELECT at,action,record_id FROM audit_events WHERE bid=? AND at>=? AND at<? ORDER BY id LIMIT 10001',
          )
          .all(biz.id, period.from, addDays(period.to, 1)),
      ).map((row) => [row.at, row.action, row.record_id]),
    ];
  }
  if (key === 'payments')
    return [
      ['Date', 'Type', 'Reference document', 'Amount (ZAR)'],
      ...guard(movements(db, biz.id), 30000)
        .filter(
          (row) =>
            row.kind !== 'Credit note' &&
            row.date >= period.from &&
            row.date <= period.to,
        )
        .map((row) => [row.date, row.kind, row.number, decimal(row.cents)]),
    ];
  if (key === 'customers' || key === 'catalogue') {
    const rows = guard(
      db
        .prepare(
          'SELECT * FROM ' +
            key +
            ' WHERE bid=? AND archived=? AND name LIKE ? ORDER BY name LIMIT 10001',
        )
        .all(
          biz.id,
          query.archived === '1' ? 1 : 0,
          '%' + clean(query.q, 100) + '%',
        ),
    );
    return key === 'customers'
      ? [
          ['Name', 'Email', 'Phone', 'Billing', 'VAT number'],
          ...rows.map((row) => {
            const data = decode(row.details);
            return [row.name, row.email, data.phone, data.billing, data.vatId];
          }),
        ]
      : [
          ['Name', 'SKU', 'Unit price (ZAR)', 'Unit', 'Tax', 'Category'],
          ...rows.map((row) => {
            const data = decode(row.details);
            return [
              row.name,
              row.sku,
              data.price,
              data.unit,
              data.tax,
              data.category,
            ];
          }),
        ];
  }
  if (!['invoices', 'quotations', 'outstanding', 'overdue'].includes(key))
    fail(404, 'Report not found.');
  const rows = guard(
    db
      .prepare(
        reportingLedger +
          ' WHERE d.bid=? AND d.kind=? AND d.issued BETWEEN ? AND ? AND d.archived=? LIMIT 10001',
      )
      .all(
        biz.id,
        key === 'quotations' ? 'Quote' : 'Invoice',
        period.from,
        period.to,
        query.archived === '1' ? 1 : 0,
      ),
  );
  return [
    [
      'Number',
      'Issued',
      'Due',
      'Customer',
      'Status',
      'Total (ZAR)',
      'Outstanding (ZAR)',
    ],
    ...rows
      .filter((row) => {
        if (query.status && documentStatus(row) !== query.status) return false;
        if (
          query.q &&
          !((row.number || '') + ' ' + row.recipient)
            .toLowerCase()
            .includes(clean(query.q, 100).toLowerCase())
        )
          return false;
        if (key === 'overdue') return documentStatus(row) === 'overdue';
        if (key === 'outstanding')
          return posted(row) && documentBalance(row) > 0;
        return true;
      })
      .map((row) => [
        row.number,
        row.issued,
        row.due,
        row.recipient,
        documentStatus(row),
        decimal(row.total),
        row.kind === 'Invoice' && posted(row)
          ? decimal(documentBalance(row))
          : '',
      ]),
  ];
}
function printable(title, heading, lines) {
  return (
    '<article class="document"><header class="masthead"><h2>' +
    esc(title) +
    '</h2><p>' +
    esc(heading) +
    '</p></header><div class="paper-body"><table><tbody>' +
    lines
      .map(
        (row) =>
          '<tr>' +
          row.map((cell) => '<td>' + esc(cell) + '</td>').join('') +
          '</tr>',
      )
      .join('') +
    '</tbody></table></div></article>'
  );
}
const zar = (cents) => money(cents, 'ZAR');
export function installReports(routes, db, base, exportPdf) {
  routes.get(base + '/analytics', (req, res) =>
    res.json(metrics(db, req.biz, req.plan, req.query)),
  );
  routes.get(base + '/payments', (req, res) => {
    requireFeature(req.plan, 'payments');
    const period = range(req.query, decode(req.biz.details).yearStart);
    res.json({
      period,
      records: guard(movements(db, req.biz.id), 30000)
        .filter(
          (row) =>
            row.kind !== 'Credit note' &&
            row.date >= period.from &&
            row.date <= period.to,
        )
        .slice(-200)
        .reverse(),
    });
  });
  routes.get(base + '/vat', (req, res) => {
    requireFeature(req.plan, 'vat');
    res.json(vat(db, req.biz, req.query));
  });
  const statementPath = base + '/customers/:id/statement';
  routes.get(statementPath, (req, res) => {
    requireFeature(req.plan, 'statements');
    res.json(
      statement(
        db,
        req.biz,
        integer(req.params.id, 1, Number.MAX_SAFE_INTEGER, 0),
        req.query,
      ),
    );
  });
  routes.post(statementPath + '/pdf', (req, res) => {
    requireFeature(req.plan, 'statements');
    const report = statement(
      db,
      req.biz,
      integer(req.params.id, 1, Number.MAX_SAFE_INTEGER, 0),
      req.body || {},
    );
    if (report.activity.length > 300)
      fail(413, 'Choose a shorter date range for this PDF.');
    const html = printable(
      'Customer statement',
      req.biz.name +
        ' · ' +
        report.customer +
        ' · ' +
        report.period.from +
        ' – ' +
        report.period.to,
      [
        ['Opening balance', '', '', zar(report.opening)],
        ...report.activity.map((row) => [
          row.date,
          row.kind,
          row.number,
          zar(row.change),
        ]),
        ['Closing balance', '', '', zar(report.closing)],
      ],
    );
    return exportPdf(
      req.user.id,
      { html, number: 'customer-statement' },
      res,
      'customer statement',
      'statements',
    );
  });
  routes.post(base + '/credit-notes/:id/pdf', (req, res) => {
    requireFeature(req.plan, 'creditNotes');
    const note = entity(
      db,
      'credit_notes',
      req.biz.id,
      integer(req.params.id, 1, Number.MAX_SAFE_INTEGER, 0),
    );
    const invoice = db
      .prepare('SELECT number,snapshot FROM documents WHERE id=? AND bid=?')
      .get(note.document_id, req.biz.id);
    const original = decode(invoice.snapshot);
    const html = printable(
      'Credit note ' + note.number,
      req.biz.name + ' · ' + note.issued,
      [
        ['Original invoice', invoice.number],
        ['Supplier', original.from],
        ['Supplier details', original.fromDetails],
        ['Supplier VAT', original.vatId],
        ['Customer', original.to],
        ['Customer details', original.toDetails],
        ['Customer VAT', original.toVatId],
        ['Adjustment reason', note.reason],
        ['Adjustment excluding VAT', zar(note.cents - note.vat)],
        ['VAT adjustment', zar(note.vat)],
        ['Total adjustment', zar(note.cents)],
      ],
    );
    return exportPdf(
      req.user.id,
      { html, number: note.number },
      res,
      'credit note',
      'creditNotes',
    );
  });
  routes.get(base + '/exports/:kind', (req, res) => {
    requireFeature(req.plan, 'exports');
    const rows = exportRows(db, req.biz, req.plan, req.params.kind, req.query);
    if (req.query.format === 'xlsx')
      return res
        .attachment(req.params.kind + '.xlsx')
        .type(
          'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        )
        .send(Buffer.from(xlsx(rows)));
    res
      .attachment(req.params.kind + '.csv')
      .type('text/csv')
      .send(csv(rows));
  });
}
