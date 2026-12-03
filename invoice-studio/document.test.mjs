import test from 'node:test';
import assert from 'node:assert/strict';
import {
  starter,
  normalize,
  totals,
  renderDocument,
  watermark,
} from './public/document.mjs';

test('VAT rounds on the subtotal and can be disabled', () => {
  const doc = normalize({
    ...starter(),
    items: [
      { quantity: 3, price: 9.99 },
      { quantity: 0.5, price: 10 },
    ],
    vat: true,
    rate: 15,
  });
  assert.deepEqual(totals(doc), {
    lines: [2997, 500],
    subtotal: 3497,
    tax: 525,
    total: 4022,
  });
  assert.equal(totals({ ...doc, vat: false }).total, 3497);
});
test('quote labels, escaped text and safe brand links', () => {
  const doc = normalize({
    ...starter(),
    type: 'Quote',
    from: '<script>',
    brandUrl: 'javascript:alert(1)',
  });
  const html = renderDocument(doc, { preview: true });
  assert.match(html, /Valid until/);
  assert.match(html, /Quote total/);
  assert.match(html, /&lt;script&gt;/);
  assert.doesNotMatch(html, /javascript:/);
  assert.match(
    watermark('/titanbyte.png'),
    /href="https:\/\/titanbyte\.co\.za\//,
  );
  assert.match(
    watermark('/titanbyte.png'),
    /Invoice designed using <img alt="TitanByte"[^>]*> invoice studio/,
  );
});
