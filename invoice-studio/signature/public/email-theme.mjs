import { color, esc, linkOf, textOf } from './model.mjs';

const num = (value, min, max, fallback) =>
  Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : fallback;
const luminance = (hex) => {
  const channels = hex
    .slice(1)
    .match(/../g)
    .map((x) => parseInt(x, 16) / 255);
  const [r, g, b] = channels.map((x) =>
    x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4,
  );
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
function mix(a, b, ratio) {
  const rgb = (hex) =>
    hex
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16));
  const other = rgb(b);
  return (
    '#' +
    rgb(a)
      .map((c, i) =>
        Math.round(c + (other[i] - c) * ratio)
          .toString(16)
          .padStart(2, '0'),
      )
      .join('')
  );
}

function solidAt(d, x, y, minWidth, bg) {
  for (const o of d.objects) {
    if (
      !o.visible ||
      o.type !== 'shape' ||
      o.shape !== 'rectangle' ||
      o.rotation ||
      o.w < minWidth ||
      o.h < 10 ||
      o.opacity <= 0
    )
      continue;
    if (x < o.x || x > o.x + o.w || y < o.y || y > o.y + o.h) continue;
    const fill = color(o.gradient?.stops[0]?.color || o.fill, bg);
    bg = mix(bg, fill, num(o.opacity, 0, 1, 1));
  }
  return bg;
}

function contrastColor(ink, bg) {
  const a = luminance(ink),
    b = luminance(bg);
  if ((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05) >= 4.5) return ink;
  return b > 0.179 ? '#000000' : '#ffffff';
}
const fontFamily = {
  Arial: 'Arial, sans-serif',
  Georgia: 'Georgia, serif',
  'Times New Roman': 'Times New Roman, serif',
  'Courier New': 'Courier New, monospace',
  Impact: 'Impact, Arial, sans-serif',
  Verdana: 'Verdana, sans-serif',
  'Trebuchet MS': 'Trebuchet MS, Arial, sans-serif',
  Tahoma: 'Tahoma, Arial, sans-serif',
  'Segoe UI': 'Segoe UI, Arial, sans-serif',
  'Palatino Linotype': 'Palatino Linotype, Georgia, serif',
};

function cellStyle(o, scale, bg) {
  const ink = contrastColor(color(o.fill, '#172133'), bg);
  const size = Math.round(num(o.size, 8, 110, 13) * scale);
  const spacing = num(o.spacing, -4, 20, 0) * scale;
  const align = ['left', 'center', 'right'].includes(o.align)
    ? o.align
    : 'left';
  const style =
    'font-family:' +
    (Object.hasOwn(fontFamily, o.font)
      ? fontFamily[o.font]
      : fontFamily.Arial) +
    ';font-weight:' +
    num(o.weight, 100, 900, 400) +
    ';font-size:' +
    size +
    'px;line-height:1.15' +
    ';letter-spacing:' +
    spacing.toFixed(2) +
    'px;text-align:' +
    align +
    ';font-style:' +
    (o.italic ? 'italic' : 'normal') +
    ';color:' +
    ink +
    ';overflow-wrap:anywhere';
  return { ink, style };
}

function rowCells(items, width, scale, bg) {
  const cells = [];
  let left = 0;
  const spacer = (w) =>
    '<td aria-hidden="true" width="' +
    w +
    '" style="width:' +
    w +
    'px;font-size:0;line-height:0">&#160;</td>';
  const ordered = [...items].sort((a, b) => a.o.x - b.o.x);
  for (let i = 0; i < ordered.length; i++) {
    const { o, text, href } = ordered[i];
    const x = Math.min(width - 1, Math.max(left, Math.round(o.x * scale)));
    if (x > left) cells.push(spacer(x - left));
    const next = ordered[i + 1];
    const usable = next
      ? Math.max(x + 1, Math.min(width, Math.round(next.o.x * scale) - 6))
      : width;
    const w = Math.max(1, Math.min(usable - x, Math.round(o.w * scale)));
    const { ink, style } = cellStyle(o, scale, bg);
    const content = esc(text).replace(/\r?\n/g, '<br>');
    cells.push(
      '<td width="' +
        w +
        '" valign="top" style="width:' +
        w +
        'px;vertical-align:top;word-break:break-word;' +
        style +
        '">' +
        (href
          ? '<a href="' +
            esc(href) +
            '" style="color:' +
            ink +
            ';text-decoration:underline">' +
            content +
            '</a>'
          : content) +
        '</td>',
    );
    left = x + w;
  }
  if (left < width) cells.push(spacer(width - left));
  return cells.join('');
}

