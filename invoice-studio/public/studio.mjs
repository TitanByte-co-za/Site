import {
  starter,
  normalize,
  renderDocument,
  fonts,
  labels,
  esc,
  newId,
} from './document.mjs';
import { editorLibrary } from './editor-library.mjs';
const $ = (id) => document.getElementById(id);
const keyPrefix = 'titanbyte-draft-v2:';
let key = null;
let d = starter();
try {
  document.documentElement.dataset.theme =
    localStorage.getItem('titanbyte-theme') || 'light';
} catch {}
let tab = 'Details',
  selected = '',
  session = {},
  mode = 'login',
  busy = false,
  cached = null,
  authAction = null,
  notice;
let managed = false;
const library = editorLibrary(
  () => structuredClone(d),
  (doc, workspaceDraft) => {
    d = doc;
    managed = workspaceDraft;
    changed(true);
  },
  status,
);
managed = library.managed;
const paper = $('paper'),
  controls = $('controls');
function status(message) {
  clearTimeout(notice);
  $('status').textContent = message;
  $('status').hidden = false;
  notice = setTimeout(() => ($('status').hidden = true), 6500);
}
function preview() {
  paper.innerHTML = renderDocument(d, {
    preview: true,
    branded: session.watermark !== false,
  });
}
function changed(rebuild = false) {
  cached = null;
  try {
    if (key && !managed) localStorage.setItem(key, JSON.stringify(d));
  } catch {
    status('Draft storage is full. Export before closing this page.');
  }
  if (rebuild) editor();
  preview();
}
function input(k, label, kind = 'text', obj = d, scope = '', extra = '') {
  const attr = `data-key="${k}" data-scope="${scope}"`;
  const val = esc(obj[k]);
  return `<label>${label}${kind === 'textarea' ? `<textarea ${attr} maxlength="2000">${val}</textarea>` : `<input ${attr} type="${kind}" value="${val}" ${extra}>`}</label>`;
}
function select(k, label, values, obj = d, scope = '') {
  return `<label>${label}<select data-key="${k}" data-scope="${scope}">${values.map((x) => `<option value="${esc(x)}" ${x === obj[k] ? 'selected' : ''}>${esc(x || 'Use document font')}</option>`).join('')}</select></label>`;
}
const number = (k, l, obj = d, scope = '') =>
  input(k, l, 'number', obj, scope, 'min="0" step="0.01"');
const file = (id, label) =>
  `<label>${label}<input type="file" data-file="${id}" accept=".png,.svg,image/png,image/svg+xml"></label>`;
