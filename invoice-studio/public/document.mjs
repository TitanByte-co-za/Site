import { scaled, rounded, cents } from './decimal.mjs';
export const money = (cents, currency) =>
  new Intl.NumberFormat('en', {
    style: 'currency',
    currency,
    currencyDisplay: 'code',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
export const fonts = {
  'Modern sans': 'Arial, sans-serif',
  'Editorial serif': 'Georgia, serif',
  'Technical mono': 'Consolas, monospace',
};
export const sections = ['parties', 'items', 'payment', 'notes'];
export const labels = {
  parties: 'From & to',
  items: 'Line items & totals',
  payment: 'Payment details',
  notes: 'Notes & terms',
  text: 'Text block',
  image: 'Image / logo',
};
export const newId = () => globalThis.crypto.randomUUID();
export const starter = () => ({
  type: 'Invoice',
  number: 'INV-001',
  issued: new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(),
  due: '',
  from: 'Studio North',
  fromDetails: 'hello@example.com',
  to: 'Client Company',
  toDetails: '',
  currency: 'ZAR',
  vat: false,
  rate: 15,
  vatId: '',
  accent: '#d8fa16',
  font: 'Modern sans',
  brandUrl: '',
  logo: '',
  bank: '',
  holder: '',
  account: '',
  branch: '',
  swift: '',
  reference: '',
  notes: 'Thank you for your business.',
  items: [{ description: 'Design services', quantity: 1, price: 1500 }],
  blocks: sections.map((kind) => ({ id: newId(), kind })),
});
const str = (value, max = 2000) =>
  typeof value === 'string' ? value.slice(0, max) : '';
const num = (value, max) => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
};
const color = (value, fallback) =>
  /^#[\da-f]{6}$/i.test(value) ? value : fallback;
const png = (src) =>
  typeof src === 'string' &&
  src.length <= 1_500_000 &&
  /^data:image\/png;base64,[A-Za-z0-9+/]+=*$/.test(src)
    ? src
    : '';
const url = (value) => {
  try {
    const u = new URL(value);
    return ['https:', 'http:'].includes(u.protocol) ? u.href : '';
  } catch {
    return '';
  }
};
export function normalize(input) {
  const d = input && typeof input === 'object' ? input : {};
  const out = {};
  for (const k of [
    'number',
    'issued',
    'due',
    'toVatId',
    'from',
    'fromDetails',
    'to',
    'toDetails',
    'vatId',
    'bank',
    'holder',
    'account',
    'branch',
    'swift',
    'reference',
    'notes',
    'paymentInstructions',
  ])
    out[k] = str(d[k], k.endsWith('Details') || k === 'notes' ? 2000 : 160);
  return Object.assign(out, {
    type: d.type === 'Quote' ? 'Quote' : 'Invoice',
    currency: /^[A-Z]{3}$/.test(d.currency) ? d.currency : 'ZAR',
    vat: d.vat === true,
    taxMode: d.taxMode === 'inclusive' ? 'inclusive' : 'exclusive',
    rate: num(d.rate, 100),
    accent: color(d.accent, '#d8fa16'),
    font: Object.hasOwn(fonts, d.font) ? d.font : 'Modern sans',
    brandUrl: url(str(d.brandUrl)),
    logo: png(d.logo),
    items: (Array.isArray(d.items) ? d.items : []).slice(0, 500).map((i) => ({
      description: str(i?.description, 1200),
      quantity: num(i?.quantity, 100000),
      price: num(i?.price, 10000000),
      tax: ['zero', 'exempt'].includes(i?.tax) ? i.tax : 'standard',
    })),
    blocks: (Array.isArray(d.blocks) ? d.blocks : [])
      .slice(0, 100)
      .filter((b) => b && Object.hasOwn(labels, b.kind))
      .map((b) => ({
        id: str(b.id, 80),
        kind: b.kind,
        text: str(b.text),
        src: png(b.src),
        link: url(str(b.link)),
        color: color(b.color, '#171a20'),
        size: num(b.size, 48) || 16,
        width: Math.max(10, num(b.width, 100) || 25),
        align: ['left', 'center', 'right'].includes(b.align) ? b.align : 'left',
        font: Object.hasOwn(fonts, b.font) ? b.font : '',
        bold: Boolean(b.bold),
      })),
  });
}
export function totals(d) {
  const lines = d.items.map((i) =>
    Number(rounded(scaled(i.quantity, 4) * scaled(i.price, 2), 10000n)),
  );
  const sum = lines.reduce((a, b) => a + b, 0);
  const taxable = lines.reduce(
    (total, line, index) =>
      total + (['zero', 'exempt'].includes(d.items[index].tax) ? 0 : line),
    0,
  );
  const rate = scaled(d.rate, 2);
  const inclusive = d.taxMode === 'inclusive';
  const tax = d.vat
    ? Number(
        rounded(BigInt(taxable) * rate, inclusive ? 10000n + rate : 10000n),
      )
    : 0;
  return {
    lines,
    subtotal: inclusive ? sum - tax : sum,
    tax,
    total: inclusive ? sum : sum + tax,
  };
}
export const esc = (text) =>
  String(text ?? '').replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ],
  );
