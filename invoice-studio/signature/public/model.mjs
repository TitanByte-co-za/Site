export const fields = {
  name: 'Your Name',
  role: 'Your Job Title',
  company: 'Your Company',
  email: 'Your Email',
  phone: 'Your Phone Number',
  website: 'Your Website',
  address: 'Your Address',
  tagline: 'Your Professional Tagline',
  department: 'Department',
  qualifications: 'Qualifications',
  mobile: 'Mobile number',
  office: 'Office number',
  whatsapp: 'WhatsApp number',
  booking: 'Booking link',
  portfolio: 'Portfolio link',
  registration: 'Company registration number',
  certifications: 'Certifications',
  hours: 'Office hours',
  timezone: 'Time zone',
  disclaimer: 'Legal disclaimer',
  confidentiality: 'Confidentiality notice',
  pronouns: 'Pronouns',
};
export const fonts = [
  'Arial',
  'Georgia',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Courier New',
  'Times New Roman',
  'Impact',
  'Palatino Linotype',
  'Segoe UI',
  'Comic Sans MS',
];
export const social =
  'Instagram,Facebook,X,LinkedIn,YouTube,TikTok,Twitch,Peerlist,GitHub,GitLab,Discord,Reddit,Pinterest,Threads,Snapchat,WhatsApp,Telegram,Signal,Bluesky,Mastodon,Behance,Dribbble,Medium,Substack,Spotify,SoundCloud,Patreon,Ko-fi,Buy Me a Coffee,Product Hunt,Stack Overflow,CodePen,Vimeo,WeChat,LINE,Google Business Profile,Google Maps,Google Reviews,Calendly,Microsoft Teams,Personal website,Custom link'.split(
    ',',
  );
export const uid = () => crypto.randomUUID();
export const clamp = (x, l, h) => Math.max(l, Math.min(h, x));
const number = (x, f, l, h) =>
  Number.isFinite(Number(x)) && x !== '' ? clamp(Number(x), l, h) : f;
const string = (v, m = 2000) => (typeof v === 'string' ? v.slice(0, m) : '');
export const esc = (x) =>
  String(x ?? '').replace(
    /[&<>"']/g,
    (k) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        k
      ],
  );
