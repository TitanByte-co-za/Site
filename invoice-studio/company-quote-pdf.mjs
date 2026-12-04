import { decimalStringFromMinorUnits } from '../site/assets/currency.mjs';

const esc = (value) =>
  String(value ?? '').replace(
    /[&<>"']/g,
    (char) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        char
      ],
  );
const money = (value, currency) => {
  if (value === null || value === undefined) return 'Not calculated';
  const formatted = decimalStringFromMinorUnits(value, currency);
  return `${currency ? esc(currency) + ' ' : ''}${formatted}${currency ? '' : ' (currency unset)'}`;
};
const quantity = (value) =>
  (Number(value) / 1000).toFixed(3).replace(/\.?0+$/, '');

export function renderCompanyQuoteDraftHtml(quote) {
  const rows = quote.lines
    .map((line) => {
      const extended =
        line.unit_price_cents === null
          ? null
          : (BigInt(line.quantity_milli) * BigInt(line.unit_price_cents) +
              500n) /
            1000n;
      return `<tr><td>${esc(line.description)}</td><td class="number">${quantity(line.quantity_milli)}</td><td class="number">${money(line.unit_price_cents, quote.currency)}</td><td class="number">${money(extended, quote.currency)}</td></tr>`;
    })
    .join('');
  const vat =
    quote.vat_rate_bps === null
      ? 'Not set'
      : `${(quote.vat_rate_bps / 100).toFixed(2)}% (unapproved draft value)`;
  const discount = quote.discount_cents ?? null,
    vatBase =
      quote.subtotal_cents === null || quote.subtotal_cents === undefined
        ? null
        : quote.subtotal_cents - (discount ?? 0);
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(quote.reference)} · Internal draft</title><style>
    @page{size:A4;margin:18mm 16mm 20mm}*{box-sizing:border-box}body{font:13px Arial,sans-serif;color:#20232a;line-height:1.5}header{border-bottom:3px solid #3057a4;padding-bottom:12px;margin-bottom:26px}h1{font-size:26px;margin:0}h2{font-size:16px;margin:26px 0 8px}.badge{display:inline-block;padding:5px 9px;border:2px solid #9b2323;color:#9b2323;font-weight:bold;letter-spacing:.08em}.reference{font-size:18px;margin-top:12px}table{border-collapse:collapse;width:100%;margin-top:16px}th,td{padding:8px 6px;border-bottom:1px solid #c9ccd2;text-align:left}th{background:#edf0f5}.number{text-align:right;white-space:nowrap}.totals{width:60%;margin:18px 0 0 auto}.totals td{border:0}.notice{margin-top:36px;padding:12px;border:2px solid #9b2323;color:#742020;font-weight:bold}.watermark{position:fixed;top:43%;left:5%;transform:rotate(-25deg);font-size:56px;font-weight:bold;letter-spacing:.08em;color:rgba(155,35,35,.11);white-space:nowrap;z-index:-1}.muted{color:#565b66}.footer{margin-top:36px;border-top:1px solid #bbb;padding-top:10px;font-size:11px;color:#565b66}
    </style></head><body><div class="watermark">DRAFT · NOT AN OFFER</div><header><h1>TitanByte</h1><div class="badge">INTERNAL DRAFT · NOT AN OFFER</div><div class="reference">${esc(quote.reference)}</div><p>${esc(quote.title)}</p></header><section><h2>Prepared for review</h2><p>${esc(quote.customer_name)}${quote.customer_business ? ` · ${esc(quote.customer_business)}` : ''}</p><p class="muted">Created ${esc(quote.created_at)}${quote.expires_on ? ` · Draft expiry ${esc(quote.expires_on)}` : ''}</p></section><table><thead><tr><th>Description</th><th class="number">Quantity</th><th class="number">Unit price</th><th class="number">Line amount</th></tr></thead><tbody>${rows}</tbody></table><table class="totals"><tbody><tr><td>Subtotal</td><td class="number">${money(quote.subtotal_cents, quote.currency)}</td></tr><tr><td>Draft discount</td><td class="number">${discount === null ? 'Not set' : money(discount, quote.currency)}</td></tr><tr><td>VAT calculation base</td><td class="number">${money(vatBase, quote.currency)}</td></tr><tr><td>VAT rate</td><td class="number">${vat}</td></tr><tr><td>VAT</td><td class="number">${money(quote.vat_cents, quote.currency)}</td></tr><tr><th>Total</th><th class="number">${money(quote.total_cents, quote.currency)}</th></tr></tbody></table><div class="notice">Internal working copy only. This unapproved draft is not a commercial offer, must not be sent to a customer, and contains no approved VAT, pricing or contractual terms. The manual discount and VAT calculation require review before any external use.</div><div class="footer">Generated from TitanByte's staff workspace for internal review. No terms, tax registration or supplier particulars are represented by this document.</div></body></html>`;
}