function editor() {
  document
    .querySelectorAll('[data-tab]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === tab));
  let panel = '';
  if (tab === 'Details')
    panel = `
    <div class="pair">${select('type', 'Document type', ['Invoice', 'Quote'])}${input('number', 'Document number')}</div>
    <div class="pair">${input('issued', 'Issue date', 'date')}${input('due', d.type === 'Quote' ? 'Valid until' : 'Due date', 'date')}</div>
    <details open><summary>From &amp; to</summary><div class="fields">${input('from', 'Your company')}${input('fromDetails', 'Contact and address', 'textarea')}${input('to', 'Client company')}${input('toDetails', 'Client contact and address', 'textarea')}${input('toVatId', 'Client VAT registration no.')}</div></details>
    <details><summary>Payment details</summary><div class="fields">${input('bank', 'Bank')}${input('holder', 'Account holder')}${input('account', 'Account number')}${input('branch', 'Branch code')}${input('swift', 'SWIFT / BIC')}${input('reference', 'Payment reference')}</div></details>
    <details><summary>Notes &amp; terms</summary>${input('notes', 'Notes shown on PDF', 'textarea')}</details>`;
  if (tab === 'Items')
    panel = `
    <div class="pair">${select('currency', 'Currency', [...new Set(['ZAR', 'USD', 'EUR', 'GBP', 'AUD', 'CAD', 'NZD', 'KES', 'NGN', 'AED', 'INR', d.currency])])}</div>
    <label class="check"><input type="checkbox" data-key="vat" ${d.vat ? 'checked' : ''}> VAT registered</label>
    ${d.vat ? `<div class="pair">${number('rate', 'VAT rate (%)')}${input('vatId', 'VAT registration no.')}</div>${select('taxMode', 'Unit prices', ['exclusive', 'inclusive'])}<p class="hint">Only enable VAT for a registered business.</p>` : ''}
    ${d.items.map((item, i) => `<div class="item"><div class="item-head"><strong>Item ${i + 1}</strong><button class="small" data-remove-item="${i}" ${d.items.length === 1 ? 'disabled' : ''}>Remove</button></div>${input('description', 'Description', 'textarea', item, 'item:' + i)}<div class="pair">${number('quantity', 'Quantity', item, 'item:' + i)}${number('price', 'Unit rate', item, 'item:' + i)}</div>${d.vat ? select('tax', 'Tax treatment', ['standard', 'zero', 'exempt'], item, 'item:' + i) : ''}</div>`).join('')}
    <button id="addItem">Add line item</button>`;
  if (tab === 'Design')
    panel = `
    <h2>Document styling</h2><div class="swatches">${Object.entries({
      'Acid lime': '#d8fa16',
      'Sky blue': '#aed6ff',
      Mint: '#a3e8cc',
      Lavender: '#d4c5ff',
      Sand: '#f3d6a2',
      Coral: '#f7b7ab',
      Slate: '#b9c4d3',
    })
      .map(
        ([name, color]) =>
          `<button data-color="${color}" style="--swatch:${color}" aria-label="${name}" title="${name}" aria-pressed="${d.accent === color}"></button>`,
      )
      .join('')}</div>
    ${input('accent', 'Custom accent', 'color')}${select('font', 'Document font', Object.keys(fonts))}
    <h2>Company branding</h2>${file('logo', 'Company logo (PNG or SVG)')}${d.logo ? '<button id="removeLogo">Remove logo</button>' : ''}
    ${input('brandUrl', 'Company website (optional)', 'url', d, '', 'placeholder="https://example.com"')}`;
  if (tab === 'Layout') {
    const b = d.blocks.find((x) => x.id === selected);
    panel = `<p class="hint">Drag blocks in the preview to reorder them. Drop a PNG or SVG onto the page to add an image.</p>
      <div class="palette">${['text', 'image', ...['parties', 'payment', 'notes'].filter((k) => !d.blocks.some((b) => b.kind === k))].map((k) => `<button draggable="true" data-add="${k}">Add ${labels[k].toLowerCase()}</button>`).join('')}</div>
      ${d.blocks.map((b, i) => `<div class="block-control"><button data-select="${i}" aria-pressed="${selected === b.id}">${labels[b.kind]}</button><button class="small" data-move="${i}:-1" aria-label="Move ${labels[b.kind]} up" ${!i ? 'disabled' : ''}>Up</button><button class="small" data-move="${i}:1" aria-label="Move ${labels[b.kind]} down" ${i === d.blocks.length - 1 ? 'disabled' : ''}>Down</button>${b.kind !== 'items' ? `<button class="small" data-remove-block="${i}" aria-label="Remove ${labels[b.kind]}">×</button>` : ''}</div>`).join('')}
      ${
        b && ['text', 'image'].includes(b.kind)
          ? `<details open><summary>Edit ${labels[b.kind].toLowerCase()}</summary><div class="fields">${
              b.kind === 'text'
                ? input('text', 'Text', 'textarea', b, 'block') +
                  select(
                    'font',
                    'Block font',
                    ['', ...Object.keys(fonts)],
                    b,
                    'block',
                  ) +
                  number('size', 'Font size', b, 'block') +
                  input('color', 'Text colour', 'color', b, 'block') +
                  `<label class="check"><input type="checkbox" data-key="bold" data-scope="block" ${b.bold ? 'checked' : ''}> Bold</label>`
                : file('block', 'Replace image') +
                  number('width', 'Width (%)', b, 'block') +
                  input('link', 'Image link (optional)', 'url', b, 'block')
            }
      ${select('align', 'Alignment', ['left', 'center', 'right'], b, 'block')}</div></details>`
          : ''
      }`;
  }
  controls.innerHTML = `<div class="fields">${panel}</div>`;
}
function openBlock(i) {
  const b = d.blocks[i];
  if (!b) return;
  selected = b.id;
  tab =
    {
      parties: 'Details',
      items: 'Items',
      payment: 'Details',
      notes: 'Details',
    }[b.kind] || 'Layout';
  editor();
  if (b.kind === 'payment' || b.kind === 'notes')
    controls.querySelectorAll('details')[b.kind === 'payment' ? 1 : 2].open =
      true;
}
function add(kind, index = d.blocks.length, src = '') {
  if (d.blocks.length >= 100)
    return status('This document has reached its layout block limit.');
  const id = newId();
  d.blocks.splice(index, 0, {
    id,
    kind,
    text: 'Your text here',
    src,
    align: 'left',
    width: 30,
    size: 16,
    color: '#171a20',
    font: '',
  });
  selected = id;
  tab = 'Layout';
  changed(true);
}
function move(from, to) {
  if (!d.blocks[from] || from === to) return;
  const [b] = d.blocks.splice(from, 1);
  d.blocks.splice(to, 0, b);
  changed(true);
}
$('tabs').addEventListener('click', (e) => {
  const b = e.target.closest('[data-tab]');
  if (b) {
    tab = b.dataset.tab;
    editor();
  }
});
controls.addEventListener('input', (e) => {
  const el = e.target,
    k = el.dataset.key;
  if (!k) return;
  const scope = el.dataset.scope || '';
  const obj =
    scope === 'block'
      ? d.blocks.find((x) => x.id === selected)
      : scope.startsWith('item:')
        ? d.items[Number(scope.split(':')[1])]
        : d;
  if (!obj) return;
  obj[k] =
    el.type === 'checkbox'
      ? el.checked
      : el.type === 'number'
        ? el.valueAsNumber || 0
        : el.value;
  if (k === 'rate') obj[k] = Math.min(100, Math.max(0, obj[k]));
  changed(k === 'type' || k === 'vat');
  if (k === 'accent')
    controls
      .querySelectorAll('[data-color]')
      .forEach((b) =>
        b.setAttribute('aria-pressed', b.dataset.color === d.accent),
      );
});
async function raster(file) {
  if (!file || !/\.(png|svg)$/i.test(file.name) || file.size > 3_000_000)
    throw Error('Choose a PNG or SVG smaller than 3 MB.');
  const blob = new Blob([file], {
    type: /\.svg$/i.test(file.name) ? 'image/svg+xml' : 'image/png',
  });
  const objectUrl = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = objectUrl;
    await img.decode();
    if (!img.naturalWidth || !img.naturalHeight)
      throw Error('The image has no visible dimensions.');
    const scale = Math.min(
      1,
      720 / Math.max(img.naturalWidth, img.naturalHeight),
    );
    const c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * scale));
    c.height = Math.max(1, Math.round(img.naturalHeight * scale));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    let src = c.toDataURL('image/png');
    if (src.length > 1_500_000) {
      const small = document.createElement('canvas');
      small.width = Math.ceil(c.width / 2);
      small.height = Math.ceil(c.height / 2);
      small.getContext('2d').drawImage(c, 0, 0, small.width, small.height);
      src = small.toDataURL('image/png');
    }
    return src;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
