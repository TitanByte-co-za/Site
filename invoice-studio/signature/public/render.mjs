import { logoData, markHeight, markBefore, markAfter } from './branding.mjs';
import { esc, textOf, linkOf } from './model.mjs';
let ctx;
function textMeasure(o) {
  if (typeof document !== 'undefined') {
    ctx ??= document.createElement('canvas').getContext('2d');
    ctx.font =
      (o.italic ? 'italic ' : '') +
      o.weight +
      ' ' +
      o.size +
      'px "' +
      o.font +
      '"';
  }
  return (s) =>
    (ctx?.measureText(s).width ?? s.length * o.size * 0.56) +
    Math.max(0, s.length - 1) * o.spacing;
}
function fitText(value, o) {
  if (!o.fitText || value.includes('\n')) return o;
  const width = textMeasure(o)(value);
  if (width <= o.w - 2) return o;
  const letterSpacing = Math.max(0, value.length - 1) * o.spacing;
  const size = Math.max(
    7,
    Math.floor(
      (o.size * (o.w - 2 - letterSpacing)) / Math.max(1, width - letterSpacing),
    ),
  );
  return { ...o, size };
}
function lines(value, o) {
  const out = [];
  const measure = textMeasure(o);
  for (const paragraph of value.split('\n')) {
    let line = '';
    for (const token of paragraph.split(/\s+/)) {
      if (line && measure(line + ' ' + token) > o.w) {
        out.push(line);
        line = '';
      }
      if (measure(token) > o.w) {
        for (const c of token) {
          if (line && measure(line + c) > o.w) {
            out.push(line);
            line = '';
          }
          line += c;
        }
      } else line += (line ? ' ' : '') + token;
    }
    out.push(line);
  }
  return out;
}
function paint(g, id, defs, fallback) {
  if (!g) return fallback;
  const angle = (g.angle * Math.PI) / 180,
    x = Math.sin(angle) * 50,
    y = -Math.cos(angle) * 50;
  const stops = g.stops
    .map(
      (s) =>
        `<stop offset="${s.at}%" stop-color="${s.color}" stop-opacity="${s.opacity}"/>`,
    )
    .join('');
  defs.push(
    g.type === 'radial'
      ? `<radialGradient id="${id}" cx="${g.x}%" cy="${g.y}%">${stops}</radialGradient>`
      : `<linearGradient id="${id}" x1="${50 - x}%" x2="${50 + x}%" y1="${50 - y}%" y2="${50 + y}%">${stops}</linearGradient>`,
  );
  return 'url(#' + id + ')';
}
const vectorGlyphs = {
  screw:
    '<path d="M12 1a11 11 0 1 0 0 22 11 11 0 1 0 0-22zM5 11h14v2H5z" fill-rule="evenodd"/>',
  iris: '<path d="M12 23C9 16 2 14 0 6c6 0 9 3 12 8-2-7 0-11 3-14 3 4 4 8 2 13 2-2 4-3 7-3-1 7-6 10-12 13z"/>',
  liquidloop:
    '<path d="M15.7.2C20.3.2 24 3.6 24 8c0 4.1-4 5.9-5 9.2C18 21.1 14.6 24 9.3 24 3.7 24 0 20.6 0 16.5 0 10.7 5.7 11 7.1 6.5 8.2 3 11.4.2 15.7.2zm-.4 3.8c-3.6 0-4.5 3-5.5 5.1-1.5 3-6.1 4.1-6.1 7.5 0 2.4 2.5 4 5.6 4 3.2 0 5.1-2.3 6-5.5 1-3.5 4.8-4.9 4.8-7.2 0-2.2-1.8-3.9-4.8-3.9z" fill-rule="evenodd"/>',
  zigzag: '<path d="M0 17l5-9 4 4 5-8 4 5 4-5 2 2-6 8-4-5-5 9-4-4-3 5z"/>',
  sunset:
    '<path d="M1 11a11 11 0 0 1 22 0zM1 12h22l-.3 2H1.3zm1 3h20l-1 2H3zm2 3h16l-1.5 2h-13zm3 3h10l-2 1h-6z"/>',
  perspective:
    '<path d="M0 3h24v.25H0zm0 4h24v.3H0zm0 5h24v.42H0zm0 6h24v.55H0zM11.4 0h.2L2 24H1.3zm.5 0h.2l-.4 24H11zm.6 0h.2L21 24h-.8zM10.8 0h.2L0 16v-1.2zm2.5 0h.2L24 15v1.2z"/>',
  gear: '<path d="M10 0h4l.5 3 2.3 1 2.5-1.5L22 5.2l-1.5 2.5 1 2.3 2.5.5v3l-2.5.5-1 2.3 1.5 2.5-2.7 2.7-2.5-1.5-2.3 1-.5 3h-4l-.5-3-2.3-1-2.5 1.5L2 18.8l1.5-2.5-1-2.3-2.5-.5v-3l2.5-.5 1-2.3L2 5.2l2.7-2.7L7.2 4l2.3-1zm2 6a6 6 0 1 0 0 12 6 6 0 1 0 0-12zm0 3a3 3 0 1 1 0 6 3 3 0 1 1 0-6z" fill-rule="evenodd"/>',
  roughcross:
    '<path d="M2 1l6 4 4 4 7-6 3 2-1 3-6 5 6 6-3 3-6-6-8 7-3-4 8-7-6-6z"/>',
  paperedge:
    '<path d="M0 .6l6 .3L12 0l6 .5 5.8 0-.1 7 .3 6-.4 10-8 .2-5-.4-5 .7L0 23l.3-9.5L0 9z"/>',
  glitchbars:
    '<path d="M1 1h16v1H1zm7 2h14v2H8zM0 5h11v1H0zm17 2h6v2h-6zM3 11h6v1H3zm10 2h10v1H13zm-12 2h8v2H1zm10 4h12v1H11zM1 22h13v1H1z"/>',
  puff: '<path d="M12 2C16-1 22 1 22 6c0 3-2 5-4.2 6.4C22.9 14.1 25 19 22 22c-2.6 3-7 1.5-10-1.4C9.2 23 4 24.7 1.5 21.6c-2.7-3.3.6-7.5 3.8-9.1C1.2 10.5.3 6.5 2.4 3.5 4.5.4 9 .2 12 2zm-.5 4.7c-2.6-1.9-5.4-.8-5.4 1.2 0 1.6 2.1 2.7 3.7 3.5 1.1.5 1.2 2.2-.1 2.7-2.8 1.1-4.4 2.5-3.6 4 1.1 2.1 3.8.4 5.3-1 1-.8 2-.6 2.6.2 1.7 1.9 4.7 2.7 5.5.7.6-1.7-1.2-2.7-3.5-3.8-1.4-.7-1.3-2.4.1-3.1 2-1.1 2.8-2.6 2-4-1-1.7-3.4-1.9-5-.4-.5.5-1 .6-1.6.1z" fill-rule="evenodd"/>',
  isocube:
    '<path d="M12 0l12 6v12l-12 6-12-6V6z"/><path d="M12 12l12-6v12l-12 6z" fill="#182d42" fill-opacity=".30"/><path d="M12 0l12 6-12 6L0 6z" fill="#ffffff" fill-opacity=".44"/>',
  tide: '<path d="M0 24c1-5 5-6 7-8 2-2 2.5-5 1-7-1.3-2-4.1-2.5-6-1 2-4 6-5 10-3 2 1 4 3.5 4 7 0 3-1 5 1 6 1 .6 3 0 7-2v8z"/>',
  atomic:
    '<path d="M12 0l1.2 8.4 3.1-2.3-1.1 3.7L24 12l-8.8 1.5 1.1 4-3.3-2L12 24l-1.3-8.8-3.2 2 1.2-3.8L0 12l8.8-1.9-1.3-4 3.4 2.3z"/>',
  drips:
    '<path d="M0 1C6 2 8 0 12 1c5 1 7-1 12 0v4l-3 1-.4 6c-.2 2-2 2-2 0l-.2-5-3 .7-.5 13c-.1 2-2.1 3-2.3 0l-.2-13.5-4.3.1L8 14c-.1 2-2 2-2 0l-.3-7.4L0 5z"/>',
  impossible:
    '<path d="M12 0l11 6v12l-11 6-11-6V6zm0 4L4.5 8v8l7.5 4 7.4-4V8zm-.2 2.5 5.4 3v5.4l-5.4 3-5.1-3v-5.4zm0 2.8-2.9 1.6v2.7l2.9 1.6 3-1.6v-2.7z" fill-rule="evenodd"/>',
  swipe:
    '<path d="M0 6l5-2 4 1 5-2 5 1 5-2-1 5 1 4-2 4 1 3-5 2-4-1-4 2-4-1-5 2 1-5-2-3 1-4z"/>',
  waves:
    '<path d="M0 0h3C-1 8 18 15 8 24H4c11-9-7-15-4-24zm6 0h3c-4 8 16 16 6 24h-4C21 16 2 8 6 0zm6 0h3c-3 8 14 16 5 24h-3c8-8-8-16-5-24zm6 0h3c-4 8 9 12 3 21v-5c1-5-8-9-6-16z"/>',
  deco: '<path d="M0 3h5v4h4v4h4v4h4v4h4v2h-6v-4h-4v-4H7V9H3V5H0zm0 5h1v4h4v4h4v4h4v2H7v-4H3v-4H0zM12 2h5v5h5v5h-2V9h-5V4h-3z"/>',
  botanical:
    '<path d="M3 23C5 15 13 9 20 1l1 1c-5 6-10 11-13 16l-3 6zm5-6C1 16 1 9 4 7c1 4 5 5 4 10zm2-3C8 8 12 3 15 3c-1 3-1 7-5 11zm5-4c3-3 5-2 8-3-1 4-5 5-8 3zm-4 6c4-1 7-1 10-4-1 6-7 7-10 4zm-4 5c2-2 6-2 10-2-2 4-7 5-10 2z"/>',
  archmark:
    '<path d="M0 24V13C0 5 6 0 12 0s12 5 12 13v11h-5V13c0-5-3-8-7-8s-7 3-7 8v11zm8 0v-8c0-5 2-7 4-7s4 2 4 7v8z"/>',
  spark:
    '<path d="M12 0Q13.9 10.1 24 12Q13.9 13.9 12 24Q10.1 13.9 0 12Q10.1 10.1 12 0Z"/>',
  envelope:
    '<path d="M2 5h20v14H2zm2.4 1.7L12 12l7.6-5.3-1-1.1L12 10.2 5.4 5.6z" fill-rule="evenodd"/>',
  corner: '<path d="M3 2l13 13V6h5v15H6v-5h7L0 4z"/>',
  orbit:
    '<path d="M12 1C18 1 23 6 23 12S18 23 12 23 1 18 1 12 6 1 12 1zm0 1.1a9.9 9.9 0 1 0 0 19.8 9.9 9.9 0 0 0 0-19.8zM12 5.6a6.4 6.4 0 1 1 0 12.8 6.4 6.4 0 0 1 0-12.8zm0 1.1a5.3 5.3 0 1 0 0 10.6 5.3 5.3 0 0 0 0-10.6z" fill-rule="evenodd"/>',
};
function patternInk(shape, fill) {
  if (shape === 'scan')
    return [
      8,
      '<path d="M0 1h8M0 5h8" stroke="' + fill + '" stroke-width=".75"/>',
    ];
  if (shape === 'isogrid')
    return [
      24,
      '<path d="M0 0L24 24M-12 12L12 36M12-12L36 12M0 24L24 0M-12 12L12-12M12 36L36 12M12 0v24" fill="none" stroke="' +
        fill +
        '" stroke-width=".65"/>',
    ];
  if (shape === 'dots')
    return [12, '<circle cx="4" cy="4" r="1.6" fill="' + fill + '"/>'];
  if (shape === 'grid')
    return [12, '<path d="M0 12V0H12" fill="none" stroke="' + fill + '"/>'];
  if (shape === 'hatch')
    return [
      10,
      '<path d="M-3 3L3-3M0 10L10 0M7 13L13 7" fill="none" stroke="' +
        fill +
        '" stroke-width="1.2"/>',
    ];
  if (shape === 'spray')
    return [
      41,
      [
        [1, 3, 1.4],
        [9, 28, 1],
        [19, 14, 2.2],
        [34, 6, 0.7],
        [37, 31, 1.7],
        [27, 24, 0.9],
        [15, 33, 0.7],
        [34, 18, 0.6],
      ]
        .map(
          ([x, y, r]) =>
            `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`,
        )
        .join(''),
    ];
  if (shape === 'dither') {
    const light = (/^#[a-f0-9]{6}$/i.test(fill) ? fill : '#f6f7f0')
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16));
    const tones = [0, 1, 2, 3].map(
      (i) =>
        '#' +
        light
          .map((c) =>
            Math.round(18 + ((c - 18) * i) / 3)
              .toString(16)
              .padStart(2, '0'),
          )
          .join(''),
    );
    const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
    const pixels = Array.from({ length: 64 }, (_, i) => {
      const x = i % 8,
        y = Math.floor(i / 8),
        light = (x + y) / 14;
      const tone = Math.min(
        3,
        Math.floor(light * 3 + (bayer[(y % 4) * 4 + (x % 4)] + 0.5) / 16),
      );
      return (
        '<rect x="' +
        x * 3 +
        '" y="' +
        y * 3 +
        '" width="3" height="3" fill="' +
        tones[tone] +
        '"/>'
      );
    }).join('');
    return [24, pixels];
  }
  return null;
}
function geometry(o) {
  const { w, h } = o;
  const glyph = Object.hasOwn(vectorGlyphs, o.shape)
    ? vectorGlyphs[o.shape]
    : '';
  if (glyph)
    return (
      '<svg width="' +
      w +
      '" height="' +
      h +
      '" viewBox="0 0 24 24" preserveAspectRatio="none" aria-hidden="true">' +
      glyph +
      '</svg>'
    );
  const a = (x, y) => x * w + ',' + y * h;
  if (['circle', 'ellipse'].includes(o.mask === 'circle' ? o.mask : o.shape))
    return `<ellipse cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}"/>`;
  if (o.mask === 'arch')
    return `<path d="M0 ${h}V${h * 0.45}Q0 0 ${w / 2} 0Q${w} 0 ${w} ${h * 0.45}V${h}Z"/>`;
  const shapes = {
    triangle: [
      [0.5, 0],
      [1, 1],
      [0, 1],
    ],
    diamond: [
      [0.5, 0],
      [1, 0.5],
      [0.5, 1],
      [0, 0.5],
    ],
    hexagon: [
      [0.2, 0],
      [0.8, 0],
      [1, 0.5],
      [0.8, 1],
      [0.2, 1],
      [0, 0.5],
    ],
    arrow: [
      [0, 0.34],
      [0.63, 0.34],
      [0.63, 0],
      [1, 0.5],
      [0.63, 1],
      [0.63, 0.66],
      [0, 0.66],
    ],
    star: Array.from({ length: 10 }, (_, i) => [
      0.5 + (i % 2 ? 0.23 : 0.5) * Math.sin((i * Math.PI) / 5),
      0.5 - (i % 2 ? 0.23 : 0.5) * Math.cos((i * Math.PI) / 5),
    ]),
  };
  const points = shapes[o.mask] || shapes[o.shape];
  if (points)
    return `<polygon points="${points.map((v) => a(...v)).join(' ')}"/>`;
  if (o.shape === 'line')
    return `<line x1="0" x2="${w}" y1="${h / 2}" y2="${h / 2}"/>`;
  return `<rect width="${w}" height="${h}" rx="${o.mask === 'rounded' ? Math.min(15, o.h / 4) : o.radius}"/>`;
}
export function svg(
  d,
  {
    edit = false,
    mark = true,
    prefix = 'scene',
    links = !edit,
    sample = false,
    only = '',
    selection,
    zoom = 1,
  } = {},
) {
  const defs = [],
    nodes = [];
  const bg = paint(d.gradient, prefix + 'bg', defs, d.bg);
  if (!only && !d.transparent)
    nodes.push(`<rect width="${d.width}" height="${d.height}" fill="${bg}"/>`);
  d.objects.forEach((o, index) => {
    if (!o.visible || (only && only !== o.id)) return;
    const { type, w, h } = o,
      id = prefix + 'l' + index,
      fill = paint(o.gradient, id + 'grad', defs, o.fill),
      geo = geometry(o);
    let inside = '';
    if (type === 'text' || type === 'social') {
      const value = textOf(d, o, edit || sample);
      const x = { left: 0, center: w / 2, right: w }[o.align];
      const fitted = fitText(value, o),
        baseline = fitted.size * 0.9;
      const content = lines(value, fitted)
        .map(
          (line, i) =>
            `<tspan x="${x}" y="${baseline + i * fitted.size * o.lineHeight}">${esc(line)}</tspan>`,
        )
        .join('');
      defs.push(
        `<clipPath id="${id}text"><rect width="${w}" height="${h}"/></clipPath>`,
      );
      const decor = [
        o.underline ? 'underline' : '',
        o.strike ? 'line-through' : '',
      ]
        .filter(Boolean)
        .join(' ');
      inside = `<text clip-path="url(#${id}text)" fill="${fill}" font-family="${esc(o.font)}" font-size="${fitted.size}" font-weight="${o.weight}" font-style="${o.italic ? 'italic' : 'normal'}" letter-spacing="${o.spacing}" text-anchor="${{ left: 'start', center: 'middle', right: 'end' }[o.align]}" text-decoration="${decor}" xml:space="preserve">${content}</text>`;
    } else if (type === 'image') {
      const data = d.assets[o.asset]?.data;
      const imageW = w * o.cropZoom,
        imageH = h * o.cropZoom;
      const x = ((w - imageW) * o.cropX) / 100,
        y = ((h - imageH) * o.cropY) / 100;
      defs.push(`<clipPath id="${id}mask">${geo}</clipPath>`);
      if (
        o.brightness !== 100 ||
        o.contrast !== 100 ||
        o.saturate !== 100 ||
        o.blur ||
        o.grayscale ||
        o.sepia
      ) {
        const slope = ((o.brightness / 100) * o.contrast) / 100,
          intercept = 0.5 - o.contrast / 200;
        defs.push(
          `<filter id="${id}filter"><feColorMatrix type="saturate" values="${(o.saturate / 100) * (1 - o.grayscale / 100)}"/><feComponentTransfer>${['R', 'G', 'B'].map((c) => `<feFunc${c} type="linear" slope="${slope}" intercept="${intercept}"/>`).join('')}</feComponentTransfer>${o.sepia ? `<feColorMatrix values="${[0.393, 0.769, 0.189, 0, 0, 0.349, 0.686, 0.168, 0, 0, 0.272, 0.534, 0.131, 0, 0, 0, 0, 0, 1, 0].map((n, i) => (n * o.sepia) / 100 + ([0, 6, 12, 18].includes(i) ? 1 - o.sepia / 100 : 0)).join(' ')}"/>` : ''}<feGaussianBlur stdDeviation="${o.blur}"/></filter>`,
        );
      }
      const filter =
        o.brightness !== 100 ||
        o.contrast !== 100 ||
        o.saturate !== 100 ||
        o.blur ||
        o.grayscale ||
        o.sepia
          ? `filter="url(#${id}filter)"`
          : '';
      if (data)
        inside = `<g clip-path="url(#${id}mask)"><image href="${data}" x="${x}" y="${y}" width="${imageW}" height="${imageH}" preserveAspectRatio="${o.fit === 'stretch' ? 'none' : (o.cropX < 34 ? 'xMin' : o.cropX > 66 ? 'xMax' : 'xMid') + (o.cropY < 34 ? 'YMin' : o.cropY > 66 ? 'YMax' : 'YMid') + ' ' + (o.fit === 'cover' ? 'slice' : 'meet')}" ${filter} ${o.flip ? `transform="translate(${w} 0) scale(-1 1)"` : ''}/></g><g fill="none" stroke="${o.stroke}" stroke-width="${o.strokeWidth}">${geo}</g>`;
      else if (edit)
        inside = `<g fill="${fill}" stroke="#8090ab" stroke-dasharray="3 3">${geo}</g><text x="${w / 2}" y="${h / 2 + 4}" text-anchor="middle" fill="#50617b" font-family="Arial" font-size="${w < 100 ? 9 : 11}">${esc(o.name)}</text>`;
    } else {
      const tile = patternInk(o.shape, fill);
      if (tile) {
        defs.push(
          `<pattern id="${id}pattern" width="${tile[0]}" height="${tile[0]}" patternUnits="userSpaceOnUse">${tile[1]}</pattern>`,
        );
        inside = `<rect width="${w}" height="${h}" fill="url(#${id}pattern)"/>`;
      } else
        inside = `<g fill="${o.shape === 'outline' ? 'none' : fill}" stroke="${o.shape === 'line' ? fill : o.stroke}" stroke-width="${o.shape === 'line' ? Math.max(o.strokeWidth, 2) : o.strokeWidth}">${geo}</g>`;
    }
    if (o.shadow) {
      defs.push(
        `<filter id="${id}shadow" x="-60%" y="-60%" width="220%" height="220%"><feDropShadow dx="0" dy="${o.shadow / 2}" stdDeviation="${o.shadow / 2}" flood-opacity=".3"/></filter>`,
      );
      inside = `<g filter="url(#${id}shadow)">${inside}</g>`;
    }
    const href = links ? linkOf(d, o) : '';
    const content = href
      ? `<a href="${esc(href)}"><title>${esc(o.name)}</title>${inside || `<rect width="${w}" height="${h}" fill="transparent"/>`}</a>`
      : inside;
    const selected = edit && selection?.has(o.id),
      size = 8 / zoom;
    const handles = selected
      ? `<rect width="${w}" height="${h}" fill="none" stroke="#164dff" stroke-width="${1.4 / zoom}" pointer-events="none"/>${!o.locked ? `<line x1="${w / 2}" x2="${w / 2}" y1="0" y2="${-18 / zoom}" stroke="#164dff"/><circle data-handle="rotate" cx="${w / 2}" cy="${-18 / zoom}" r="${size / 2}" fill="white" stroke="#164dff"/><rect data-handle="resize" x="${w - size / 2}" y="${h - size / 2}" width="${size}" height="${size}" fill="white" stroke="#164dff"/>` : ''}`
      : '';
    nodes.push(
      `<g ${edit ? `data-object="${o.id}" role="button" tabindex="0" aria-label="${esc(o.name)}"` : ''} transform="translate(${o.x} ${o.y}) rotate(${o.rotation} ${w / 2} ${h / 2})"><g opacity="${o.opacity}">${content}</g>${edit ? `<rect data-hit width="${w}" height="${h}" fill="transparent"/>` : ''}${handles}</g>`,
    );
  });
  if (mark)
    nodes.push(
      `<a href="https://titanbyte.co.za/"><rect y="${d.height}" width="${d.width}" height="${markHeight}" fill="white"/><g transform="translate(6 ${d.height}) scale(${Math.min(1, (d.width - 12) / 343)} 1)"><text x="0" y="17" fill="#35383f" font-family="Arial" font-size="10">${markBefore}</text><image x="145" y="2" width="90" height="22" preserveAspectRatio="xMidYMid meet" href="${logoData}"/><text x="239" y="17" fill="#35383f" font-family="Arial" font-size="10">${markAfter}</text></g></a>`,
    );
  const total = d.height + (mark ? markHeight : 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${d.width}" height="${total}" viewBox="0 0 ${d.width} ${total}"><defs>${defs.join('')}<clipPath id="${prefix}bounds"><rect width="${d.width}" height="${d.height}"/></clipPath></defs><g clip-path="url(#${prefix}bounds)">${nodes.slice(0, mark ? -1 : undefined).join('')}</g>${mark ? nodes.at(-1) : ''}</svg>`;
}
