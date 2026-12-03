import { esc, renderDocument } from './document.mjs';
import {
  get,
  send,
  request,
  download,
  bizPath,
  getActiveBusiness,
  setActiveBusiness,
  tierName,
  query,
  cash,
  dateLabel,
  localDay,
} from './workspace-client.mjs';

try {
  document.documentElement.dataset.theme =
    localStorage.getItem('titanbyte-theme') || 'light';
} catch {}
const $ = (id) => document.getElementById(id);
const main = $('finance-main');
const dlg = $('finance-dialog');
const dialogContent = $('dialog-content');
const url = new URL(location.href);
const current = url.searchParams.get('page') || 'overview';
if (current === 'subscription')
  document.body.classList.add('subscription-view');
const params = Object.fromEntries(url.searchParams);
const account = await get('/account').catch((error) => {
  main.textContent = error.message;
  throw error;
});
const { plan } = account.credit;
const can = (feature) => plan.features.includes(feature);
const businesses = account.businesses.slice(0, plan.limits.businesses);
const business =
  businesses.find((row) => row.id === getActiveBusiness()) || businesses[0];
const path = business ? bizPath(business.id) : '';
const menu = [
  ['overview', 'Overview', 'manage'],
  ['invoices', 'Invoices', 'manage'],
  ['quotations', 'Quotations', 'manage'],
  ['customers', 'Customers', 'manage'],
  ['catalogue', 'Products and services', 'manage'],
  ['payments', 'Payments', 'payments'],
  ['recurring', 'Recurring invoices', 'recurring'],
  ['reminders', 'Reminders', 'reminders'],
  ['analytics', 'Analytics', 'analytics'],
  ['reports', 'Reports', 'exports'],
  ['businesses', 'Business profiles', 'manage'],
  ['settings', 'Settings'],
  ['subscription', 'Subscription'],
];
const link = (key, extra = {}) => query({ page: key, ...extra });
const action = (id, label) =>
  '<button type="button" data-action="' + id + '">' + esc(label) + '</button>';
const href = (target, label, kind = '') =>
  '<a class="' + kind + '" href="' + esc(target) + '">' + esc(label) + '</a>';
const actions = (...values) =>
  '<div class="finance-toolbar">' + values.join('') + '</div>';
const table = (columns, rows, empty = 'There are no records for this view.') =>
  rows.length
    ? '<div class="finance-table"><table><thead><tr>' +
      columns
        .map((column) => '<th scope="col">' + esc(column) + '</th>')
        .join('') +
      '</tr></thead><tbody>' +
      rows
        .map(
          (row) =>
            '<tr>' +
            row.map((value) => '<td>' + value + '</td>').join('') +
            '</tr>',
        )
        .join('') +
      '</tbody></table></div>'
    : '<p>' + esc(empty) + '</p>';
const cards = (values) =>
  '<div class="finance-grid">' +
  values
    .map(
      ([title, value, description]) =>
        '<article class="finance-card"><h2>' +
        esc(title) +
        '</h2><strong>' +
        esc(value) +
        '</strong>' +
        (description ? '<p>' + esc(description) + '</p>' : '') +
        '</article>',
    )
    .join('') +
  '</div>';
const plain = (...row) => row.map(esc);
const labelFor = (key) =>
  menu.find((row) => row[0] === key)?.[1] || 'Workspace';
const message = (text) => {
  const status = $('work-status');
  status.hidden = false;
  status.textContent = text;
};
const body = (title, html) => {
  main.innerHTML = '<h1 id="page-title">' + esc(title) + '</h1>' + html;
};
const bindings = new Map();
let actionIndex = 0;
const trigger = (label, handler) => {
  const id = 'action-' + ++actionIndex;
  bindings.set(id, handler);
  return action(id, label);
};
function listen(element) {
  element.addEventListener('click', async (event) => {
    const control = event.target.closest('[data-action]');
    if (!control || control.disabled) return;
    const handler = bindings.get(control.dataset.action);
    if (!handler) return;
    control.disabled = true;
    try {
      await handler();
    } catch (error) {
      message(error.message);
    } finally {
      control.disabled = false;
    }
  });
}
listen(main);
listen(dlg);
function option(value, text, selected) {
  return (
    '<option value="' +
    esc(value) +
    '"' +
    (value === selected ? ' selected' : '') +
    '>' +
    esc(text) +
    '</option>'
  );
}
function fields(spec, data = {}) {
  return (
    '<div class="finance-fields">' +
    spec
      .map(([key, label, type = 'text', values, required]) => {
        const value = data[key] ?? '';
        const name = ' name="' + esc(key) + '"';
        const mandatory = required ? ' required' : '';
        if (type === 'textarea')
          return (
            '<label>' +
            esc(label) +
            '<textarea' +
            name +
            mandatory +
            '>' +
            esc(value) +
            '</textarea></label>'
          );
        if (type === 'select')
          return (
            '<label>' +
            esc(label) +
            '<select' +
            name +
            mandatory +
            '>' +
            values
              .map((item) =>
                Array.isArray(item)
                  ? option(item[0], item[1], value)
                  : option(item, item, value),
              )
              .join('') +
            '</select></label>'
          );
        if (type === 'checkbox')
          return (
            '<label><input type="checkbox"' +
            name +
            (value ? ' checked' : '') +
            '>' +
            esc(label) +
            '</label>'
          );
        if (type === 'file')
          return (
            '<label>' +
            esc(label) +
            '<input type="file"' +
            name +
            ' accept="image/png"></label>'
          );
        return (
          '<label>' +
          esc(label) +
          '<input type="' +
          esc(type) +
          '"' +
          name +
          ' value="' +
          esc(value) +
          '"' +
          mandatory +
          (type === 'number' ? ' step="any" min="0"' : '') +
          '></label>'
        );
      })
      .join('') +
    '</div>'
  );
}
function modal(title, html) {
  dialogContent.innerHTML =
    '<div class="finance-dialog"><div class="dialog-head"><h2>' +
    esc(title) +
    '</h2>' +
    trigger('Close', () => dlg.close()) +
    '</div>' +
    html +
    '</div>';
  if (!dlg.open) dlg.showModal();
}
function form(title, spec, initial, submit, description = '') {
  modal(
    title,
    '<form id="workspace-form">' +
      (description ? '<p>' + esc(description) + '</p>' : '') +
      fields(spec, initial) +
      '<p class="finance-form-error" role="alert"></p><div class="dialog-actions"><button class="primary">Save</button></div></form>',
  );
  $('workspace-form').onsubmit = async (event) => {
    event.preventDefault();
    const node = event.target;
    const button = node.querySelector('.primary');
    button.disabled = true;
    try {
      const values = Object.fromEntries(new FormData(node));
      for (const [key, , type] of spec) {
        if (type === 'checkbox') values[key] = node.elements[key].checked;
        if (type === 'file') {
          const file = node.elements[key].files[0];
          if (!file) {
            delete values[key];
            continue;
          }
          if (file.type !== 'image/png' || file.size > 1_100_000)
            throw Error('Choose a PNG image under 1.1 MB.');
          values[key] = await new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(Error('Could not read the image.'));
            reader.readAsDataURL(file);
          });
        }
      }
      await submit(values);
    } catch (error) {
      node.querySelector('[role=alert]').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  };
}
const reload = () => location.reload();
const write = (url, values, method) => send(url, values, method).then(reload);
const pdf = async (url, name, body = {}) => {
  await download(await request(url, body), name + '.pdf');
  message('PDF downloaded.');
};
const routeOptions = menu.filter(
  ([key, , feature]) =>
    !feature ||
    can(feature) ||
    (['customers', 'analytics', 'recurring'].includes(key) && can('manage')),
);
$('finance-menu').innerHTML = routeOptions
  .map(
    ([key, title, feature]) =>
      '<a href="' +
      esc(link(key)) +
      '"' +
      (current === key ? ' aria-current="page"' : '') +
      '>' +
      esc(title) +
      (feature && !can(feature)
        ? ' <span aria-label="Upgrade required">⌑</span>'
        : '') +
      '</a>',
  )
  .join('');
