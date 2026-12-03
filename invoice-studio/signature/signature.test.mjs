import test from 'node:test';
import assert from 'node:assert/strict';
import {
  baseCatalogue,
  editorialCatalogue,
  template,
} from './public/catalog.mjs';
import { blank, clean, layer, safeLink, assetURL } from './public/model.mjs';
import { compile } from './public/email.mjs';
import { svg } from './public/render.mjs';
test('2,400 generated documents are valid, have distinct non-colour signatures, and stay in bounds', () => {
  const ids = new Set(),
    layouts = new Set();
  for (const m of baseCatalogue) {
    const d = template(m);
    ids.add(m.id);
    layouts.add(
      JSON.stringify(
        d.objects.map((o) => [
          o.type,
          o.field,
          o.shape,
          o.mask,
          o.x,
          o.y,
          o.w,
          o.h,
          o.font,
          o.size,
          o.weight,
          o.spacing,
        ]),
      ),
    );
    for (const o of d.objects)
      assert.ok(
        o.x >= 0 && o.y >= 0 && o.x + o.w <= d.width && o.y + o.h <= d.height,
        m.id + ' ' + o.name,
      );
    assert.equal(clean(d).objects.length, d.objects.length);
    assert.match(compile(d).html, /Email signature designed using/);
    assert.match(svg(d, { edit: true }), /<svg/);
  }
  assert.equal(ids.size, 2400);
  assert.ok(
    layouts.size >= 2000,
    layouts.size + ' structurally distinct signatures',
  );
  console.log(layouts.size + ' non-colour structural signatures');
});
test('compiler escapes text and preserves independent safe actions', () => {
  const d = blank();
  d.info = {
    email: 'person@example.com',
    phone: '+27123456789',
    website: 'https://example.com',
  };
  for (const field of Object.keys(d.info))
    d.objects.push(layer('text', { field }));
  d.objects.push(
    layer('social', { text: '<script>', link: 'https://example.org/profile' }),
    layer('text', { text: 'unsafe', link: 'javascript:alert(1)' }),
  );
  const result = compile(d);
  for (const link of [
    'mailto:person@example.com',
    'tel:+27123456789',
    'https://example.com/',
    'https://example.org/profile',
    'https://titanbyte.co.za/',
  ])
    assert.ok(result.html.includes(link));
  assert.match(result.html, /&lt;script&gt;/);
  assert.doesNotMatch(result.html, /<script|javascript:/);
  assert.ok(result.warnings.some((w) => w.includes('unsafe')));
  assert.equal(safeLink('data:text/html,bad'), '');
  assert.equal(assetURL('https://192.168.0.1/a.png'), '');
  assert.equal(assetURL('https://localhost/a.png'), '');
});

test('Studio collection stays in bounds and retains editable photos, accents and sample-only fields', () => {
  assert.equal(editorialCatalogue.length, 120);
  assert.equal(new Set(editorialCatalogue.map((m) => m.id)).size, 120);
  assert.equal(new Set(editorialCatalogue.map((m) => m.direction)).size, 20);
  for (const m of editorialCatalogue) {
    const d = clean(template(m));
    for (const o of d.objects)
      assert.ok(
        o.x >= 0 && o.y >= 0 && o.x + o.w <= d.width && o.y + o.h <= d.height,
        m.id + ' ' + o.name,
      );
    if (m.image)
      assert.ok(
        d.objects.some((o) => o.type === 'image' && d.assets[o.asset]?.data),
      );
    assert.match(svg(d, { sample: true }), /hello@example.com/);
    assert.doesNotMatch(svg(d), /hello@example.com/);
    assert.doesNotMatch(compile(d).html, /hello@example.com/);
    assert.ok(d.objects.some((o) => o.type === 'shape'));
  }
});

test('Styles use distinct editable text geometry and export image-free live text', async () => {
  const { themeCatalogue, latestThemes, themeStyles } =
    await import('./public/themes.mjs');
  const signatures = new Set();
  assert.equal(themeCatalogue.length, 50);
  assert.equal(new Set(themeCatalogue.map((m) => m.id)).size, 50);
  assert.equal(latestThemes.length, 20);
  assert.equal(themeStyles.length, 44);
  for (const m of themeCatalogue) {
    const d = clean(template(m));
    assert.equal(d.theme, m.theme);
    assert.ok(
      d.objects.every((o) => o.type !== 'image'),
      m.style,
    );
    for (const o of d.objects)
      assert.ok(
        o.x >= 0 && o.y >= 0 && o.x + o.w <= d.width && o.y + o.h <= d.height,
        m.style + ' ' + o.name,
      );
    signatures.add(
      JSON.stringify(
        d.objects
          .filter((o) => o.field)
          .map((o) => [o.field, o.x, o.y, o.w, o.size, o.align]),
      ),
    );
    const artwork = svg(d, { sample: true, mark: false });
    assert.match(artwork, /Alex(?: Rivera|<\/tspan>)/);
    assert.doesNotMatch(artwork, /<image/);
    Object.assign(d.info, {
      name: 'Riley Taylor',
      role: 'Design Director',
      email: 'riley@example.com',
      phone: '+27105550140',
      website: 'example.com',
    });
    const { body } = compile(d, { branded: false });
    assert.match(body, /table-layout:fixed/);
    assert.match(body, /Riley Taylor/);
    assert.match(body, /mailto:riley@example.com/);
    assert.match(body, /tel:\+27105550140/);
    assert.doesNotMatch(body, /<(?:svg|img)\b/);
    assert.doesNotMatch(
      compile(d, { layout: 'universal' }).body,
      /table-layout:fixed/,
    );
  }
  assert.equal(signatures.size, themeCatalogue.length);
});