const link = (href, child) =>
  href
    ? `<a href="${esc(href)}" target="_blank" rel="noopener noreferrer">${child}</a>`
    : child;
export const watermark = (src) =>
  link(
    'https://titanbyte.co.za/',
    `<span style="font:10px/1.4 Arial,sans-serif;color:#35383f">Invoice designed using <img alt="TitanByte" width="90" style="vertical-align:middle;margin:0 3px" src="${esc(src)}"> invoice studio</span>`,
  );
export function renderDocument(
  input,
  {
    preview = false,
    mark = '/tools/invoice-studio/titanbyte.png',
    branded = true,
  } = {},
) {
  const d = normalize(input);
  const channels = d.accent
    .slice(1)
    .match(/../g)
    .map((hex) => parseInt(hex, 16) / 255);
  const luminance = channels
    .map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
    .reduce((sum, x, i) => sum + x * [0.2126, 0.7152, 0.0722][i], 0);
  const ink = luminance > 0.179 ? '#000' : '#fff';
  const t = totals(d);
  const cash = (n) => esc(money(n, d.currency));
  const date = (s) =>
    esc(
      /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s))
        ? new Intl.DateTimeFormat('en-ZA', {
            dateStyle: 'medium',
            timeZone: 'Africa/Johannesburg',
          }).format(new Date(s + 'T00:00:00Z'))
        : s || '—',
    );
  const bank = [
    ['Bank', d.bank],
    ['Account holder', d.holder],
    ['Account number', d.account],
    ['Branch code', d.branch],
    ['SWIFT / BIC', d.swift],
    ['Reference', d.reference || d.number],
  ].filter(([, v]) => v);
  const view = {
    parties: () =>
      `<div class="parties"><div><h3>From</h3><strong>${link(d.brandUrl, esc(d.from || 'Your company'))}</strong><p>${esc(d.fromDetails)}</p>${d.vat && d.vatId ? `<p>VAT no. ${esc(d.vatId)}</p>` : ''}</div><div><h3>Bill to</h3><strong>${esc(d.to || 'Client')}</strong><p>${esc(d.toDetails)}</p>${d.toVatId ? '<p>VAT no. ' + esc(d.toVatId) + '</p>' : ''}</div></div>`,
    items: () =>
      `<h3>Line items</h3><table><thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead><tbody>${d.items.map((i, n) => `<tr><td>${esc(i.description)}</td><td>${i.quantity}</td><td>${cash(cents(i.price))}</td><td>${cash(t.lines[n])}</td></tr>`).join('')}</tbody></table><div class="totals"><div><span>Subtotal</span><strong>${cash(t.subtotal)}</strong></div><div><span>${d.vat ? 'VAT (' + d.rate + '%' + (d.taxMode === 'inclusive' ? ', included' : '') + ')' : 'VAT not charged'}</span><strong>${cash(t.tax)}</strong></div><div class="grand"><span>${d.type === 'Quote' ? 'Quote total' : 'Total due'}</span><strong>${cash(t.total)}</strong></div></div>`,
    payment: () =>
      `<div class="payment"><h3>Payment details</h3>${bank.length ? `<dl>${bank.map(([k, v]) => `<dt>${k}</dt><dd>${esc(v)}</dd>`).join('')}</dl>${d.paymentInstructions ? '<p>' + esc(d.paymentInstructions) + '</p>' : ''}` : ''}</div>`,
    notes: () =>
      d.notes ? `<h3>Notes &amp; terms</h3><p>${esc(d.notes)}</p>` : '',
    text: (b) =>
      `<p style="text-align:${b.align};color:${b.color};font-size:${b.size}px;font-family:${fonts[b.font] || 'inherit'};font-weight:${b.bold ? 700 : 400}">${esc(b.text)}</p>`,
    image: (b) =>
      b.src
        ? `<div style="text-align:${b.align}">${link(b.link, `<img style="width:${b.width}%" alt="Supporting image" src="${b.src}">`)}</div>`
        : preview
          ? 'Drop an image or upload one in Layout.'
          : '',
  };
  return `<article class="document" style="--paper-accent:${d.accent};--paper-ink:${ink};font-family:${fonts[d.font]}"><header class="masthead"><div class="document-brand">${link(d.brandUrl, d.logo ? `<img alt="${esc(d.from || 'Company logo')}" src="${d.logo}">` : esc(d.from || 'Your company'))}<span>${esc(d.number)}</span></div><h2>${d.type}</h2><div class="dates"><span>Issued <b>${date(d.issued)}</b></span><span>${d.type === 'Quote' ? 'Valid until' : 'Due'} <b>${date(d.due)}</b></span><span>${esc(d.currency)}</span></div></header><div class="paper-body">${d.blocks.map((b, i) => `<section class="document-block block-${b.kind}" ${preview ? `data-block="${i}" draggable="true" title="Drag to reorder or click to edit"` : ''}>${view[b.kind](b)}</section>`).join('')}</div>${preview && branded ? `<footer class="paper-footer">${watermark(mark)}</footer>` : ''}</article>`;
}
