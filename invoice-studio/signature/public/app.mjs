import {
  blank,
  clean,
  fields,
  fonts,
  social,
  uid,
  layer,
  esc,
  clamp,
  textOf,
  linkOf,
  assetURL,
} from './model.mjs';
import {
  catalogue,
  editorialCatalogue,
  studioCatalogue,
  families,
  structures,
  template,
} from './catalog.mjs';
import {
  themeCatalogue,
  themeGroups,
  themeStyles,
  latestThemes,
} from './themes.mjs';
import { svg } from './render.mjs';
import { compile } from './email.mjs';
import { saveFile, raster, zip } from './download.mjs';
import { markHeight } from './branding.mjs';
let account = null;
const branded = () => account?.branded !== false;
const $ = (id) => document.getElementById(id);
const store = {
  read(k, f) {
    try {
      return JSON.parse(localStorage.getItem('tb-signature-' + k)) ?? f;
    } catch {
      return f;
    }
  },
  write(k, v) {
    localStorage.setItem('tb-signature-' + k, JSON.stringify(v));
  },
};
const art = $('artboard'),
  stage = $('stage'),
  lib = $('library-content'),
  right = $('inspector-content'),
  dialog = $('dialog');
const presets = {
  Compact: '400,120',
  Minimal: '500,150',
  Professional: '600,180',
  Standard: '600,220',
  Editorial: '650,250',
  'Wide banner': '700,200',
  Extended: '750,300',
};
const fresh = () =>
  template(editorialCatalogue[1], { ...blank(), title: 'New signature' });
let d;
try {
  d = clean(store.read('draft', fresh()));
} catch {
  d = fresh();
}
let selected = new Set(),
  before = [],
  after = [],
  snapshot = JSON.stringify(d),
  clip = [],
  scale = 1,
  drag = null,
  space = false,
  showGrid = false,
  uploadTarget = '',
  toastTimer,
  saveTimer;
let collection = 'editorial',
  galleryPage = 0,
  galleryGroup = '',
  style = '';
let libTab = 'Templates',
  panel = 'Properties',
  page = 0,
  q = '',
  family = '',
  layout = '',
  kind = '',
  onlyFaves = false;
let faves = new Set(store.read('favourites', [])),
  recent = store.read('recent', []),
  onlyRecent = false;
function toast(t) {
  clearTimeout(toastTimer);
  $('toast').textContent = t;
  $('toast').hidden = false;
  toastTimer = setTimeout(() => ($('toast').hidden = true), 5200);
}
function autosave() {
  clearTimeout(saveTimer);
  $('saved').textContent = 'Saving…';
  saveTimer = setTimeout(() => {
    try {
      store.write('draft', d);
      $('saved').textContent = 'Saved on this device';
    } catch {
      $('saved').textContent = 'Storage full';
      toast('Download an editable project to keep these changes.');
    }
  }, 270);
}
function commit({ all = true } = {}) {
  const next = JSON.stringify(d);
  if (next !== snapshot) {
    before.push(snapshot);
    if (before.length > 24) before.shift();
    after = [];
    snapshot = next;
    autosave();
  }
  if (all) render();
  else draw();
  toolbar();
}
function undo(redo = false) {
  const source = redo ? after : before,
    target = redo ? before : after;
  if (!source.length) return;
  target.push(snapshot);
  snapshot = source.pop();
  d = JSON.parse(snapshot);
  selected.clear();
  autosave();
  render();
}
function toolbar() {
  if (document.activeElement !== $('title')) $('title').value = d.title;
  $('undo').disabled = !before.length;
  $('redo').disabled = !after.length;
  $('dimensions').textContent = d.width + ' × ' + d.height + ' px';
}
const object = () => d.objects.find((o) => selected.has(o.id));
const selection = () => d.objects.filter((o) => selected.has(o.id));
const select = (id, extend = false) => {
  const o = d.objects.find((o) => o.id === id);
  if (!o) return;
  const keys = o.group
    ? d.objects.filter((x) => x.group === o.group).map((x) => x.id)
    : [id];
  if (!extend) selected.clear();
  if (extend && keys.every((k) => selected.has(k)))
    keys.forEach((k) => selected.delete(k));
  else keys.forEach((k) => selected.add(k));
};
const draw = () => {
  const available = Math.max(100, stage.clientWidth - 40);
  scale =
    $('zoom').value === 'fit'
      ? Math.min(1.35, available / d.width)
      : Number($('zoom').value);
  art.style.width = d.width * scale + 'px';
  art.style.height = (d.height + (branded() ? markHeight : 0)) * scale + 'px';
  art.innerHTML = svg(d, {
    mark: branded(),
    edit: true,
    selection: selected,
    zoom: scale,
  });
  $('selection-label').textContent = selected.size
    ? selected.size + ' selected'
    : '';
};
const opt = (list, value) =>
  list
    .map((x) => {
      const [v, l] = Array.isArray(x) ? x : [x, x];
      return `<option value="${esc(v)}" ${String(v) === String(value) ? 'selected' : ''}>${esc(l)}</option>`;
    })
    .join('');
const input = (k, label, value, type = 'text', attrs = '') =>
  `<label>${esc(label)}<input data-prop="${k}" type="${type}" value="${esc(value)}" ${attrs}></label>`;
const num = (k, label, value, min = -1600, max = 1600, step = 1) =>
  input(k, label, value, 'number', `min="${min}" max="${max}" step="${step}"`);
const drop = (k, label, list, value) =>
  `<label>${esc(label)}<select data-prop="${k}">${opt(list, value)}</select></label>`;
const check = (k, label, v) =>
  `<label class="check"><input type="checkbox" data-prop="${k}" ${v ? 'checked' : ''}> ${esc(label)}</label>`;
const button = (action, label) =>
  `<button data-action="${action}">${label}</button>`;
const artPreview = (m, doc = template(m), prefix = m.id) =>
  svg(doc, { sample: true, mark: false, links: false, prefix });
const labelFor = (m) => m.title || m.family;
const matchesTemplate = (m) =>
  (!q ||
    [
      m.id,
      m.title,
      m.family,
      m.layout,
      m.variation,
      m.group,
      m.style,
      m.style === 'Psychedelic' ? 'Osychedelic' : '',
      m.style === 'Mid-century Modern' ? 'Mid centaury' : '',
    ]
      .join(' ')
      .toLowerCase()
      .includes(q)) &&
  (!style || m.style === style) &&
  (!family || m.family === family) &&
  (!layout || m.layout === layout) &&
  (!kind ||
    (kind === 'dark'
      ? m.dark
      : kind === 'light'
        ? !m.dark
        : kind === 'image'
          ? m.image
          : !m.image)) &&
  (!onlyFaves || faves.has(m.id)) &&
  (!onlyRecent || recent.includes(m.id));

