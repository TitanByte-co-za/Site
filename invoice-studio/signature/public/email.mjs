import { markHtml, markPlain } from './branding.mjs';
import { assetURL, esc, linkOf, textOf } from './model.mjs';
import { themedTable } from './email-theme.mjs';
export function compile(
  d,
  {
    hybrid = '',
    mobile = false,
    layout = d.theme ? 'themed' : 'universal',
    branded = true,
  } = {},
) {
  const width = Math.min(d.width, mobile ? 360 : 650);
  const rows = [],
    plain = [],
    warnings = [];
  const banner = assetURL(hybrid);
  if (banner)
    rows.push(
      `<tr><td style="padding:0 0 9px"><img src="${esc(banner)}" width="${width}" height="${Math.round((width * d.height) / d.width)}" alt="Signature artwork" style="display:block;max-width:100%;height:auto;border:0"></td></tr>`,
    );
  const items = d.objects
    .filter((o) => o.visible && o.opacity > 0)
    .sort((a, b) => Math.round(a.y / 12) - Math.round(b.y / 12) || a.x - b.x);
  for (const o of items) {
    const text = textOf(d, o, false);
    const href = linkOf(d, o);
    if (o.link && !href)
      warnings.push(o.name + ': unsafe or invalid link omitted.');
    if (o.field && !text && !d.hidden.includes(o.field))
      warnings.push(o.name + ': empty field omitted.');
    let content = '',
      fallback = text || o.alt || o.name;
    if (o.type === 'image') {
      const asset = d.assets[o.asset],
        u = assetURL(asset?.url);
      if (u) {
        const w = Math.round(Math.min(o.w, width)),
          h = Math.round((o.h * w) / o.w);
        content = `<img src="${esc(u)}" alt="${esc(o.alt || o.name)}" width="${w}" height="${h}" style="display:block;max-width:100%;height:auto;border:0">`;
        if (
          o.mask !== 'rectangle' ||
          o.cropZoom !== 1 ||
          o.rotation ||
          o.flip ||
          o.blur ||
          o.brightness !== 100 ||
          o.contrast !== 100 ||
          o.saturate !== 100 ||
          o.grayscale ||
          o.sepia
        )
          warnings.push(
            o.name +
              ': use a hosted, preprocessed image to preserve this crop or effect.',
          );
      } else if (asset)
        warnings.push(
          o.name +
            ': add a public HTTPS image URL or it will be omitted from email.',
        );
      if (!content && href) content = esc(fallback);
    } else if (o.type === 'shape') {
      if (href) content = esc(fallback);
    } else if (text) content = esc(text).replace(/\r?\n/g, '<br>');
    if (!content) continue;
    const size = Math.max(11, Math.min(o.size || 13, 30));
    const style = `font-family:${['Georgia', 'Times New Roman', 'Courier New', 'Verdana', 'Tahoma'].includes(o.font) ? o.font : 'Arial'},sans-serif;font-size:${size}px;font-weight:${o.weight};line-height:1.25;color:#172133;overflow-wrap:anywhere;`;
    rows.push(
      `<tr><td style="padding:2px 0;${style}">${href ? `<a href="${esc(href)}" style="color:#1640b2;text-decoration:underline">${content}</a>` : content}</td></tr>`,
    );
    plain.push(fallback + (href && href !== fallback ? ' · ' + href : ''));
  }
  const footer = branded
    ? '<tr><td style="background:#fff;padding:9px 0 0">' +
      markHtml +
      '</td></tr>'
    : '';
  rows.push(footer);
  const useTheme = Boolean(d.theme && !banner && layout === 'themed');
  const body = useTheme
    ? themedTable(d, width, footer)
    : `<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="${width}" style="border-collapse:collapse;width:100%;max-width:${width}px;background-color:#ffffff">${rows.join('')}</table>`;
  if (body.length > 10000)
    warnings.push(
      'This HTML exceeds 10,000 characters. Gmail applies its own counting rules after paste.',
    );
  if (d.width > 650) warnings.push('The original canvas is wider than 650 px.');
  if (useTheme)
    warnings.push(
      'Themed HTML keeps live text placement, typography and links. Decorative vectors, highlights and images are available in visual exports. Email clients may adjust spacing or fonts.',
    );
  else if (
    d.gradient ||
    items.some(
      (o) => o.gradient || o.rotation || o.shadow || o.type === 'shape',
    )
  )
    warnings.push(
      'Email-safe layout converts custom geometry and decorative effects. Use a hosted artwork banner for a closer visual match.',
    );
  return {
    body,
    html:
      '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Email signature</title><body>' +
      body +
      '</body></html>',
    plain: [...plain, ...(branded ? [markPlain] : [])].join('\n'),
    warnings: [...new Set(warnings)],
  };
}