controls.addEventListener('change', async (e) => {
  const el = e.target;
  if (!el.dataset.file || !el.files.length) return;
  const b = d.blocks.find((x) => x.id === selected);
  try {
    const src = await raster(el.files[0]);
    if (el.dataset.file === 'logo') d.logo = src;
    else if (b) b.src = src;
    changed(true);
  } catch (error) {
    status(error.message || 'The image could not be opened.');
    el.value = '';
  }
});
controls.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const a = b.dataset;
  if (a.color) {
    d.accent = a.color;
    changed(true);
  }
  if (a.add) add(a.add);
  if (a.select !== undefined) {
    selected = d.blocks[Number(a.select)].id;
    editor();
  }
  if (a.move) {
    const [i, step] = a.move.split(':').map(Number);
    move(i, i + step);
  }
  if (a.removeBlock !== undefined) {
    d.blocks.splice(Number(a.removeBlock), 1);
    changed(true);
  }
  if (a.removeItem !== undefined && d.items.length > 1) {
    d.items.splice(Number(a.removeItem), 1);
    changed(true);
  }
  if (b.id === 'addItem') {
    if (d.items.length >= 500)
      return status('This document has reached its line item limit.');
    d.items.push({ description: '', quantity: 1, price: 0 });
    changed(true);
    controls
      .querySelectorAll('[data-key="description"]')
      .item(d.items.length - 1)
      ?.focus();
  }
  if (b.id === 'removeLogo') {
    d.logo = '';
    changed(true);
  }
});
controls.addEventListener('dragstart', (e) => {
  const b = e.target.closest('[data-add]');
  if (b) e.dataTransfer.setData('application/x-titanbyte-new', b.dataset.add);
});
paper.addEventListener('dragstart', (e) => {
  const b = e.target.closest('[data-block]');
  if (b)
    e.dataTransfer.setData('application/x-titanbyte-index', b.dataset.block);
});
paper.addEventListener('dragover', (e) => {
  e.preventDefault();
  paper.classList.add('drop');
});
paper.addEventListener('dragleave', (e) => {
  if (!paper.contains(e.relatedTarget)) paper.classList.remove('drop');
});
paper.addEventListener('drop', async (e) => {
  e.preventDefault();
  paper.classList.remove('drop');
  const target = e.target.closest('[data-block]');
  const index = target ? Number(target.dataset.block) : d.blocks.length;
  const file = e.dataTransfer.files[0];
  const kind = e.dataTransfer.getData('application/x-titanbyte-new'),
    from = e.dataTransfer.getData('application/x-titanbyte-index');
  if (file) {
    try {
      add('image', index, await raster(file));
    } catch (error) {
      status(error.message);
    }
    return;
  }
  if (
    Object.hasOwn(labels, kind) &&
    (!['parties', 'items', 'payment', 'notes'].includes(kind) ||
      !d.blocks.some((b) => b.kind === kind))
  )
    add(kind, index);
  else if (from !== '' && /^\d+$/.test(from)) move(Number(from), index);
});
paper.addEventListener('click', (e) => {
  if (e.target.closest('a')) return;
  const b = e.target.closest('[data-block]');
  if (b) openBlock(Number(b.dataset.block));
});
async function api(path, body) {
  const res = await fetch(
    path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  );
  if (!res.ok) {
    const out = await res.json().catch(() => ({}));
    throw Error(out.error || 'The request failed. Try again.');
  }
  return res;
}
function useAccount(account) {
  const draftKey = account.username ? keyPrefix + account.username : null;
  if (draftKey !== key) {
    key = draftKey;
    d = starter();
    cached = null;
    shareFile = null;
    selected = '';
    try {
      const saved = key && localStorage.getItem(key);
      if (saved) d = normalize(JSON.parse(saved));
    } catch {}
    editor();
    preview();
  }
  session = account;
  sessionUI();
  preview();
  if (account.username) void library.start();
}
function sessionUI() {
  $('credits').textContent = session.username
    ? (session.daily ?? session.remaining ?? 1) +
      ' daily · ' +
      (session.monthly ?? 0) +
      ' monthly credits'
    : '1 daily credit per account';
  $('account').textContent = session.username ? 'My profile' : 'Sign in';
  $('account').title = session.username || '';
}
function authMode(next) {
  mode = next;
  $('authTitle').textContent = $('authSubmit').textContent =
    mode === 'login' ? 'Sign in' : 'Create account';
  $('authSwitch').textContent =
    mode === 'login' ? 'Create account' : 'Back to sign in';
  $('authform').elements.password.autocomplete =
    mode === 'login' ? 'current-password' : 'new-password';
  $('authError').textContent = '';
}
function showAuth(action = null) {
  authAction = action;
  authMode('login');
  $('auth').showModal();
}
$('account').onclick = async () => {
  if (!session.username) return showAuth();
  location.href = '/account/?next=invoice';
};
$('authSwitch').onclick = () =>
  authMode(mode === 'login' ? 'register' : 'login');