function showGallery() {
  const source =
    galleryGroup === 'latest'
      ? latestThemes
      : galleryGroup === 'studio'
        ? editorialCatalogue
        : galleryGroup
          ? themeCatalogue.filter((m) => m.group === galleryGroup)
          : studioCatalogue;
  const size = 12,
    total = Math.ceil(source.length / size);
  const filters = [
    ['', 'All designs'],
    ['latest', 'New styles'],
    ...themeGroups.map((g) => [g, g]),
    ['studio', 'Studio originals'],
  ];
  dialog.classList.add('collection-dialog');
  modal(
    'Signature template gallery',
    `<div class="gallery-intro"><p>Choose a style, then edit the name, role, and contact details on the canvas.</p><span>${source.length} designs</span></div>
 <div class="row gallery-filters" aria-label="Template style groups">${filters.map(([value, label]) => `<button data-gallery-group="${esc(value)}" aria-pressed="${galleryGroup === value}">${esc(label)}</button>`).join('')}</div>
 <div class="gallery-grid">${source
   .slice(galleryPage * size, (galleryPage + 1) * size)
   .map(
     (m) => `<article class="gallery-card">
  <div class="gallery-art" aria-hidden="true">${artPreview(m, template(m), 'gallery-' + m.id)}</div>
  <div class="gallery-caption"><div><strong>${esc(m.title)}</strong><small>${esc(m.style || m.variation)} · ${esc(m.group || m.family)}</small></div><button data-use="${m.id}" aria-label="Use ${esc(m.title)} in ${esc(m.variation)}">Use template</button></div>
 </article>`,
   )
   .join(
     '',
   )}</div><div class="row gallery-pages"><button data-gallery="-1" ${galleryPage === 0 ? 'disabled' : ''}>Previous</button><span>Page ${galleryPage + 1} of ${total}</span><button data-gallery="1" ${galleryPage + 1 === total ? 'disabled' : ''}>Next</button></div>`,
  );
}