const nav = $('finance-menu');
const activeLink = nav.querySelector('[aria-current=page]');
if (activeLink && nav.scrollWidth > nav.clientWidth) {
  const delta =
    activeLink.getBoundingClientRect().right -
    nav.getBoundingClientRect().right;
  if (delta > 0) nav.scrollLeft += delta;
}
if (business) {
  $('business-label').hidden = false;
  $('business-switch').innerHTML = businesses
    .map((row) => option(row.id, row.name, business.id))
    .join('');
  $('business-switch').onchange = (event) => {
    setActiveBusiness(event.target.value);
    location.href = link(current);
  };
}
const periodOptions = [
  ['today', 'Today'],
  ['week', 'This week'],
  ['month', 'This month'],
  ['previous', 'Previous month'],
  ['quarter', 'This quarter'],
  ['year', 'This financial year'],
  ['custom', 'Custom date range'],
];
function filters(entries) {
  return (
    '<form class="finance-toolbar"><input type="hidden" name="page" value="' +
    esc(current) +
    '">' +
    fields(entries, { period: 'month', ...params }) +
    '<button>Apply filters</button></form>'
  );
}
const periods = () =>
  filters([
    ['period', 'Date period', 'select', periodOptions],
    ['from', 'Start date', 'date'],
    ['to', 'End date', 'date'],
  ]);