$('authform').onsubmit = async (e) => {
  e.preventDefault();
  $('authSubmit').disabled = true;
  try {
    useAccount(
      await (
        await api(
          '/api/auth/' + mode,
          Object.fromEntries(new FormData(e.target)),
        )
      ).json(),
    );
    $('auth').close();
    e.target.reset();
    sessionUI();
    if (authAction) await exportPDF(authAction);
  } catch (error) {
    $('authError').textContent = error.message;
  } finally {
    $('authSubmit').disabled = false;
  }
};
document
  .querySelectorAll('[data-close]')
  .forEach((b) => (b.onclick = () => $(b.dataset.close).close()));
function download(file) {
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
let shareFile;
async function exportPDF(action) {
  if (!session.username) return showAuth(action);
  if (busy) return;
  busy = true;
  $('download').disabled = $('share').disabled = true;
  try {
    const eligibility = await (await api('/api/session')).json();
    if (!eligibility.username) return showAuth(action);
    if (eligibility.watermark !== session.watermark) {
      cached = null;
      session = eligibility;
      preview();
      sessionUI();
    }
    const doc = normalize(d),
      snapshot = JSON.stringify(doc);
    let file = cached?.snapshot === snapshot ? cached.file : null;
    if (!file) {
      status('Preparing your PDF…');
      const res = await api('/api/pdf', doc);
      const available = res.headers.get('X-Credits-Remaining');
      if (available !== null) {
        session.remaining = Number(available);
        session.daily = Number(res.headers.get('X-Daily-Credits'));
        session.monthly = Number(res.headers.get('X-Monthly-Credits'));
        sessionUI();
      }
      const filename =
        (doc.number || doc.type).replace(/[^a-zA-Z0-9._-]/g, '-').slice(0, 90) +
        '.pdf';
      file = new File([await res.blob()], filename, {
        type: 'application/pdf',
      });
      cached = { snapshot, file };
    }
    if (action === 'download') {
      download(file);
      status('PDF ready.');
    } else {
      shareFile = file;
      $('nativeShare').hidden = !navigator.canShare?.({ files: [file] });
      $('shareDialog').showModal();
      $('status').hidden = true;
    }
  } catch (error) {
    status(error.message);
  } finally {
    busy = false;
    $('download').disabled = $('share').disabled = false;
  }
}
$('download').onclick = () => exportPDF('download');
$('share').onclick = () => exportPDF('share');
$('saveShared').onclick = () => download(shareFile);
$('nativeShare').onclick = async () => {
  try {
    await navigator.share({ files: [shareFile], title: shareFile.name });
  } catch (e) {
    if (e.name !== 'AbortError')
      status(
        'File sharing is unavailable. Download the PDF to attach it manually.',
      );
  }
};
editor();
preview();
sessionUI();
api('/api/session')
  .then((r) => r.json())
  .then(useAccount)
  .catch((e) => status(e.message));

import('/assets/glass-optics.js?v=tools-preview-6')
  .then(({ setupGlass }) => setupGlass())
  .catch(() => {});