function renderLibrary() {
  document
    .querySelectorAll('[data-tab]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.tab === libTab));
  if (libTab === 'Templates') {
    const list = (
      onlyFaves || onlyRecent || collection === 'all'
        ? catalogue
        : studioCatalogue
    ).filter(matchesTemplate);
    page = Math.max(0, Math.min(page, Math.ceil(list.length / 8) - 1));
    const query = lib.querySelector('#search');
    const focus =
      query === document.activeElement ? query?.selectionStart : null;
    lib.innerHTML = `<div class="fields"><button id="open-gallery" class="primary">Browse template gallery</button><label>Collection<select id="collection">${opt(
      [
        ['editorial', 'Studio collection'],
        ['all', 'All templates'],
      ],
      collection,
    )}</select></label><label>Search templates<input id="search" type="search" value="${esc(q)}" placeholder="Try Glassmorphism or Swiss"></label>
   <label>Design style<select id="style">${opt([['', 'All styles'], ...themeStyles], style)}</select></label>
   <div class="pair"><label>Family<select id="family">${opt([['', 'All'], ...families], family)}</select></label><label>Layout<select id="layout">${opt([['', 'All'], ...structures], layout)}</select></label></div>
   <label>Appearance<select id="kind">${opt(
     [
       ['', 'All'],
       ['dark', 'Dark'],
       ['light', 'Light'],
       ['image', 'Image frame'],
       ['text', 'Text-led'],
     ],
     kind,
   )}</select></label>
   <div class="row"><button id="favourites" aria-pressed="${onlyFaves}">Favourites</button><button id="recent" aria-pressed="${onlyRecent}">Recent</button><button id="blank">Blank canvas</button></div>
   <small>${list.length.toLocaleString()} designs · page ${page + 1} of ${Math.max(1, Math.ceil(list.length / 8))}</small>
   <div class="list">${list
     .slice(page * 8, page * 8 + 8)
     .map(
       (m) =>
         `<div class="tpl-card"><button class="tpl" data-template="${m.id}"><span class="thumb">${artPreview(m)}</span><span class="tpl-label"><strong>${esc(labelFor(m))}</strong><small>${esc(m.style || (m.editorial ? m.variation : m.layout))} · ${esc(m.group || (m.editorial ? m.family : m.variation))}</small></span></button><button class="fav" aria-label="${faves.has(m.id) ? 'Unfavourite' : 'Favourite'} ${m.id}" data-fav="${m.id}">${faves.has(m.id) ? '★' : '☆'}</button></div>`,
     )
     .join('')}</div>
   <div class="row"><button id="previous" ${page === 0 ? 'disabled' : ''}>Previous</button><button id="next" ${(page + 1) * 8 >= list.length ? 'disabled' : ''}>Next</button></div></div>`;
    lib.querySelectorAll('.thumb [tabindex]').forEach((n) => {
      n.removeAttribute('tabindex');
      n.removeAttribute('role');
    });
    lib
      .querySelectorAll('.thumb svg')
      .forEach((n) => n.setAttribute('aria-hidden', 'true'));
    if (focus !== null) {
      $('search').focus();
      $('search').setSelectionRange(focus, focus);
    }
  } else if (libTab === 'Elements') {
    lib.innerHTML = `<div class="fields"><h2>Add to canvas</h2><div class="row"><button data-add="text">Text</button><button data-add="image">Image frame</button><button data-upload="new">Upload image</button></div><h3>Shapes &amp; graphics</h3><div class="row">${['rectangle', 'ellipse', 'triangle', 'diamond', 'line', 'star', 'arrow', 'grid', 'dots'].map((k) => `<button draggable="true" data-add="${k}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}</div><h3>Social &amp; contact</h3><label>Platform<select id="platform">${opt(social)}</select></label><button id="addSocial">Add social link</button><label>Identity field<select id="addField">${opt(Object.entries(fields))}</select></label><button id="insertField">Insert field</button><h3>Saved images</h3>${
      Object.keys(d.assets).length
        ? Object.entries(d.assets)
            .map(
              ([id, a]) => `<button data-asset="${id}">${esc(a.name)}</button>`,
            )
            .join('')
        : '<p class="muted">Uploaded images appear here.</p>'
    }</div>`;
  } else {
    lib.innerHTML = `<div class="fields"><h2>Global identity</h2><p class="muted">Templates use these details. Edit a layer directly to override its value.</p><div class="row"><button id="saveBrand">Save brand kit</button><button id="applyBrand">Apply saved kit</button></div>${Object.entries(
      fields,
    )
      .map(
        ([k, l]) =>
          `<label>${esc(l)}<input data-info="${k}" maxlength="600" value="${esc(d.info[k])}" placeholder="${esc(l)}"></label><label class="check"><input type="checkbox" data-hidden="${k}" ${d.hidden.includes(k) ? 'checked' : ''}> Hide this field</label>`,
      )
      .join('')}</div>`;
  }
}
function gradientUI(g) {
  return `<details ${g ? 'open' : ''}><summary>Gradient</summary><div class="fields">${
    g
      ? drop('gtype', 'Type', ['linear', 'radial'], g.type) +
        (g.type === 'linear'
          ? num('gangle', 'Angle', g.angle, -360, 360)
          : `<div class="pair">${num('gx', 'Origin X %', g.x, 0, 100)}${num('gy', 'Origin Y %', g.y, 0, 100)}</div>`) +
        g.stops
          .map(
            (s, i) =>
              `<div class="pair">${input('gc' + i, 'Stop ' + (i + 1), s.color, 'color')}${num('ga' + i, 'Position %', s.at, 0, 100)}${num('go' + i, 'Opacity', s.opacity, 0, 1, 0.05)}${g.stops.length > 2 ? button('removeStop:' + i, 'Remove stop') : ''}</div>`,
          )
          .join('') +
        `<div class="row">${button('addStop', 'Add stop')}${button('reverseGradient', 'Reverse')}${button('gradient', 'Clear')}</div>`
      : button('gradient', 'Add gradient')
  }</div></details>`;
}
function renderInspector() {
  document
    .querySelectorAll('[data-panel]')
    .forEach((b) => b.setAttribute('aria-pressed', b.dataset.panel === panel));
  const o = object();
  if (panel === 'Layers') {
    right.innerHTML = `<div class="fields"><h2>Layers</h2><p class="muted">Top layers appear in front. Drag rows to reorder.</p>${
      [...d.objects]
        .reverse()
        .map(
          (l, i) =>
            `<div class="layer" draggable="true" data-layer-row="${l.id}"><button data-pick="${l.id}" aria-pressed="${selected.has(l.id)}">${esc(l.name)}</button><button data-vis="${l.id}" aria-label="${l.visible ? 'Hide' : 'Show'} ${esc(l.name)}">${l.visible ? 'Hide' : 'Show'}</button><button data-lock="${l.id}" aria-label="${l.locked ? 'Unlock' : 'Lock'} ${esc(l.name)}">${l.locked ? 'Unlock' : 'Lock'}</button></div>`,
        )
        .join('') ||
      '<p class="muted">Add elements from the library to start.</p>'
    }${o ? `<div class="row">${button('front', 'To front')}${button('back', 'To back')}${button('group', 'Group')}${button('ungroup', 'Ungroup')}${button('duplicate', 'Duplicate')}${button('delete', 'Delete')}</div>` : ''}</div>`;
    return;
  }
  if (panel === 'Links') {
    right.innerHTML = `<div class="fields"><h2>Hyperlinks</h2><p class="muted">HTTPS, mailto and tel links survive email export.</p>${
      d.objects
        .filter((l) => l.link || linkOf(d, l) || l.type === 'social')
        .map(
          (l) =>
            `<label>${esc(l.name)} <small>${linkOf(d, l) ? 'Valid URL' : 'Enter a valid URL'}</small><input data-link-id="${l.id}" value="${esc(l.link || linkOf(d, l))}" placeholder="https://example.com"></label>`,
        )
        .join('') ||
      '<p>Select a layer and add its hyperlink in Properties.</p>'
    }</div>`;
    return;
  }
  if (!o) {
    right.innerHTML = `<div class="fields"><h2>Canvas settings</h2><label>Preset<select id="preset">${opt([['', 'Custom'], ...Object.entries(presets).map(([n, v]) => [v, n])], d.width + ',' + d.height)}</select></label><div class="pair">${num('width', 'Width (px)', d.width, 250, 1600)}${num('height', 'Height (px)', d.height, 80, 850)}</div>${input('bg', 'Background', d.bg, 'color')}${check('transparent', 'Transparent background', d.transparent)}${gradientUI(d.gradient)}<p class="muted">Select an object to edit its properties.</p></div>`;
    return;
  }
  if (selected.size > 1) {
    right.innerHTML = `<div class="fields"><h2>${selected.size} layers selected</h2><div class="row">${button('group', 'Group')}${button('ungroup', 'Ungroup')}${button('duplicate', 'Duplicate')}${button('delete', 'Delete')}</div><h3>Align selection</h3><div class="row">${['Left', 'Centre', 'Right', 'Top', 'Middle', 'Bottom', 'Distribute X', 'Distribute Y'].map((a) => button('align:' + a, a)).join('')}</div></div>`;
    return;
  }
  const type = o.type === 'text' || o.type === 'social';
  const hosted = o.type === 'image' ? d.assets[o.asset]?.url || '' : '';
  right.innerHTML = `<div class="fields"><h2>${type ? 'Text' : o.type === 'image' ? 'Image' : 'Shape'} properties</h2>${o.locked ? '<p class="muted">Layer is locked for canvas movement.</p>' : ''}${input('name', 'Layer name', o.name)}<div class="pair">${num('x', 'X', o.x)}${num('y', 'Y', o.y)}${num('w', 'Width', o.w, 4)}${num('h', 'Height', o.h, 4, 850)}${num('rotation', 'Rotation', o.rotation, -360, 360)}${num('opacity', 'Opacity', o.opacity, 0, 1, 0.05)}</div>
 ${type ? `<details open><summary>Typography</summary><div class="fields"><label>Text override<textarea data-prop="text" placeholder="${esc(textOf(d, o))}">${esc(o.text)}</textarea></label>${drop('font', 'Typeface', fonts, o.font)}<div class="pair">${num('size', 'Size', o.size, 6, 120)}${drop('weight', 'Weight', [400, 500, 600, 700, 800, 900], o.weight)}${num('spacing', 'Letter spacing', o.spacing, -4, 20, 0.1)}${num('lineHeight', 'Line height', o.lineHeight, 0.7, 3, 0.1)}</div>${drop('align', 'Text alignment', ['left', 'center', 'right'], o.align)}<div class="row">${check('italic', 'Italic', o.italic)}${check('underline', 'Underline', o.underline)}${check('strike', 'Strike', o.strike)}${check('fitText', 'Fit on one line', o.fitText)}</div></div></details>` : ''}
 ${o.type === 'image' ? `<details open><summary>Image &amp; crop</summary><div class="fields"><button data-upload="${o.id}">${o.asset ? 'Replace image' : 'Upload image'}</button>${drop('mask', 'Frame', ['rectangle', 'rounded', 'circle', 'arch', 'hexagon', 'diamond'], o.mask)}${drop('fit', 'Fit', ['cover', 'contain', 'stretch'], o.fit)}<div class="pair">${num('cropZoom', 'Crop zoom', o.cropZoom, 1, 4, 0.1)}${num('cropX', 'Crop X %', o.cropX, 0, 100)}${num('cropY', 'Crop Y %', o.cropY, 0, 100)}${num('blur', 'Blur', o.blur, 0, 15, 0.5)}${num('brightness', 'Brightness %', o.brightness, 0, 200)}${num('contrast', 'Contrast %', o.contrast, 0, 200)}${num('saturate', 'Saturation %', o.saturate, 0, 200)}${num('grayscale', 'Grayscale %', o.grayscale, 0, 100)}${num('sepia', 'Sepia %', o.sepia, 0, 100)}</div>${check('flip', 'Flip horizontally', o.flip)}${input('alt', 'Alternative text', o.alt)}${input('hosted', 'Public HTTPS image URL', hosted, 'url')}</div></details>` : ''}
 <div class="pair">${input('fill', 'Fill', o.fill, 'color')}${num('shadow', 'Shadow', o.shadow, 0, 25)}</div>${!type ? `<div class="pair">${input('stroke', 'Border', o.stroke, 'color')}${num('strokeWidth', 'Border width', o.strokeWidth, 0, 24)}${num('radius', 'Corner radius', o.radius, 0, 400)}</div>` : ''}
 ${o.type === 'image' ? '' : gradientUI(o.gradient)}
 ${input('link', 'Hyperlink', o.link || '', 'text', 'placeholder="https://…"')}
 <div class="row">${button('forward', 'Forward')}${button('backward', 'Backward')}${button('duplicate', 'Duplicate')}<button class="danger" data-action="delete">Remove</button></div></div>`;
}
function render() {
  toolbar();
  draw();
  renderInspector();
}
function append(o) {
  if (d.objects.length >= 150) {
    toast('This project has reached 150 layers.');
    return;
  }
  d.objects.push(o);
  selected = new Set([o.id]);
  panel = 'Properties';
  commit();
}
function applyTemplate(m) {
  d = template(m, d);
  selected.clear();
  recent = [m.id, ...recent.filter((x) => x !== m.id)].slice(0, 20);
  try {
    store.write('recent', recent);
  } catch {}
  dialog.close();
  commit();
  renderLibrary();
}
function modal(title, body) {
  dialog.innerHTML = `<div class="dialog-head"><h2>${esc(title)}</h2><button data-close aria-label="Close">Close</button></div>${body}`;
  if (!dialog.open) dialog.showModal();
}
function add(kind, pos = {}) {
  if (kind === 'text')
    append(
      layer('text', {
        text: 'Edit this text',
        fill: '#172133',
        w: 210,
        ...pos,
      }),
    );
  else if (kind === 'image')
    append(
      layer('image', {
        name: 'Upload your photo',
        alt: 'Profile photo',
        w: 115,
        h: 105,
        fill: '#e7edf8',
        mask: 'rounded',
        ...pos,
      }),
    );
  else
    append(
      layer('shape', {
        name: kind[0].toUpperCase() + kind.slice(1),
        shape: kind,
        w: 100,
        h: kind === 'line' ? 12 : 66,
        ...pos,
      }),
    );
}
function editText(o) {
  if (o.locked || art.querySelector('.inline-edit')) return;
  const area = document.createElement('textarea');
  area.className = 'inline-edit';
  area.setAttribute('aria-label', 'Edit text on canvas');
  area.value = textOf(d, o);
  Object.assign(area.style, {
    left: o.x * scale + 'px',
    top: o.y * scale + 'px',
    width: o.w * scale + 'px',
    height: Math.max(30, o.h * scale) + 'px',
    fontSize: o.size * scale + 'px',
    fontFamily: o.font,
    transform: 'rotate(' + o.rotation + 'deg)',
  });
  art.append(area);
  area.focus();
  area.select();
  let cancelled = false;
  area.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      cancelled = true;
      area.blur();
    } else if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      area.blur();
    }
  });
  area.addEventListener(
    'blur',
    () => {
      if (!cancelled) o.text = area.value.slice(0, 1600);
      area.remove();
      commit();
    },
    { once: true },
  );
}
function chooseUpload(id) {
  uploadTarget = id;
  $('upload').click();
}
async function upload(file, id) {
  if (
    !file ||
    file.size > 10_000_000 ||
    ![
      'image/png',
      'image/jpeg',
      'image/webp',
      'image/gif',
      'image/svg+xml',
    ].includes(file.type)
  )
    throw Error('Choose a PNG, JPEG, WebP, GIF or SVG under 10 MB.');
  const url = URL.createObjectURL(file),
    img = new Image();
  try {
    img.src = url;
    await img.decode();
    if (
      !img.naturalWidth ||
      !img.naturalHeight ||
      img.naturalWidth * img.naturalHeight > 40_000_000
    )
      throw Error('The image dimensions are unsupported.');
    const c = document.createElement('canvas'),
      ratio = Math.min(1, 850 / Math.max(img.naturalWidth, img.naturalHeight));
    c.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    c.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    const data = c.toDataURL('image/webp', 0.9);
    if (Object.keys(d.assets).length >= 40)
      throw Error('The project can hold up to 40 images.');
    const target = d.objects.find((o) => o.id === id),
      key = uid();
    d.assets[key] = { data, url: '', name: target?.name || file.name };
    if (target) {
      target.asset = key;
      commit();
    } else
      append(
        layer('image', {
          name: file.name,
          asset: key,
          w: 140,
          h: Math.max(30, Math.min(150, (140 * c.height) / c.width)),
          alt: file.name,
        }),
      );
    renderLibrary();
  } finally {
    URL.revokeObjectURL(url);
  }
}
function reorder(ids, where) {
  if (where === 'front' || where === 'back') {
    const active = d.objects.filter((o) => ids.has(o.id) && !o.locked),
      other = d.objects.filter((o) => !active.includes(o));
    d.objects =
      where === 'front' ? [...other, ...active] : [...active, ...other];
  } else if (where === 'forward') {
    for (let i = d.objects.length - 2; i >= 0; i--)
      if (
        ids.has(d.objects[i].id) &&
        !d.objects[i].locked &&
        !ids.has(d.objects[i + 1].id)
      )
        [d.objects[i], d.objects[i + 1]] = [d.objects[i + 1], d.objects[i]];
  } else {
    for (let i = 1; i < d.objects.length; i++)
      if (
        ids.has(d.objects[i].id) &&
        !d.objects[i].locked &&
        !ids.has(d.objects[i - 1].id)
      )
        [d.objects[i], d.objects[i - 1]] = [d.objects[i - 1], d.objects[i]];
  }
}
function paste(input) {
  const room = 150 - d.objects.length;
  if (room <= 0) return;
  const ids = new Map();
  const objects = input.slice(0, room).map((l) => {
    if (l.group && !ids.has(l.group)) ids.set(l.group, uid());
    return {
      ...structuredClone(l),
      id: uid(),
      group: ids.get(l.group) || '',
      locked: false,
      x: l.x + 12,
      y: l.y + 12,
    };
  });
  d.objects.push(...objects);
  selected = new Set(objects.map((l) => l.id));
  commit();
}
function action(name) {
  const [key, arg] = name.split(':'),
    o = object(),
    active = selection().filter((x) => !x.locked);
  if (key === 'delete') {
    d.objects = d.objects.filter((x) => x.locked || !selected.has(x.id));
    selected.clear();
  }
  if (key === 'duplicate') {
    paste(selection());
    return;
  }
  if (['front', 'back', 'forward', 'backward'].includes(key))
    reorder(selected, key);
  if (key === 'group' && active.length > 1) {
    const group = uid();
    active.forEach((l) => (l.group = group));
  }
  if (key === 'ungroup') active.forEach((l) => (l.group = ''));
  if (key === 'align' && active.length > 1) {
    const left = Math.min(...active.map((o) => o.x)),
      right = Math.max(...active.map((o) => o.x + o.w)),
      top = Math.min(...active.map((o) => o.y)),
      bottom = Math.max(...active.map((o) => o.y + o.h));
    if (arg.startsWith('Distribute')) {
      const axis = arg.endsWith('X') ? 'x' : 'y',
        size = axis === 'x' ? 'w' : 'h',
        first = axis === 'x' ? left : top,
        last = axis === 'x' ? right : bottom;
      const sorted = active.sort((a, b) => a[axis] - b[axis]);
      const gap =
        (last - first - sorted.reduce((n, o) => n + o[size], 0)) /
        (sorted.length - 1);
      let pos = first;
      for (const l of sorted) {
        l[axis] = pos;
        pos += l[size] + gap;
      }
    } else
      for (const l of active) {
        if (arg === 'Left') l.x = left;
        if (arg === 'Centre') l.x = (left + right - l.w) / 2;
        if (arg === 'Right') l.x = right - l.w;
        if (arg === 'Top') l.y = top;
        if (arg === 'Middle') l.y = (top + bottom - l.h) / 2;
        if (arg === 'Bottom') l.y = bottom - l.h;
      }
  }
  const obj = o || d;
  if (key === 'gradient')
    obj.gradient = obj.gradient
      ? null
      : {
          type: 'linear',
          angle: 90,
          x: 50,
          y: 50,
          stops: [
            { at: 0, color: obj.fill || obj.bg, opacity: 1 },
            { at: 100, color: '#164dff', opacity: 1 },
          ],
        };
  if (key === 'addStop' && obj.gradient?.stops.length < 8)
    obj.gradient.stops.push({ at: 50, color: '#a4acb9', opacity: 1 });
  if (key === 'removeStop' && obj.gradient?.stops.length > 2)
    obj.gradient.stops.splice(Number(arg), 1);
  if (key === 'reverseGradient' && obj.gradient)
    obj.gradient.stops.reverse().forEach((s) => (s.at = 100 - s.at));
  commit();
}
function updateProperty(e) {
  const el = e.target,
    k = el.dataset.prop;
  if (!k) return;
  const o = object(),
    target = o || d,
    g = target.gradient;
  const value =
    el.type === 'checkbox'
      ? el.checked
      : el.type === 'number' || k === 'weight'
        ? clamp(Number(el.value), +(el.min || -1e6), +(el.max || 1e6))
        : el.value;
  if (k === 'hosted') {
    const url = assetURL(el.value);
    if (el.value && !url) {
      toast('Use a public HTTPS image URL.');
      return;
    }
    if (!o.asset && url) {
      o.asset = uid();
      d.assets[o.asset] = { data: '', url, name: o.name };
    } else if (d.assets[o.asset]) d.assets[o.asset].url = url;
  } else if (/^g[aco]\d$/.test(k) && g) {
    const prop = { a: 'at', c: 'color', o: 'opacity' }[k[1]];
    g.stops[+k[2]][prop] = value;
  } else if (['gtype', 'gangle', 'gx', 'gy'].includes(k) && g)
    g[{ gtype: 'type', gangle: 'angle', gx: 'x', gy: 'y' }[k]] = value;
  else
    target[k] =
      typeof value === 'string'
        ? value.slice(0, k === 'text' ? 1600 : 1500)
        : value;
  commit({ all: k === 'gtype' });
}
right.addEventListener('change', (e) => {
  if (e.target.id === 'preset' && e.target.value) {
    [d.width, d.height] = e.target.value.split(',').map(Number);
    commit();
    return;
  }
  if (e.target.dataset.linkId) {
    const o = d.objects.find((o) => o.id === e.target.dataset.linkId);
    if (o) {
      o.link = e.target.value;
      commit();
    }
    return;
  }
  updateProperty(e);
});
right.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const a = b.dataset;
  if (a.action) action(a.action);
  if (a.upload) chooseUpload(a.upload);
  if (a.pick) {
    select(a.pick, e.shiftKey);
    render();
  }
  if (a.vis) {
    const o = d.objects.find((o) => o.id === a.vis);
    o.visible = !o.visible;
    commit();
  }
  if (a.lock) {
    const o = d.objects.find((o) => o.id === a.lock);
    o.locked = !o.locked;
    commit();
  }
});
right.addEventListener('dragstart', (e) => {
  const row = e.target.closest('[data-layer-row]');
  if (row)
    e.dataTransfer.setData('application/x-tb-layer', row.dataset.layerRow);
});
right.addEventListener('dragover', (e) => {
  if (e.target.closest('[data-layer-row]')) e.preventDefault();
});
right.addEventListener('drop', (e) => {
  const row = e.target.closest('[data-layer-row]');
  if (!row) return;
  e.preventDefault();
  const id = e.dataTransfer.getData('application/x-tb-layer');
  const from = d.objects.find((o) => o.id === id),
    to = d.objects.find((o) => o.id === row.dataset.layerRow);
  if (!from || !to || from === to || from.locked) return;
  const index = d.objects.indexOf(to);
  d.objects.splice(d.objects.indexOf(from), 1);
  d.objects.splice(index, 0, from);
  commit();
});
$('library-tabs').addEventListener('click', (e) => {
  const tab = e.target.dataset.tab;
  if (tab) {
    libTab = tab;
    renderLibrary();
  }
});
$('right-tabs').addEventListener('click', (e) => {
  if (e.target.dataset.panel) {
    panel = e.target.dataset.panel;
    renderInspector();
  }
});
lib.addEventListener('input', (e) => {
  const { id, dataset, value } = e.target;
  if (id === 'search') {
    q = value.toLowerCase();
    page = 0;
    renderLibrary();
  }
  if (dataset.info) {
    d.info[dataset.info] = value;
    commit({ all: false });
  }
});
lib.addEventListener('change', (e) => {
  const { id, dataset, value, checked } = e.target;
  if (id === 'collection') {
    collection = value;
    family = '';
    layout = '';
    kind = '';
    style = '';
    page = 0;
    renderLibrary();
  }
  if (id === 'family') family = value;
  if (id === 'layout') layout = value;
  if (id === 'kind') kind = value;
  if (id === 'style') style = value;
  if (['family', 'layout', 'kind', 'style'].includes(id)) {
    page = 0;
    renderLibrary();
  }
  if (dataset.hidden) {
    d.hidden = d.hidden.filter((x) => x !== dataset.hidden);
    if (checked) d.hidden.push(dataset.hidden);
    commit();
  }
});
lib.addEventListener('click', (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const { dataset, id } = b;
  if (id === 'open-gallery') {
    galleryPage = 0;
    galleryGroup = '';
    showGallery();
  }
  if (dataset.template) {
    const m = catalogue.find((x) => x.id === dataset.template);
    modal(
      labelFor(m),
      `<div class="preview-box">${artPreview(m, template(m, d), 'preview')}</div><p>${esc(m.layout)} · ${esc(m.variation)}</p><button class="primary" data-use="${m.id}">Customize template</button>`,
    );
  }
  if (dataset.fav) {
    if (faves.has(dataset.fav)) faves.delete(dataset.fav);
    else faves.add(dataset.fav);
    try {
      store.write('favourites', [...faves]);
    } catch {}
    renderLibrary();
  }
  if (dataset.add) add(dataset.add);
  if (dataset.upload) chooseUpload(dataset.upload);
  if (dataset.asset)
    append(
      layer('image', {
        name: d.assets[dataset.asset].name,
        asset: dataset.asset,
        w: 120,
        h: 100,
        alt: d.assets[dataset.asset].name,
      }),
    );
  if (id === 'blank') {
    d = {
      ...blank(),
      title: d.title,
      info: d.info,
      assets: d.assets,
      hidden: d.hidden,
    };
    selected.clear();
    commit();
  }
  if (id === 'favourites') {
    onlyFaves = !onlyFaves;
    page = 0;
    renderLibrary();
  }
  if (id === 'recent') {
    onlyRecent = !onlyRecent;
    page = 0;
    renderLibrary();
  }
  if (id === 'previous' || id === 'next') {
    page += id === 'next' ? 1 : -1;
    renderLibrary();
  }
  if (id === 'addSocial')
    append(
      layer('social', {
        name: $('platform').value,
        text: $('platform').value,
        w: 110,
        h: 26,
        size: 13,
        weight: 700,
        fill: '#164dff',
        underline: true,
      }),
    );
  if (id === 'insertField') {
    const field = $('addField').value;
    append(
      layer('text', { name: fields[field], field, fill: '#172133', w: 230 }),
    );
  }
  if (id === 'saveBrand') {
    try {
      store.write('brand', {
        info: d.info,
        hidden: d.hidden,
        assets: d.assets,
        bg: d.bg,
      });
      toast('Brand kit saved on this device.');
    } catch {
      toast('The brand kit is too large for browser storage.');
    }
  }
  if (id === 'applyBrand') {
    const kit = store.read('brand', null);
    if (!kit) {
      toast('Save a brand kit first.');
      return;
    }
    d = clean({ ...d, ...kit, assets: { ...d.assets, ...kit.assets } });
    commit();
    renderLibrary();
  }
});
lib.addEventListener('dragstart', (e) => {
  if (e.target.dataset.add)
    e.dataTransfer.setData('application/x-tb-element', e.target.dataset.add);
});
let lastPress = null;
art.addEventListener('keydown', (e) => {
  const group = e.target.closest('[data-object]');
  if (!group || e.key !== 'Enter') return;
  e.preventDefault();
  select(group.dataset.object);
  const o = object();
  draw();
  renderInspector();
  if (o.type === 'text' || o.type === 'social') editText(o);
  else if (o.type === 'image' && !o.asset) chooseUpload(o.id);
});
stage.addEventListener('pointerdown', (e) => {
  if (e.button !== 0 || e.target.closest('.inline-edit')) return;
  if (space) {
    drag = {
      kind: 'pan',
      x: e.clientX,
      y: e.clientY,
      left: stage.scrollLeft,
      top: stage.scrollTop,
    };
    stage.setPointerCapture(e.pointerId);
    return;
  }
  const id = e.target.closest('[data-object]')?.dataset.object;
  if (!id) {
    selected.clear();
    render();
    return;
  }
  const handle = e.target.dataset.handle;
  if (!selected.has(id) || e.shiftKey) select(id, e.shiftKey);
  const active = selection().filter((o) => !o.locked);
  const target = d.objects.find((o) => o.id === id);
  if (!active.length || !selected.has(id)) {
    render();
    return;
  }
  if (!handle && target.type === 'image' && !target.asset) {
    draw();
    renderInspector();
    chooseUpload(target.id);
    return;
  }
  const now = performance.now();
  if (
    !handle &&
    !e.shiftKey &&
    lastPress?.id === id &&
    now - lastPress.now < 450 &&
    Math.hypot(e.clientX - lastPress.x, e.clientY - lastPress.y) < 12 &&
    ['text', 'social'].includes(target.type)
  ) {
    e.preventDefault();
    lastPress = null;
    editText(target);
    return;
  }
  lastPress = { id, now, x: e.clientX, y: e.clientY };
  drag = {
    kind: handle || 'move',
    x: e.clientX,
    y: e.clientY,
    o: target,
    start: active.map((o) => ({
      o,
      x: o.x,
      y: o.y,
      w: o.w,
      h: o.h,
      rotation: o.rotation,
    })),
  };
  stage.setPointerCapture(e.pointerId);
  draw();
  renderInspector();
});
stage.addEventListener('pointermove', (e) => {
  if (!drag) return;
  if (drag.kind === 'pan') {
    stage.scrollLeft = drag.left + drag.x - e.clientX;
    stage.scrollTop = drag.top + drag.y - e.clientY;
    return;
  }
  let dx = (e.clientX - drag.x) / scale,
    dy = (e.clientY - drag.y) / scale;
  if (e.shiftKey && drag.kind === 'move')
    Math.abs(dx) > Math.abs(dy) ? (dy = 0) : (dx = 0);
  const snap = (v) => (showGrid ? Math.round(v / 5) * 5 : Math.round(v));
  if (drag.kind === 'move')
    for (const s of drag.start) {
      s.o.x = clamp(snap(s.x + dx), -1600, 1600);
      s.o.y = clamp(snap(s.y + dy), -850, 850);
    }
  if (drag.kind === 'resize') {
    const s = drag.start.find((s) => s.o === drag.o);
    if (s) {
      const r = (s.rotation * Math.PI) / 180;
      const localX = dx * Math.cos(r) + dy * Math.sin(r),
        localY = -dx * Math.sin(r) + dy * Math.cos(r);
      s.o.w = clamp(snap(s.w + localX), 4, 1600);
      s.o.h = clamp(
        snap(e.shiftKey ? (s.o.w * s.h) / s.w : s.h + localY),
        4,
        850,
      );
    }
  }
  if (drag.kind === 'rotate') {
    const rect = art.getBoundingClientRect(),
      o = drag.o;
    const a =
      (Math.atan2(
        e.clientY - (rect.y + (o.y + o.h / 2) * scale),
        e.clientX - (rect.x + (o.x + o.w / 2) * scale),
      ) *
        180) /
        Math.PI +
      90;
    o.rotation = e.shiftKey ? Math.round(a / 15) * 15 : Math.round(a);
  }
  draw();
  if (showGrid && drag.kind === 'move' && object()) {
    const o = object();
    art.insertAdjacentHTML(
      'beforeend',
      `<span aria-hidden="true" class="guide x" style="left:${o.x * scale}px"></span><span aria-hidden="true" class="guide y" style="top:${o.y * scale}px"></span>`,
    );
  }
});
for (const event of ['pointerup', 'pointercancel'])
  stage.addEventListener(event, (e) => {
    if (!drag) return;
    drag = null;
    if (stage.hasPointerCapture(e.pointerId))
      stage.releasePointerCapture(e.pointerId);
    commit();
  });
stage.addEventListener('dragover', (e) => e.preventDefault());
stage.addEventListener('drop', (e) => {
  e.preventDefault();
  const id = e.target.closest('[data-object]')?.dataset.object;
  if (e.dataTransfer.files[0]) {
    upload(
      e.dataTransfer.files[0],
      d.objects.find((o) => o.id === id)?.type === 'image' ? id : 'new',
    ).catch((x) => toast(x.message));
    return;
  }
  const kind = e.dataTransfer.getData('application/x-tb-element');
  const rect = art.getBoundingClientRect();
  if (
    [
      'text',
      'image',
      'rectangle',
      'ellipse',
      'triangle',
      'diamond',
      'line',
      'star',
      'arrow',
      'grid',
      'dots',
    ].includes(kind)
  )
    add(kind, {
      x: clamp((e.clientX - rect.x) / scale, 0, d.width - 20),
      y: clamp((e.clientY - rect.y) / scale, 0, d.height - 20),
    });
});
document.addEventListener('keydown', (e) => {
  if (e.target.closest('input,textarea,select,dialog,[contenteditable]'))
    return;
  const cmd = e.ctrlKey || e.metaKey,
    key = e.key.toLowerCase();
  if (cmd && ['z', 'd', 'c', 'v', 'g', 's'].includes(key)) {
    e.preventDefault();
    if (key === 'z') undo(e.shiftKey);
    if (key === 'd') paste(selection());
    if (key === 'c') clip = structuredClone(selection());
    if (key === 'v') paste(clip);
    if (key === 'g') action(e.shiftKey ? 'ungroup' : 'group');
    if (key === 's') saveProject();
  }
  if (key === 'delete') action('delete');
  if (key === 'escape') {
    selected.clear();
    render();
  }
  if (e.code === 'Space' && e.target === document.body) {
    e.preventDefault();
    space = true;
    stage.classList.add('space');
  }
  const dir = {
    arrowleft: [-1, 0],
    arrowright: [1, 0],
    arrowup: [0, -1],
    arrowdown: [0, 1],
  }[key];
  if (dir && selected.size) {
    e.preventDefault();
    for (const o of selection().filter((o) => !o.locked)) {
      o.x += dir[0] * (e.shiftKey ? 10 : 1);
      o.y += dir[1] * (e.shiftKey ? 10 : 1);
    }
    commit();
  }
});
document.addEventListener('keyup', (e) => {
  if (e.code === 'Space') {
    space = false;
    stage.classList.remove('space');
  }
});
$('upload').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  try {
    if (file) await upload(file, uploadTarget);
  } catch (error) {
    toast(error.message);
  }
});
$('import').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 15_000_000) throw Error('Project exceeds 15 MB.');
    d = clean(JSON.parse(await file.text()));
    selected.clear();
    commit();
    renderLibrary();
    toast('Project imported.');
  } catch (error) {
    toast(error.message);
  }
});
$('title').addEventListener('change', (e) => {
  d.title = e.target.value.trim() || 'Untitled signature';
  commit();
});
$('undo').onclick = () => undo();
$('redo').onclick = () => undo(true);
$('grid').onclick = (e) => {
  showGrid = !showGrid;
  e.currentTarget.setAttribute('aria-pressed', showGrid);
  stage.style.backgroundSize = showGrid ? '10px 10px' : '18px 18px';
};
$('zoom').onchange = draw;
$('theme').onclick = () =>
  setTheme(document.documentElement.dataset.theme !== 'dark');
function setTheme(dark) {
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('theme').textContent = dark ? 'Light mode' : 'Dark mode';
  $('theme').setAttribute('aria-pressed', dark);
  try {
    localStorage.setItem('titanbyte-theme', dark ? 'dark' : 'light');
  } catch {}
}
new ResizeObserver(() => {
  if (!drag && !art.querySelector('.inline-edit')) draw();
}).observe(stage);
function saveProject() {
  const projects = store.read('projects', []);
  const previous = projects.find((p) => p.title === d.title);
  const next = {
    id: previous?.id || uid(),
    title: d.title,
    doc: structuredClone(d),
    date: new Date().toISOString(),
    versions:
      previous && JSON.stringify(previous.doc) !== JSON.stringify(d)
        ? [previous.doc, ...previous.versions].slice(0, 4)
        : previous?.versions || [],
  };
  try {
    store.write(
      'projects',
      [next, ...projects.filter((x) => x.id !== next.id)].slice(0, 15),
    );
    toast('Saved to Projects on this device.');
  } catch {
    toast('Browser storage is full. Download the editable project instead.');
  }
}
$('save').onclick = saveProject;
function showProjects() {
  const projects = store.read('projects', []);
  modal(
    'Projects on this device',
    `<div class="fields"><div class="row"><button id="openImport">Import project</button><button data-format="project">Download editable project</button></div>${projects.map((p) => `<div class="row"><strong>${esc(p.title)}</strong><button data-open="${p.id}">Open</button><button data-history="${p.id}">Versions (${p.versions.length})</button><button class="danger" data-remove-project="${p.id}">Delete</button></div>`).join('') || '<p class="muted">Use Save to add the current signature.</p>'}</div>`,
  );
}
$('projects').onclick = showProjects;
$('preview').onclick = () =>
  modal(
    'Signature preview',
    `<div class="fields"><div class="row"><button data-preview-width="620">Desktop</button><button data-preview-width="340">Mobile</button><button id="togglePreviewDark">Dark background</button></div><div class="preview-box" id="preview-box">${svg(d, { prefix: 'modal', mark: branded() })}</div><small>Browser preview. Email applications may render the HTML differently.</small></div>`,
  );
const providers = `Gmail: Settings → See all settings → General → Signature → Create new. Paste into the signature box and save changes. <a href="https://support.google.com/mail/answer/8395" target="_blank" rel="noopener">Google instructions</a><br><br>Outlook on the web and new Outlook: Settings → Accounts → Signatures. Add a signature, paste and save. Classic Outlook: open a new message and choose Signature → Signatures. <a href="https://support.microsoft.com/en-gb/outlook/mail/how-to-add-and-change-an-email-signature-in-outlook" target="_blank" rel="noopener">Microsoft instructions</a>`;
let printing = false,
  exportRequest = null;
function accountUI() {
  if (!account?.enabled) return;
  const link = $('account');
  link.hidden = false;
  link.href = account.username ? '/account/' : '/account/?next=signature';
  link.textContent = account.username
    ? account.username + ' · ' + account.remaining + ' export credits'
    : 'Sign in to TitanByte';
  link.title = account.username
    ? account.daily +
      ' daily, ' +
      account.monthly +
      ' shared monthly, ' +
      account.extra +
      ' signature pack credits'
    : '';
}
async function syncAccount() {
  try {
    const response = await fetch('./api/account');
    account = response.ok ? await response.json() : null;
  } catch {
    account = null;
  }
  accountUI();
  draw();
}
void syncAccount();
function showExport() {
  const report = compile(d, { branded: branded() });
  modal(
    'Export signature',
    `<div class="fields"><p>HTML keeps contact details and individual links clickable. Image exports preserve the canvas appearance.</p><label>Email layout<select id="emailMode">${d.theme ? '<option value="themed">Themed HTML · editable text and layout</option>' : ''}<option value="universal">Universal HTML</option><option value="hybrid">Hosted artwork + live links</option></select></label><label id="hybridInput" hidden>Public HTTPS artwork URL<input type="url" id="banner" placeholder="https://…"></label><span id="hybridHelp" class="muted" hidden>Upload a PNG to your own public HTTPS image host. Use the artwork URL here. The live contact links will appear below the artwork.</span>
 <div class="row"><button class="primary" data-format="copy">Copy rich signature</button><button data-format="html">HTML</button><button data-format="txt">Plain text</button><button data-format="zip">Installation ZIP</button>${account?.enabled ? '<button data-format="official">Official HTML (shared credit)</button>' : ''}</div>
 <div class="pair"><label>Image resolution<select id="resolution"><option value="1">1×</option><option value="2">2×</option><option value="3">3×</option></select></label><label>JPEG quality<select id="quality"><option value=".92">High</option><option value=".74">Medium</option><option value=".52">Small</option></select></label></div>
 <div class="row"><button data-format="png">PNG</button><button data-format="jpeg">JPEG</button><button data-format="svg">SVG</button><button data-format="pdf">Print / Save PDF</button><button data-format="project">Editable project</button></div>
 <details open><summary>Email compatibility check</summary><p>Rule-based inspection. Live client installation and send/receive are unverified.</p><ul class="warn" id="warnings">${report.warnings.map((w) => `<li>${esc(w)}</li>`).join('') || '<li>No issues found by the current rules.</li>'}</ul></details>
 <details><summary>Install in Gmail or Outlook</summary><p>${providers}</p></details></div>`,
  );
}
$('export').onclick = showExport;
dialog.addEventListener('change', (e) => {
  if (e.target.id === 'emailMode') {
    const layout = e.target.value;
    $('hybridInput').hidden = $('hybridHelp').hidden = layout !== 'hybrid';
    const report = compile(d, {
      layout,
      hybrid: layout === 'hybrid' ? $('banner').value : '',
      branded: branded(),
    });
    $('warnings').innerHTML =
      report.warnings.map((w) => `<li>${esc(w)}</li>`).join('') ||
      '<li>No issues found by the current rules.</li>';
  }
});
async function performFormat(format) {
  const doc = clean(d),
    base = doc.title.replace(/[^a-z0-9.-]+/gi, '-').slice(0, 65) || 'signature';
  if (format === 'project') {
    saveFile(
      base + '.tbsignature',
      JSON.stringify(doc, null, 2),
      'application/json',
    );
    return;
  }
  await syncAccount();
  const mark = branded();
  const usesEmailHTML = ['official', 'html', 'zip', 'copy'].includes(format);
  const hybrid =
    usesEmailHTML && $('emailMode')?.value === 'hybrid'
      ? $('banner')?.value
      : '';
  if (usesEmailHTML && $('emailMode')?.value === 'hybrid' && !assetURL(hybrid))
    throw Error('Add a public HTTPS artwork URL first.');
  const layout = $('emailMode')?.value;
  const report = compile(doc, { hybrid, layout, branded: mark }),
    resolution = Number($('resolution')?.value || 1),
    quality = Number($('quality')?.value || 0.92);
  if (format === 'official') {
    if (!account?.username)
      throw Error(
        'Sign in using the TitanByte account link before exporting official HTML.',
      );
    // Official HTML uses hosted image references. Never upload a private raster to the entitlement service.
    const document = {
      ...doc,
      assets: Object.fromEntries(
        Object.entries(doc.assets).map(([id, a]) => [
          id,
          { name: a.name, url: a.url },
        ]),
      ),
    };
    const signature = JSON.stringify({ document, hybrid, layout });
    if (exportRequest?.signature !== signature)
      exportRequest = { signature, id: uid() };
    const response = await fetch('./api/official-html', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ document, hybrid, layout, id: exportRequest.id }),
    });
    const result = await response.json();
    if (!response.ok) throw Error(result.error);
    Object.assign(account, result);
    accountUI();
    saveFile(base + '.html', result.html, 'text/html');
    exportRequest = null;
    return;
  }
  if (format === 'svg')
    saveFile(base + '.svg', svg(doc, { mark }), 'image/svg+xml');
  if (format === 'html') saveFile(base + '.html', report.html, 'text/html');
  if (format === 'txt') saveFile(base + '.txt', report.plain);
  if (format === 'png' || format === 'jpeg')
    saveFile(
      base + '.' + format,
      await raster(doc, resolution, 'image/' + format, quality, mark),
    );
  if (format === 'zip') {
    const blob = await zip({
      'signature.html': report.html,
      'signature.txt': report.plain,
      'signature.png': await raster(
        doc,
        resolution,
        'image/png',
        quality,
        mark,
      ),
      'assets/README.txt':
        'Use persistent public HTTPS URLs for images referenced by signature.html. No private uploads are published by this app.',
      'installation.txt':
        'Open signature.html in a browser, copy the displayed signature and paste in your email client settings. Gmail: Settings > See all settings > Signature. New Outlook and Outlook on the web: Settings > Accounts > Signatures. Classic Outlook: Signature > Signatures. Confirm the appearance by sending a test email to yourself.',
      'compatibility.txt':
        report.warnings.join('\n') ||
        'No issues found by the current rules. Live client compatibility is unverified.',
    });
    saveFile(base + '.zip', blob);
  }
  if (format === 'copy') {
    try {
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/html': new Blob([report.body], { type: 'text/html' }),
          'text/plain': new Blob([report.plain], { type: 'text/plain' }),
        }),
      ]);
      toast('Rich signature copied.');
    } catch {
      modal(
        'Copy signature manually',
        '<p>Select or click the signature below, then copy and paste it into your email settings.</p><div class="preview-box" id="manual-copy" tabindex="0">' +
          report.body +
          '</div>',
      );
      const range = document.createRange();
      range.selectNodeContents($('manual-copy'));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  }
  if (format === 'pdf' && !printing) {
    printing = true;
    const frame = document.createElement('iframe');
    frame.title = 'Print signature';
    frame.style.cssText =
      'position:fixed;width:1px;height:1px;opacity:0;pointer-events:none';
    document.body.append(frame);
    frame.onload = () => {
      try {
        frame.contentWindow.focus();
        frame.contentWindow.print();
      } finally {
        setTimeout(() => {
          frame.remove();
          printing = false;
        }, 1000);
      }
    };
    frame.srcdoc =
      '<!doctype html><title>' +
      esc(doc.title) +
      '</title><style>@page{size:A4;margin:14mm}body{margin:0}svg{max-width:100%;height:auto}</style>' +
      svg(doc, { mark });
  }
  if (report.warnings.length && ['html', 'txt', 'zip'].includes(format))
    toast('Export prepared. Review the email compatibility notes.');
}
dialog.addEventListener('click', async (e) => {
  const b = e.target.closest('button');
  if (!b) return;
  const a = b.dataset;
  if (a.close !== undefined) {
    dialog.close();
    return;
  }
  if (a.galleryGroup !== undefined) {
    galleryGroup = a.galleryGroup;
    galleryPage = 0;
    showGallery();
    [...dialog.querySelectorAll('[data-gallery-group]')]
      .find((button) => button.dataset.galleryGroup === galleryGroup)
      ?.focus();
    return;
  }
  if (a.gallery) {
    galleryPage += Number(a.gallery);
    showGallery();
    dialog.scrollTop = 0;
    dialog
      .querySelector('.gallery-card button')
      ?.focus({ preventScroll: true });
    return;
  }
  if (a.use) applyTemplate(catalogue.find((m) => m.id === a.use));
  if (a.previewWidth) $('preview-box').style.maxWidth = a.previewWidth + 'px';
  if (b.id === 'togglePreviewDark')
    $('preview-box').style.background = $('preview-box').style.background
      ? ''
      : '#141a28';
  if (b.id === 'openImport') {
    $('import').click();
    dialog.close();
  }
  if (a.format) {
    b.disabled = true;
    try {
      await performFormat(a.format);
    } catch (error) {
      toast(error.message);
    } finally {
      b.disabled = false;
    }
  }
  const projects = store.read('projects', []),
    project = projects.find(
      (p) => p.id === (a.open || a.history || a.removeProject || a.restore),
    );
  if (!project) return;
  if (a.open) {
    d = clean(project.doc);
    selected.clear();
    dialog.close();
    commit();
    renderLibrary();
  }
  if (a.history)
    modal(
      'Saved versions',
      project.versions
        .map(
          (v, i) =>
            `<button data-restore="${project.id}" data-version="${i}">Restore saved version ${i + 1}</button>`,
        )
        .join('') ||
        '<p>No earlier versions. Save the project after making changes.</p>',
    );
  if (a.restore) {
    d = clean(project.versions[Number(a.version)]);
    selected.clear();
    dialog.close();
    commit();
    renderLibrary();
  }
  if (
    a.removeProject &&
    confirm(
      'Delete the saved copy of ' +
        project.title +
        '? The current draft stays open.',
    )
  ) {
    store.write(
      'projects',
      projects.filter((p) => p.id !== project.id),
    );
    showProjects();
  }
});
dialog.addEventListener('close', () =>
  dialog.classList.remove('collection-dialog'),
);
let dark = store.read('dark', false);
try {
  const preference = localStorage.getItem('titanbyte-theme');
  if (preference) dark = preference === 'dark';
} catch {}
setTheme(dark);
renderLibrary();
render();