const filterDates = () => ({
  period: params.period,
  from: params.from,
  to: params.to,
});
function pagination(data) {
  return actions(
    data.page > 1
      ? href(link(current, { ...params, p: data.page - 1 }), 'Previous page')
      : '',
    data.more
      ? href(link(current, { ...params, p: data.page + 1 }), 'Next page')
      : '',
  );
}
const businessesSpec = [
  ['name', 'Business name', 'text', null, true],
  ['address', 'Address', 'textarea'],
  ['email', 'Email', 'email'],
  ['phone', 'Phone', 'tel'],
  ['registration', 'Business registration number'],
  ['vat', 'Business is registered for VAT', 'checkbox'],
  ['vatId', 'VAT registration number'],
  ['rate', 'VAT rate %', 'number'],
  [
    'tax',
    'Tax treatment',
    'select',
    [
      ['exclusive', 'Tax-exclusive'],
      ['inclusive', 'Tax-inclusive'],
    ],
  ],
  ['yearStart', 'First month of financial year (1–12)', 'number'],
  ['bank', 'Bank'],
  ['holder', 'Account holder'],
  ['account', 'Account number'],
  ['branch', 'Branch code'],
  ['swift', 'SWIFT / BIC'],
  ['paymentInstructions', 'EFT instructions', 'textarea'],
  ['invoicePrefix', 'Invoice prefix'],
  ['quotePrefix', 'Quotation prefix'],
  ['creditPrefix', 'Credit note prefix'],
  ['accent', 'Document accent', 'color'],
  ['brandUrl', 'Brand website', 'url'],
  ['logo', 'Business logo (PNG)', 'file'],
];
function businessForm(record = null) {
  form(
    record ? 'Edit business' : 'New business',
    businessesSpec,
    record
      ? { ...record.details, name: record.name }
      : { rate: 15, tax: 'exclusive', yearStart: 3, accent: '#d8fa16' },
    async (values) => {
      if (record?.details.logo && !values.logo)
        values.logo = record.details.logo;
      const saved = await send(
        record ? path : '/businesses',
        values,
        record ? 'PUT' : 'POST',
      );
      if (saved.id) setActiveBusiness(saved.id);
      location.href = link('businesses');
    },
  );
}
function upgrade(feature = 'manage') {
  const tier = account.plans
    .toReversed()
    .find((row) => row.features.includes(feature));
  body(
    'Available on ' + tierName(tier.key),
    '<p>' +
      esc(labelFor(current)) +
      ' requires ' +
      tierName(tier.key) +
      ' at R' +
      tier.monthly +
      ' per month or R' +
      tier.yearly +
      ' per year.</p>' +
      actions(
        href(link('subscription'), 'Compare plans', 'primary'),
        href('./', 'Continue editing'),
      ),
  );
}
async function renderBusinesses() {
  const record = business ? await get(path) : null;
  body(
    'Business profiles',
    '<p>Set the identity, invoice numbering, tax and EFT details used by this workspace.</p>' +
      (record
        ? table(
            ['Business', 'Invoice prefix', 'VAT'],
            [
              plain(
                record.name,
                record.details.invoicePrefix,
                record.details.vat ? 'Registered' : 'VAT not charged',
              ),
            ],
          )
        : '<p>Create your first business before saving documents or managing customers.</p>') +
      actions(
        record ? trigger('Edit business', () => businessForm(record)) : '',
        businesses.length < plan.limits.businesses
          ? trigger('New business', () => businessForm())
          : href(link('subscription'), 'See profile limits'),
      ),
  );
}
const customerSpec = [
  ['name', 'Customer name', 'text', null, true],
  [
    'kind',
    'Customer type',
    'select',
    [
      ['company', 'Company'],
      ['individual', 'Individual'],
    ],
  ],
  ['contact', 'Contact person'],
  ['email', 'Email', 'email'],
  ['phone', 'Telephone', 'tel'],
  ['registration', 'Company registration number'],
  ['vatId', 'VAT registration number'],
  ['terms', 'Default payment terms (days)', 'number'],
  ['billing', 'Billing address', 'textarea'],
  ['delivery', 'Delivery address', 'textarea'],
  ['notes', 'Internal notes', 'textarea'],
  ['reminders', 'Allow reminder emails', 'checkbox'],
  ['archived', 'Archived', 'checkbox'],
];
const catalogueSpec = [
  ['name', 'Product or service name', 'text', null, true],
  ['sku', 'SKU or reference'],
  ['price', 'Unit price (ZAR)', 'number', null, true],
  ['unit', 'Unit of measurement'],
  ['category', 'Category'],
  [
    'tax',
    'Tax treatment',
    'select',
    [
      ['standard', 'Standard'],
      ['zero', 'Zero-rated'],
      ['exempt', 'Exempt'],
    ],
  ],
  ['description', 'Description', 'textarea'],
  ['archived', 'Archived', 'checkbox'],
];
async function renderDirectory() {
  const customers = current === 'customers';
  const endpoint = path + '/' + current;
  const data = await get(
    endpoint +
      query({
        page: params.p,
        q: params.q,
        archived: params.archived,
        sort: params.sort,
      }),
  );
  const editor = (record) =>
    form(
      record
        ? 'Edit ' + (customers ? 'customer' : 'item')
        : 'Add ' + (customers ? 'customer' : 'item'),
      customers ? customerSpec : catalogueSpec,
      record
        ? { ...record.details, ...record }
        : { terms: 30, reminders: true, kind: 'company', tax: 'standard' },
      (value) =>
        write(
          record ? endpoint + '/' + record.id : endpoint,
          value,
          record ? 'PUT' : 'POST',
        ),
    );
  const rows = data.records.map((row) => [
    esc(row.name),
    esc(customers ? row.email : row.sku),
    esc(
      customers
        ? row.details.contact
        : cash(Math.round(row.details.price * 100)),
    ),
    actions(
      trigger('Edit', () => editor(row)),
      customers ? href(link('invoices', { customer: row.id }), 'Invoices') : '',
      customers ? href(link('quotations', { customer: row.id }), 'Quotes') : '',
      customers && can('statements')
        ? trigger('Statement', () => openStatement(row))
        : '',
    ),
  ]);
  body(
    labelFor(current),
    actions(
      trigger(customers ? 'Add customer' : 'Add item', () => editor()),
      href(link('subscription'), 'Plan limits'),
    ) +
      filters([
        ['q', 'Search'],
        [
          'archived',
          'Records',
          'select',
          [
            ['0', 'Active'],
            ['1', 'Archived'],
          ],
        ],
        [
          'sort',
          'Sort by',
          'select',
          [
            ['name', 'Name'],
            ['recent', 'Most recent'],
          ],
        ],
      ]) +
      table(
        customers
          ? ['Customer', 'Email', 'Contact', 'Actions']
          : ['Name', 'SKU', 'Price', 'Actions'],
        rows,
      ) +
      pagination(data),
  );
}
async function openStatement(customer) {
  const reportPath = path + '/customers/' + customer.id + '/statement';
  const rangeSpec = [
    ['period', 'Date period', 'select', periodOptions],
    ['from', 'Start date', 'date'],
    ['to', 'End date', 'date'],
  ];
  form(
    'Customer statement',
    rangeSpec,
    { period: 'month' },
    async (values) => {
      const report = await get(reportPath + query(values));
      const rows = report.activity.map((row) =>
        plain(dateLabel(row.date), row.kind, row.number, cash(row.change)),
      );
      modal(
        customer.name,
        table(['Date', 'Type', 'Reference', 'Amount'], rows) +
          cards([
            ['Opening balance', cash(report.opening)],
            ['Closing balance', cash(report.closing)],
          ]) +
          actions(
            trigger('Download statement PDF', () =>
              pdf(reportPath + '/pdf', 'customer-statement', values),
            ),
          ),
      );
    },
    'Choose a date range for invoices, payments and credit notes.',
  );
}
const documentEndpoint = () => path + '/documents';
const editorLink = (documentId, kind) =>
  './' + query({ business: business.id, document: documentId, kind });