export const color = (x, f = '#164dff') => (/^#[0-9a-f]{6}$/i.test(x) ? x : f);
export const imageData = (x) =>
  typeof x === 'string' &&
  x.length <= 3400000 &&
  /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(x)
    ? x
    : '';
export function safeLink(raw) {
  const v = string(raw, 1500).trim();
  if (!v || /[\s\u0000-\u001f\u007f]/.test(v)) return '';
  if (
    /^mailto:[^@]+@[^@]+\.[^@]+$/i.test(v) ||
    /^tel:\+?[\d().-]{5,32}$/i.test(v)
  )
    return v;
  try {
    const u = new URL(v);
    if (u.protocol === 'https:' && !u.username && !u.password) return u.href;
  } catch {}
  return '';
}
export function assetURL(raw) {
  const v = safeLink(raw);
  if (!v.startsWith('https:')) return '';
  const host = new URL(v).hostname;
  return !host.includes('.') ||
    /^(?:localhost|127\.|0\.|10\.|169\.254\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)|\.(?:localhost|local|internal)$/i.test(
      host,
    )
    ? ''
    : v;
}
export function blank() {
  return {
    version: 1,
    title: 'Untitled signature',
    width: 600,
    height: 220,
    bg: '#ffffff',
    transparent: false,
    gradient: null,
    info: {},
    hidden: [],
    assets: {},
    objects: [],
  };
}
export function layer(type, extra = {}) {
  return {
    id: uid(),
    type,
    name: {
      text: 'Text',
      image: 'Image',
      shape: 'Shape',
      social: 'Social link',
    }[type],
    x: 25,
    y: 25,
    w: 160,
    h: 35,
    rotation: 0,
    opacity: 1,
    fill: '#164dff',
    stroke: '#164dff',
    strokeWidth: 0,
    radius: 0,
    visible: true,
    locked: false,
    group: '',
    text: '',
    field: '',
    font: 'Arial',
    size: 16,
    weight: 400,
    lineHeight: 1.2,
    spacing: 0,
    align: 'left',
    italic: false,
    underline: false,
    strike: false,
    link: '',
    asset: '',
    alt: '',
    mask: 'rectangle',
    shape: 'rectangle',
    fit: 'cover',
    cropX: 50,
    cropY: 50,
    cropZoom: 1,
    flip: false,
    brightness: 100,
    contrast: 100,
    saturate: 100,
    blur: 0,
    grayscale: 0,
    sepia: 0,
    shadow: 0,
    gradient: null,
    ...extra,
  };
}
export function gradient(g) {
  if (!g || !Array.isArray(g.stops)) return null;
  const stops = g.stops
    .slice(0, 8)
    .map((s) => ({
      color: color(s?.color),
      at: number(s?.at, 0, 0, 100),
      opacity: number(s?.opacity, 1, 0, 1),
    }))
    .sort((a, b) => a.at - b.at);
  return stops.length >= 2
    ? {
        type: g.type === 'radial' ? 'radial' : 'linear',
        angle: number(g.angle, 0, -360, 360),
        x: number(g.x, 50, 0, 100),
        y: number(g.y, 50, 0, 100),
        stops,
      }
    : null;
}
export function clean(raw) {
  if (!raw || raw.version !== 1 || !Array.isArray(raw.objects))
    throw Error('This is not a supported TitanByte project.');
  const d = blank();
  if (typeof raw.theme === 'string' && /^[a-z][a-z0-9]{1,23}$/.test(raw.theme))
    d.theme = raw.theme;
  Object.assign(d, {
    title: string(raw.title, 80) || d.title,
    width: number(raw.width, 600, 250, 1600),
    height: number(raw.height, 220, 80, 850),
    bg: color(raw.bg, '#ffffff'),
    transparent: !!raw.transparent,
    gradient: gradient(raw.gradient),
  });
  for (const k of Object.keys(fields)) {
    const v = string(raw.info?.[k]);
    if (v) d.info[k] = v;
  }
  d.hidden = Array.isArray(raw.hidden)
    ? raw.hidden.filter((k) => Object.hasOwn(fields, k))
    : [];
  for (const [id, a] of Object.entries(raw.assets || {}).slice(0, 40)) {
    if (/^[\w-]{1,70}$/.test(id) && (imageData(a?.data) || assetURL(a?.url)))
      Object.defineProperty(d.assets, id, {
        enumerable: true,
        writable: true,
        configurable: true,
        value: {
          data: imageData(a.data),
          url: assetURL(a.url),
          name: string(a.name, 100),
        },
      });
  }
  const seen = new Set();
  for (const o of raw.objects.slice(0, 150)) {
    if (!o || !['text', 'image', 'shape', 'social'].includes(o.type)) continue;
    const l = layer(o.type);
    if (/^[\w-]{1,70}$/.test(o.id) && !seen.has(o.id)) l.id = o.id;
    seen.add(l.id);
    for (const k of [
      'name',
      'text',
      'sample',
      'alt',
      'link',
      'group',
      'asset',
      'field',
    ])
      l[k] = string(o[k], k === 'text' ? 1600 : 1500);
    for (const [k, min, max] of [
      ['x', -1600, 1600],
      ['y', -850, 850],
      ['w', 4, 1600],
      ['h', 4, 850],
      ['rotation', -360, 360],
      ['opacity', 0, 1],
      ['strokeWidth', 0, 24],
      ['radius', 0, 400],
      ['size', 6, 120],
      ['weight', 100, 900],
      ['lineHeight', 0.7, 3],
      ['spacing', -4, 20],
      ['cropX', 0, 100],
      ['cropY', 0, 100],
      ['cropZoom', 1, 4],
      ['brightness', 0, 200],
      ['contrast', 0, 200],
      ['saturate', 0, 200],
      ['blur', 0, 15],
      ['grayscale', 0, 100],
      ['sepia', 0, 100],
      ['shadow', 0, 25],
    ])
      l[k] = number(o[k], l[k], min, max);
    for (const k of [
      'locked',
      'italic',
      'underline',
      'strike',
      'flip',
      'fitText',
    ])
      l[k] = !!o[k];
    l.visible = o.visible !== false;
    l.fill = color(o.fill);
    l.stroke = color(o.stroke);
    l.font = fonts.includes(o.font) ? o.font : 'Arial';
    for (const [key, options] of Object.entries({
      align: ['left', 'center', 'right'],
      mask: ['rectangle', 'rounded', 'circle', 'arch', 'hexagon', 'diamond'],
      shape: [
        'rectangle',
        'ellipse',
        'triangle',
        'diamond',
        'line',
        'star',
        'arrow',
        'grid',
        'dots',
        'spark',
        'envelope',
        'corner',
        'orbit',
        'outline',
        'dither',
        'spray',
        'swipe',
        'waves',
        'hatch',
        'deco',
        'botanical',
        'archmark',
        'drips',
        'impossible',
        'screw',
        'iris',
        'liquidloop',
        'zigzag',
        'sunset',
        'perspective',
        'gear',
        'roughcross',
        'paperedge',
        'scan',
        'glitchbars',
        'puff',
        'isogrid',
        'isocube',
        'tide',
        'atomic',
      ],
      fit: ['cover', 'contain', 'stretch'],
    }))
      if (options.includes(o[key])) l[key] = o[key];
    l.gradient = gradient(o.gradient);
    d.objects.push(l);
  }
  return d;
}
export const textOf = (d, o, placeholder = true) =>
  o.field && Object.hasOwn(fields, o.field)
    ? d.hidden.includes(o.field)
      ? ''
      : o.text ||
        d.info[o.field] ||
        (placeholder && Object.keys(fields).indexOf(o.field) < 8
          ? o.sample || fields[o.field]
          : '')
    : o.text;
export function linkOf(d, o) {
  if (o.link) return safeLink(o.link);
  const v = textOf(d, o, false).trim();
  if (o.field === 'email') return safeLink('mailto:' + v);
  if (['phone', 'mobile', 'office'].includes(o.field))
    return safeLink('tel:' + v.replace(/\s/g, ''));
  if (o.field === 'whatsapp' && v.replace(/\D/g, '').length >= 7)
    return safeLink('https://wa.me/' + v.replace(/\D/g, ''));
  if (['website', 'booking', 'portfolio'].includes(o.field) && v)
    return safeLink(/^https:/i.test(v) ? v : 'https://' + v);
  return '';
}