function rowsFor(items, width, scale, bg, height, rowFill = () => bg) {
  const rows = [];
  for (const x of items) {
    const last = rows.at(-1);
    if (last && x.o.y - last.y <= 5) last.items.push(x);
    else rows.push({ y: x.o.y, items: [x] });
  }
  const spacer = (h) =>
    h > 0
      ? '<tr><td bgcolor="' +
        rowFill(1) +
        '" height="' +
        h +
        '" style="height:' +
        h +
        'px;font-size:0;line-height:0">&#160;</td></tr>'
      : '';
  let content = spacer(rows.length ? Math.round(rows[0].y * scale) : 0);
  rows.forEach(({ y, items }, i) => {
    const next = rows[i + 1]?.y ?? height;
    const rowHeight = Math.max(1, Math.round((next - y) * scale));
    const fill = rowFill(y + 3);
    content +=
      '<tr><td bgcolor="' +
      fill +
      '" height="' +
      rowHeight +
      '" valign="top" style="height:' +
      rowHeight +
      'px;vertical-align:top">' +
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="' +
      width +
      '" style="table-layout:fixed;width:100%"><tr>' +
      rowCells(items, width, scale, fill) +
      '</tr></table></td></tr>';
  });
  return content;
}

function splitColumn(items) {
  const order = [...items].sort((a, b) => a.o.x - b.o.x);
  let end = 0,
    best = null;
  order.forEach(({ o }, i) => {
    const gap = o.x - end;
    if (i >= 2 && order.length - i >= 2 && gap >= 14 && gap > (best?.gap ?? 0))
      best = { gap, cut: Math.round(end + gap / 2) };
    end = Math.max(end, o.x + o.w);
  });
  return best?.cut;
}

export function themedTable(d, width, footer) {
  const scale = width / d.width,
    bg = color(d.bg, '#ffffff');
  const items = d.objects
    .filter(
      (o) =>
        o.visible &&
        o.opacity > 0 &&
        ['text', 'social'].includes(o.type) &&
        o.x >= 0 &&
        o.x < d.width &&
        o.y >= 0 &&
        o.y < d.height,
    )
    .map((o) => ({ o, text: textOf(d, o, false), href: linkOf(d, o) }))
    .filter((x) => x.text)
    .sort((a, b) => a.o.y - b.o.y);
  const split = splitColumn(items);
  let content;
  if (split) {
    const leftWidth = Math.round(split * scale);
    const part = (items, w, offset) => {
      const o = items[0].o;
      const fill = solidAt(
        d,
        offset + o.x + o.w / 2,
        o.y + 3,
        (w * 0.52) / scale,
        bg,
      );
      return (
        '<td bgcolor="' +
        fill +
        '" width="' +
        w +
        '" valign="top" style="width:' +
        w +
        'px;vertical-align:top">' +
        '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="' +
        w +
        '" style="table-layout:fixed;width:100%">' +
        rowsFor(items, w, scale, fill, d.height) +
        '</table></td>'
      );
    };
    const right = items
      .filter(({ o }) => o.x >= split)
      .map((item) => ({ ...item, o: { ...item.o, x: item.o.x - split } }));
    content =
      '<tr><td><table role="presentation" cellpadding="0" cellspacing="0" border="0" width="' +
      width +
      '" style="table-layout:fixed;width:100%"><tr>' +
      part(
        items.filter(({ o }) => o.x < split),
        leftWidth,
        0,
      ) +
      part(right, width - leftWidth, split) +
      '</tr></table></td></tr>';
  } else
    content = rowsFor(items, width, scale, bg, d.height, (y) =>
      solidAt(d, d.width / 2, y, d.width * 0.72, bg),
    );
  content += footer;
  return (
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="' +
    width +
    '" bgcolor="' +
    bg +
    '" style="border-collapse:collapse;width:100%;max-width:' +
    width +
    'px;background-color:' +
    bg +
    '">' +
    content +
    '</table>'
  );
}