const docStatuses = [
  'draft',
  'issued',
  'sent',
  'partially paid',
  'paid',
  'credited',
  'overdue',
  'cancelled',
  'void',
];
async function renderDocuments() {
  const kind = current === 'quotations' ? 'Quote' : 'Invoice';
  const data = await get(
    documentEndpoint() +
      query({
        kind,
        page: params.p,
        q: params.q,
        status: params.status,
        archived: params.archived,
        customer: params.customer,
      }),
  );
  const rows = data.records.map((row) => [
    ...plain(
      row.number || 'Draft',
      row.status,
      dateLabel(row.due),
      cash(row.total),
      kind === 'Quote' || !['issued', 'sent'].includes(row.lifecycle)
        ? '—'
        : cash(row.balance),
    ),
    trigger('Open', () => openDocument(row.id)),
  ]);
  body(
    labelFor(current),
    actions(
      href(
        editorLink(null, kind),
        kind === 'Quote' ? 'New quotation' : 'New invoice',
        'primary',
      ),
    ) +
      filters([
        ['q', 'Search reference or customer'],
        ['status', 'Status', 'select', [['', 'All statuses'], ...docStatuses]],
        [
          'archived',
          'Records',
          'select',
          [
            ['0', 'Active'],
            ['1', 'Archived'],
          ],
        ],
      ]) +
      table(
        ['Reference', 'Status', 'Due', 'Total', 'Outstanding', 'Actions'],
        rows,
      ) +
      pagination(data),
  );
  if (/^\d+$/.test(params.open || '')) await openDocument(Number(params.open));
}
async function openDocument(id) {
  const endpoint = documentEndpoint() + '/' + id;
  const row = await get(endpoint);
  const docAction = (type) =>
    send(endpoint + '/action', { action: type }).then((value) => {
      if (['convert', 'duplicate'].includes(type))
        location.href = editorLink(value.id, value.kind);
      else if (type === 'archive' || type === 'restore') reload();
      else return openDocument(id);
    });
  const isInvoice = row.kind === 'Invoice';
  const financial = isInvoice && ['issued', 'sent'].includes(row.lifecycle);
  const paymentSpec = [
    ['date', 'Payment date', 'date', null, true],
    ['reference', 'Transaction reference'],
  ];
  if (can('partial'))
    paymentSpec.push(
      ['amount', 'Amount (ZAR)', 'number'],
      [
        'method',
        'Method',
        'select',
        ['EFT', 'Cash', 'Credit card', 'Debit card', 'Online payment', 'Other'],
      ],
    );
  const call = (target, values) =>
    send(target, values).then(() => openDocument(id));
  modal(
    (row.number || 'Draft') + ' · ' + row.status,
    '<p>' +
      esc(row.document.to || 'Unassigned customer') +
      ' · ' +
      cash(row.total) +
      '</p>' +
      actions(
        row.lifecycle === 'draft'
          ? href(editorLink(row.id, row.kind), 'Edit draft', 'primary')
          : trigger('Download PDF', () => pdf(endpoint + '/pdf', row.number)),
        trigger('Duplicate', () => docAction('duplicate')),
        row.kind === 'Quote' && row.lifecycle === 'issued'
          ? trigger('Convert to invoice', () => docAction('convert'))
          : '',
        row.lifecycle === 'issued'
          ? trigger('Mark sent', () => docAction('sent'))
          : '',
        row.archived
          ? trigger('Restore', () => docAction('restore'))
          : trigger('Archive', () => docAction('archive')),
        financial && row.balance
          ? trigger(can('partial') ? 'Record payment' : 'Mark fully paid', () =>
              form(
                'Record payment',
                paymentSpec,
                { date: localDay(), method: 'EFT' },
                (values) => call(endpoint + '/payment', values),
                'Manually recorded payment. Verify receipt separately.',
              ),
            )
          : '',
        financial && row.total > row.credited && can('creditNotes')
          ? trigger('Add credit note', () =>
              form(
                'Credit note',
                [
                  ['amount', 'Total adjustment (ZAR)', 'number', null, true],
                  ['vat', 'VAT within adjustment (ZAR)', 'number'],
                  ['reason', 'Reason', 'textarea', null, true],
                ],
                {},
                (values) => call(endpoint + '/credit', values),
              ),
            )
          : '',
        financial && row.balance && can('reminders')
          ? trigger('Send reminder', async () => {
              await send(path + '/reminders/' + id + '/send', {});
              message('Reminder queued.');
            })
          : '',
        ['draft', 'issued', 'sent'].includes(row.lifecycle) &&
          !row.paid &&
          !row.credited
          ? trigger('Cancel or void', () =>
              form(
                'Cancel or void document',
                [['action', 'Status', 'select', ['cancelled', 'void']]],
                { action: 'cancelled' },
                (values) => docAction(values.action),
              ),
            )
          : '',
      ) +
      (isInvoice
        ? cards([
            ['Recorded payments', cash(row.paid)],
            ['Credit notes', cash(row.credited)],
            ['Outstanding', cash(row.balance)],
            ...(row.total - row.paid - row.credited < 0
              ? [['Customer credit', cash(row.paid + row.credited - row.total)]]
              : []),
          ])
        : '') +
      (row.payments.length
        ? '<h3>Payment history</h3>' +
          table(
            ['Date', 'Amount', 'Reference', 'Status', 'Actions'],
            row.payments.map((payment) => [
              ...plain(
                dateLabel(payment.paid_on),
                cash(payment.cents),
                payment.reference,
                payment.reversed_on
                  ? 'Reversed ' + dateLabel(payment.reversed_on)
                  : payment.method,
              ),
              !payment.reversed_on && can('partial')
                ? trigger('Reverse', () =>
                    form(
                      'Reverse payment',
                      [['reason', 'Reason', 'textarea', null, true]],
                      {},
                      (values) =>
                        call(
                          endpoint + '/payment/' + payment.id + '/reverse',
                          values,
                        ),
                    ),
                  )
                : '',
            ]),
          )
        : '') +
      (row.notes.length && can('creditNotes')
        ? '<h3>Credit notes</h3>' +
          table(
            ['Number', 'Amount', 'PDF'],
            row.notes.map((note) => [
              ...plain(note.number, cash(note.cents)),
              trigger('Download', () =>
                pdf(path + '/credit-notes/' + note.id + '/pdf', note.number),
              ),
            ]),
          )
        : '') +
      (row.versions.length
        ? '<h3>Document versions</h3>' +
          table(
            ['Saved', 'Preview'],
            row.versions.map((version) => [
              esc(dateLabel(version.at)),
              trigger('View snapshot', async () => {
                const saved = await get(endpoint + '/versions/' + version.id);
                modal(
                  'Historical version',
                  renderDocument(saved.document) +
                    actions(trigger('Back to record', () => openDocument(id))),
                );
              }),
            ]),
          )
        : ''),
  );
}

async function dashboard() {
  const report = await get(path + '/analytics' + query(filterDates()));
  const months = [
    ...new Set([
      ...Object.keys(report.monthlyInvoices),
      ...Object.keys(report.monthlyPayments),
    ]),
  ].sort();
  const upper = Math.max(
    1,
    ...Object.values(report.monthlyInvoices),
    ...Object.values(report.monthlyPayments).map(Math.abs),
  );
  const monthly = months.length
    ? '<figure class="finance-chart" aria-label="Monthly invoice and payment totals"><figcaption>Monthly activity</figcaption>' +
      months
        .slice(-12)
        .map((month) => {
          const invoiced = report.monthlyInvoices[month] || 0;
          const received = report.monthlyPayments[month] || 0;
          const bar = (value, caption, style) =>
            '<div class="finance-series"><span>' +
            caption +
            '</span><span class="finance-meter" aria-hidden="true"><i class="' +
            style +
            '" style="--extent:' +
            (Math.abs(value) / upper) * 100 +
            '%"></i></span><strong>' +
            cash(value) +
            '</strong></div>';
          return (
            '<div class="finance-month"><strong>' +
            esc(month) +
            '</strong>' +
            bar(invoiced, 'Invoiced', 'invoiced') +
            bar(received, 'Payments received', 'received') +
            '</div>'
          );
        })
        .join('') +
      '</figure>'
    : '<h2>Monthly activity</h2><p>No invoices or payments in this period.</p>';
  const percent = (value) =>
    value == null
      ? '—'
      : new Intl.NumberFormat('en-ZA', {
          style: 'percent',
          maximumFractionDigits: 1,
        }).format(value);
  const groups = (heading, firstLabel, values, formatter) =>
    '<h2>' +
    esc(heading) +
    '</h2>' +
    table(
      [firstLabel, 'Value'],
      Object.entries(values).map(([key, value]) =>
        plain(key, formatter(value)),
      ),
    );
  const elite = report.advanced;
  body(
    current === 'overview' ? 'Overview' : 'Financial analytics',
    (account.failures
      ? '<p role="status">' +
        account.failures +
        ' recurring schedule(s) need attention. ' +
        href(link('recurring'), 'Review execution history') +
        '</p>'
      : '') +
      periods() +
      cards([
        [
          'Total invoiced',
          cash(report.invoiced),
          'Gross invoices issued in the selected period.',
        ],
        [
          'Payments received',
          cash(report.received),
          'Recorded payments less reversals dated in this period.',
        ],
        [
          'Outstanding value',
          cash(report.outstanding),
          report.outstandingCount + ' open invoices from this invoice period.',
        ],
        [
          'Overdue value',
          cash(report.overdueValue),
          report.overdueCount + ' past due today.',
        ],
        ['Average invoice', cash(report.average)],
        [
          'Collection rate',
          percent(report.collectionRate),
          'Payments applied to invoices in the period divided by their total net of credit notes.',
        ],
        [
          'Previous period',
          cash(report.previousTotal),
          'Equivalent preceding date range.',
        ],
      ]) +
      monthly +
      groups('Invoice status', 'Status', report.statuses, (value) => value) +
      groups('Customer revenue', 'Customer', report.customers, cash) +
      '<h2>Upcoming recurring invoices</h2>' +
      table(
        ['Schedule', 'Next generation'],
        report.recurring.map((row) => plain(row.id, dateLabel(row.next_date))),
      ) +
      '<h2>Recent customer activity</h2>' +
      table(
        ['Date', 'Action', 'Record'],
        report.recent.map((row) =>
          plain(
            dateLabel(row.at),
            row.action.replace('customers.', 'Customer '),
            row.record_id,
          ),
        ),
      ) +
      (elite
        ? groups(
            'Receivables ageing today',
            'Days overdue',
            elite.ageing,
            cash,
          ) +
          groups(
            'Customer concentration',
            'Customer',
            elite.concentration,
            percent,
          ) +
          groups(
            'Products and services sold',
            'Description',
            elite.products,
            (value) => value,
          ) +
          '<h2>Business comparison</h2>' +
          table(
            ['Business', 'Invoiced'],
            elite.businesses.map((row) => plain(row.name, cash(row.invoiced))),
          ) +
          cards([
            ['Revenue growth', percent(elite.growth)],
            [
              'Average days to payment',
              elite.paidInDays == null ? '—' : elite.paidInDays.toFixed(1),
            ],
          ]) +
          (elite.projections.length
            ? '<h2>Recurring projections</h2><p>Expected amounts for upcoming occurrences.</p>' +
              table(
                ['Next date', 'Forecast amount'],
                elite.projections.map((row) =>
                  plain(dateLabel(row.date), cash(row.total)),
                ),
              )
            : '')
        : ''),
  );
}
async function renderPayments() {
  const report = await get(path + '/payments' + query(filterDates()));
  body(
    'Payments',
    '<p>Payments and reversals entered by your team.</p>' +
      periods() +
      table(
        ['Date', 'Invoice', 'Entry', 'Amount', 'Actions'],
        report.records.map((row) => [
          ...plain(dateLabel(row.date), row.number, row.kind, cash(row.cents)),
          trigger('Open invoice', () => openDocument(row.invoice_id)),
        ]),
      ),
  );
}
const frequencies = [
  ['weekly', 'Weekly'],
  ['fortnightly', 'Every two weeks'],
  ['monthly', 'Monthly'],
  ['quarterly', 'Quarterly'],
  ['semiannual', 'Every six months'],
  ['annual', 'Annually'],
  ['custom', 'Custom days'],
];
async function renderRecurring() {
  const endpoint = path + '/recurring';
  const record = await get(endpoint + query({ page: params.p }));
  const recurringForm = async (existing) => {
    const [customers, docs] = await Promise.all([
      get(path + '/customers'),
      get(path + '/documents'),
    ]);
    const old = existing ? await get(endpoint + '/' + existing.id) : null;
    if (!customers.records.length || !docs.records.length) {
      message('Create a customer and an invoice draft first.');
      return;
    }
    const choose = ([id, name]) => [String(id), name];
    const customerChoices = customers.records.map((row) =>
      choose([row.id, row.name]),
    );
    const documentChoices = docs.records.map((row) =>
      choose([row.id, row.number || 'Draft ' + row.id]),
    );
    const spec = [
      ['customerId', 'Customer', 'select', customerChoices, true],
      ['documentId', 'Invoice template', 'select', documentChoices, true],
      ['start', 'Next generation date', 'date', null, true],
      ['end', 'End date', 'date'],
      ['frequency', 'Frequency', 'select', frequencies],
      ['intervalCount', 'Days between custom occurrences', 'number'],
      ['paymentDays', 'Payment terms in days', 'number'],
      ['autoEmail', 'Queue invoice email after issue', 'checkbox'],
    ];
    form(
      existing ? 'Edit schedule' : 'New schedule',
      spec,
      {
        customerId: String(old?.customer_id ?? ''),
        start: old?.next_date || localDay(),
        end: old?.end_date || '',
        documentId: String(old?.template_document_id ?? ''),
        frequency: old?.frequency || 'monthly',
        intervalCount: old?.interval_count || 30,
        paymentDays: old?.payment_days ?? 30,
        autoEmail: old?.auto_email,
      },
      (values) =>
        write(
          existing ? endpoint + '/' + existing.id : endpoint,
          values,
          existing ? 'PUT' : 'POST',
        ),
      'Each successfully generated invoice uses one credit. The server runs schedules while this tab is closed.',
    );
  };
  body(
    'Recurring invoices',
    '<p>Generate and issue repeat invoices on a Johannesburg calendar schedule.</p>' +
      (!record.mailConfigured
        ? '<p class="finance-small">An email provider is needed for automatic delivery.</p>'
        : '') +
      actions(trigger('New schedule', () => recurringForm())) +
      table(
        ['Schedule', 'Frequency', 'Next generation', 'Status', 'Actions'],
        record.schedules.map((row) => [
          ...plain(
            '#' + row.id,
            row.frequency,
            dateLabel(row.next_date),
            row.status,
          ),
          ['cancelled', 'completed'].includes(row.status)
            ? ''
            : actions(
                trigger('Edit', () => recurringForm(row)),
                trigger(
                  row.status === 'active' ? 'Pause' : 'Resume or retry',
                  () =>
                    write(endpoint + '/' + row.id + '/status', {
                      status: row.status === 'active' ? 'paused' : 'active',
                    }),
                ),
                trigger('Cancel schedule', () =>
                  form(
                    'Cancel schedule',
                    [['confirm', 'Confirm cancellation', 'checkbox']],
                    {},
                    (values) => {
                      if (!values.confirm)
                        throw Error('Confirm the cancellation first.');
                      return write(endpoint + '/' + row.id + '/status', {
                        status: 'cancelled',
                      });
                    },
                  ),
                ),
              ),
        ]),
      ) +
      pagination(record) +
      '<h2>Execution history</h2>' +
      table(
        ['Date', 'Schedule', 'Result', 'Details'],
        record.results.map((row) =>
          plain(
            dateLabel(row.occurrence),
            '#' + row.schedule_id,
            row.status,
            row.message,
          ),
        ),
      ),
  );
}
async function renderReminders() {
  const endpoint = path + '/reminders';
  const record = await get(endpoint);
  const edit = () =>
    form(
      'Reminder settings',
      [
        ['enabled', 'Enable automatic reminders', 'checkbox'],
        ['offsets', 'Offsets in days, separated by commas', 'text', null, true],
        ['template', 'Email text', 'textarea', null, true],
      ],
      { ...record, offsets: record.offsets.join(', ') },
      (value) =>
        write(
          endpoint,
          {
            ...value,
            offsets: value.offsets
              .split(',')
              .map((item) => item.trim())
              .filter(Boolean)
              .map(Number),
          },
          'PUT',
        ),
      'Negative offsets send before the due date. Available fields are {{customer}}, {{number}}, {{amount}}, {{balance}}, {{due}}, {{business}}, {{instructions}} and {{link}}.',
    );
  body(
    'Payment reminders',
    '<p>Schedule reminders for unpaid invoices. Provider acceptance is shown in the delivery log.</p>' +
      (!record.mailConfigured
        ? '<p>Email provider configuration is required before queued messages can be sent.</p>'
        : '') +
      actions(trigger('Edit reminder settings', edit)) +
      '<p>' +
      esc(
        record.enabled
          ? 'Enabled · ' + record.offsets.join(', ') + ' days'
          : 'Automatic reminders are disabled',
      ) +
      '</p>' +
      table(
        ['Date', 'Invoice', 'Type', 'Status', 'Actions'],
        record.log.map((row) => [
          ...plain(dateLabel(row.at), row.number, row.kind, row.status),
          row.status === 'queued'
            ? trigger('Cancel', () =>
                write(endpoint + '/' + row.id + '/cancel', {}),
              )
            : '',
        ]),
      ),
  );
}
async function renderReports() {
  const names = {
    invoices: 'Invoices',
    quotations: 'Quotations',
    customers: 'Customers',
    catalogue: 'Products and services',
    payments: 'Payment transactions',
    outstanding: 'Outstanding invoices',
    overdue: 'Overdue invoices',
    analytics: 'Financial analytics',
  };
  if (can('vat')) names.vat = 'VAT summary';
  if (can('audit')) names.audit = 'Audit history';
  const summary = can('vat')
    ? await get(path + '/vat' + query(filterDates()))
    : null;
  body(
    'Reports',
    periods() +
      table(
        ['Report', 'CSV', 'Excel'],
        Object.entries(names).map(([key, name]) => [
          esc(name),
          ...['csv', 'xlsx'].map((format) =>
            href(
              path + '/exports/' + key + query({ ...filterDates(), format }),
              format === 'csv' ? 'CSV' : 'XLSX',
            ),
          ),
        ]),
      ) +
      (summary
        ? cards([
            ['VAT on invoices', cash(summary.invoiceVat)],
            ['VAT credited', cash(summary.creditVat)],
            [
              'Net VAT',
              cash(summary.netVat),
              'Invoice-basis summary of recorded documents.',
            ],
          ])
        : ''),
  );
}
const featureNames = {
  manage: 'Saved invoices and customers',
  payments: 'Payment tracking',
  partial: 'Partial payments and reversals',
  recurring: 'Recurring invoices',
  reminders: 'Payment reminders',
  analytics: 'Financial analytics',
  statements: 'Customer statements',
  creditNotes: 'Credit notes',
  exports: 'CSV and Excel exports',
  watermarkRemoval: 'Watermark removal',
  advanced: 'Advanced receivables analytics',
  vat: 'VAT reporting',
  audit: 'Audit history',
};
const contact = '/contact/?product=invoice-studio#quotation';
const planHighlights = {
  elite:
    'Advanced analysis, VAT reports, audit history and five business profiles.',
  pro: 'Recurring invoices, payment reminders, analytics and watermark-free PDFs.',
  starter:
    'Saved invoices, customer and product records, and full-payment tracking.',
  free: 'Unlimited document editing, custom branding and a TitanByte watermark.',
};
function planFeatures(tier) {
  if (tier.key === 'free')
    return [
      'Unlimited document editing',
      'Custom document branding',
      'TitanByte watermark',
    ];
  const limits = {
    documents: 'Saved invoices',
    customers: 'Customers',
    catalogue: 'Catalogue',
    recurring: 'Recurring schedules',
    businesses: 'Business profiles',
  };
  return [
    ...Object.entries(limits)
      .filter(([key]) => tier.limits[key] !== 0)
      .map(([key, label]) => label + ': ' + (tier.limits[key] ?? 'Unlimited')),
    ...tier.features
      .filter((feature) => feature !== 'manage')
      .map((feature) => featureNames[feature]),
    ...(tier.features.includes('watermarkRemoval')
      ? []
      : ['TitanByte watermark']),
  ];
}
function renderSubscription() {
  const credit = account.credit;
  const tiles = account.plans.map((tier) => {
    const name = tierName(tier.key);
    const title =
      esc(name) +
      (tier.bestValue
        ? ' <span class="subscription-dot" aria-hidden="true">·</span> <span class="subscription-value">Best Value</span>'
        : '');
    const button =
      tier.key === plan.key
        ? '<span class="subscription-current">Current plan</span>'
        : tier.key === 'free'
          ? href('./', 'Open document editor', 'subscription-link')
          : href(contact, 'Ask about ' + name, 'subscription-link');
    return (
      '<article class="subscription-plan' +
      (tier.bestValue ? ' subscription-plan--recommended' : '') +
      '" data-bundle-tier="' +
      tier.key +
      '" data-optical-glass>' +
      '<h2>' +
      title +
      '</h2><div class="subscription-cost"><strong>' +
      (tier.monthly ? 'R' + tier.monthly + '/month' : 'R0 forever') +
      '</strong>' +
      '<p>' +
      (tier.yearly
        ? 'R' + tier.yearly + '/year billed annually'
        : 'No subscription required.') +
      '</p></div>' +
      '<p>One daily export credit' +
      (tier.credits ? ' plus ' + tier.credits + ' per month.' : '.') +
      '</p>' +
      '<p>' +
      esc(planHighlights[tier.key]) +
      '</p><p class="subscription-inclusion">Invoice Studio + Email Signature Studio · ' +
      (tier.features.includes('watermarkRemoval')
        ? 'watermark-free'
        : 'TitanByte watermark') +
      '</p><footer class="subscription-action">' +
      button +
      '</footer></article>'
    );
  });
  const tiers = account.plans.map(
    (tier) =>
      '<div><h3>' +
      esc(tierName(tier.key)) +
      '</h3><ul>' +
      planFeatures(tier)
        .map((feature) => '<li>' + esc(feature) + '</li>')
        .join('') +
      '</ul></div>',
  );
  body(
    'Subscription',
    '<p class="subscription-lead">Invoice Studio and Email Signature Studio share your plan credits. Every tier includes 30 minutes of Meet hosting per day. Expand a bundle to add more.</p>' +
      actions(
        href('/tools/email-signature-studio/', 'Open Email Signature Studio'),
      ) +
      '<div class="subscription-plans" aria-label="Invoice Studio plans">' +
      tiles.join('') +
      '</div>' +
      '<details class="subscription-details"><summary>Compare all plan features</summary><div>' +
      tiers.join('') +
      '</div></details>' +
      '<section class="subscription-usage" aria-labelledby="subscription-usage"><h2 id="subscription-usage">Your plan and credits</h2>' +
      '<p>Your current plan is ' +
      esc(tierName(plan.key)) +
      '. Paid plan activation is handled by TitanByte. ' +
      (plan.renewal
        ? 'Current access ends ' + esc(dateLabel(plan.renewal)) + '.'
        : '') +
      '</p>' +
      cards([
        [
          'Daily credits',
          credit.daily,
          'Next refresh: ' + dateLabel(credit.nextDaily) + ' at midnight SAST.',
        ],
        [
          'Shared monthly credits',
          credit.monthly,
          credit.nextMonthly
            ? 'Next allowance boundary: ' + dateLabel(credit.nextMonthly)
            : 'Available on paid plans.',
        ],
        [
          'Signature pack credits',
          account.signatureExtra,
          account.addons.signature
            ? 'Additional official signature exports.'
            : 'Signature export pack available.',
        ],
        [
          'Meet hosting today',
          Math.ceil(account.meet.remainingMs / 60000) +
            ' / ' +
            account.meet.minutes +
            ' minutes',
          'Resets at midnight SAST.',
        ],
      ]) +
      '<h2>Credit history</h2>' +
      table(
        ['Date', 'Credit used', 'Purpose'],
        account.history.map((row) =>
          plain(dateLabel(row.day), row.bucket, row.purpose),
        ),
      ) +
      '</section>',
  );
  import('/assets/bundle-options.mjs')
    .then(({ installBundleOptions }) =>
      installBundleOptions(main, account.plans, plan.key, account.addons),
    )
    .catch(() => {});
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  import('/assets/atmosphere.js')
    .then(({ setupAtmosphere }) => setupAtmosphere(motion))
    .catch(() => {});
  import('/assets/glass-optics.js')
    .then(({ setupGlass }) => setupGlass())
    .catch(() => {});
}
const historyKinds = [
  'businesses',
  'customers',
  'catalogue',
  'documents',
  'payments',
  'reversals',
  'credits',
  'recurring',
  'reminders',
  'jobs',
  'emails',
  'versions',
];
function renderSettings() {
  const historical = () =>
    form(
      'Historical data',
      [
        ['kind', 'Record category', 'select', historyKinds],
        ['page', 'Page number', 'number'],
      ],
      { kind: 'documents', page: 1 },
      async (values) => {
        const response = await request(
          '/history/' + values.kind + query({ page: values.page }),
        );
        await download(
          response,
          'titanbyte-' + values.kind + '-' + values.page + '.json',
        );
        dlg.close();
        message('Historical data file downloaded.');
      },
      'Download records owned by this account, including data retained after a downgrade.',
    );
  const privacy = () =>
    form(
      'Privacy request',
      [
        [
          'action',
          'Request',
          'select',
          [
            ['deletion', 'Deletion'],
            ['correction', 'Correction'],
          ],
        ],
        ['detail', 'Request details', 'textarea', null, true],
      ],
      {},
      async (values) => {
        const result = await send('/privacy', values);
        dlg.close();
        message('Request #' + result.id + ' recorded for review.');
      },
      'The request is recorded for review against applicable retention obligations.',
    );
  body(
    'Settings',
    actions(
      href('/account/?next=invoice', 'Edit personal details'),
      trigger('Historical data', historical),
      trigger('Request correction or deletion', privacy),
    ),
  );
}
async function start() {
  if (current === 'subscription') return renderSubscription();
  if (current === 'settings') return renderSettings();
  const feature = menu.find((row) => row[0] === current)?.[2] || 'manage';
  if (!can(feature)) {
    if (current === 'overview')
      return body(
        'Your document studio',
        '<p>Create and export invoices and quotations from the editor.</p>' +
          actions(
            href('./', 'Open document editor', 'primary'),
            href(link('customers'), 'Explore customer management'),
            href(link('subscription'), 'Compare plans'),
          ),
      );
    return upgrade(feature);
  }
  if (current === 'businesses') return renderBusinesses();
  if (!business)
    return body(
      labelFor(current),
      '<p>Create a business profile to use this workspace.</p>' +
        actions(trigger('Create business profile', () => businessForm())),
    );
  if (current === 'overview' && !can('analytics'))
    return body(
      'Invoice workspace',
      '<p>Manage invoices, quotations, customers and payments for ' +
        esc(business.name) +
        '.</p>' +
        actions(
          href(editorLink(null, 'Invoice'), 'New invoice', 'primary'),
          href(link('invoices'), 'Saved invoices'),
          href(link('analytics'), 'Explore analytics'),
        ),
    );
  const handlers = {
    overview: dashboard,
    analytics: dashboard,
    customers: renderDirectory,
    catalogue: renderDirectory,
    invoices: renderDocuments,
    quotations: renderDocuments,
    recurring: renderRecurring,
    reminders: renderReminders,
    payments: renderPayments,
    reports: renderReports,
  };
  await (handlers[current] || dashboard)();
}
try {
  await start();
  const period = main.querySelector('.finance-toolbar [name=period]');
  if (period) {
    const change = () => {
      for (const input of main.querySelectorAll(
        '.finance-toolbar input[type=date]',
      )) {
        input.closest('label').hidden = period.value !== 'custom';
        input.required = period.value === 'custom';
        input.disabled = period.value !== 'custom';
      }
    };
    period.onchange = change;
    change();
  }
} catch (error) {
  body(labelFor(current), '<p role="alert">' + esc(error.message) + '</p>');
}
