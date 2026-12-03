import { blank, layer, fields } from './model.mjs';
import { editorialCatalogue, editorialTemplate } from './editorial.mjs';
import { themeCatalogue, themeTemplate } from './themes.mjs';
export const families =
  'Corporate Executive,Enterprise Technology,Minimalist,Swiss Editorial,Luxury,Fashion Editorial,Creative Agency,Software Engineering,Artificial Intelligence,Cybersecurity,FinTech,Banking,Accounting,Legal Professional,Medical Professional,Real Estate,Architecture,Construction,Industrial,Hospitality,Restaurant,Fitness,Wellness,Education,Photography,Personal Branding,Content Creator,Influencer,Gaming and Streaming,Music and Entertainment,Consultancy,Startup,Marketing,Recruitment,Sales Professional,E-commerce,Monochromatic,Typography First,Geometric Abstract,Futuristic Experimental'.split(
    ',',
  );
export const structures = [
  'Left portrait',
  'Right portrait',
  'Central portrait',
  'Wide banner',
  'Brand strip',
  'Split colour',
  'Modular',
  'Type led',
  'Logo led',
  'Asymmetrical',
];
const treatments = [
  'Compact',
  'Spacious',
  'Column',
  'Offset',
  'Stacked',
  'Ledger',
];
const colors = [
  '#164dff',
  '#00645d',
  '#7a2f40',
  '#713c15',
  '#573881',
  '#00638e',
  '#244436',
  '#202637',
  '#982a44',
  '#343679',
  '#793900',
  '#185446',
  '#494b13',
];
export const baseCatalogue = families.flatMap((family, f) =>
  structures.flatMap((layout, l) =>
    treatments.map((variation, v) => ({
      id: 'TB-' + String(f * 60 + l * 6 + v + 1).padStart(4, '0'),
      family,
      layout,
      variation,
      f,
      l,
      v,
      dark: (f + l) % 5 === 1,
      image: ![4, 5, 7].includes(l),
    })),
  ),
);
export const studioCatalogue = [...themeCatalogue, ...editorialCatalogue];
export const catalogue = [...studioCatalogue, ...baseCatalogue];
export { editorialCatalogue };
export function template(meta, source = blank()) {
  if (meta.theme) return themeTemplate(meta, source);
  if (meta.editorial) return editorialTemplate(meta, source);
  const { f, l, v, dark } = meta;
  const d = {
    ...blank(),
    info: { ...source.info },
    hidden: [...source.hidden],
    assets: { ...source.assets },
    title: source.title,
    width: 600,
    height: 220 + [0, 16, 30, 8, 22, 38][v] + (l === 3 ? 48 : 0),
  };
  const h = d.height,
    a = colors[(f * 3 + l) % colors.length],
    ink = dark ? '#ffffff' : '#11151e',
    muted = dark ? '#d2d9e8' : '#425166';
  d.bg = dark ? '#141a28' : f % 4 === 1 ? '#f4f1ea' : '#ffffff';
  const shape = (name, x, y, w, h, fill, extra = {}) =>
    layer('shape', { name, x, y, w, h, fill, ...extra });
  const img = (name, x, y, w, h, mask) =>
    layer('image', {
      name,
      x,
      y,
      w,
      h,
      fill: dark ? '#303a50' : '#e7edf8',
      mask,
      alt: name,
      asset:
        Object.keys(d.assets).find((id) => d.assets[id].name === name) || '',
    });
  const left = [151, 22, 89, 21, 57, 24, 164, 24, 139, 135][l];
  const option = [0, 8, 1, 13, 4, 7][v],
    inset = (f % 5) * 2;
  const start = left + option + inset,
    end = [578, 410, 307, 578, 575, 576, 576, 576, 575, 574][l];
  const y = (l === 3 ? 112 : l === 2 ? 46 : 24) + [0, 9, 3, 14, 6, 5][v];
  const frameW = 92 + (f % 5) * 4 + [0, 4, 9, 1, 10, 6][v];
  if (l === 0)
    d.objects.push(
      img(
        'Upload your photo',
        22,
        30 + inset,
        frameW,
        h - 60 - inset,
        ['rounded', 'circle', 'arch', 'hexagon'][f % 4],
      ),
    );
  if (l === 1)
    d.objects.push(
      img(
        'Upload your photo',
        440 - inset,
        25 + option,
        132 + inset,
        h - 53 - option,
        ['rectangle', 'circle', 'arch'][f % 3],
      ),
    );
  if (l === 2)
    d.objects.push(
      img(
        'Upload your photo',
        330 - inset,
        46 + option,
        97 + inset,
        h - 92 - option,
        'arch',
      ),
    );
  if (l === 3)
    d.objects.push(
      img('Upload your banner', 14, 12, 572, 88 + v * 2, 'rounded'),
    );
  if (l === 4) d.objects.push(shape('Brand strip', 0, 0, 32 + v * 2, h, a));
  if (l === 5)
    d.objects.push(
      shape('Colour block', 393 + v * 6, 0, 207 - v * 6, h, a, {
        opacity: 0.16,
      }),
    );
  if (l === 6)
    d.objects.push(
      shape('Brand tile', 14, 14, 125, h - 28, a, {
        radius: 10 + (f % 5),
        gradient: {
          type: 'linear',
          angle: 120,
          x: 50,
          y: 50,
          stops: [
            { at: 0, color: a, opacity: 1 },
            { at: 100, color: '#164dff', opacity: 0.78 },
          ],
        },
      }),
      img('Upload your logo', 29, 28 + option, 95, 67, 'rounded'),
    );
  if (l === 7) d.objects.push(shape('Editorial rule', 23, 12, 553, 3, a));
  if (l === 8)
    d.objects.push(
      img('Upload your logo', 20, 30 + option, 98, 70, 'rectangle'),
    );
  if (l === 9)
    d.objects.push(
      shape('Accent geometry', 12, 36, 113, h - 63, a, {
        shape: f % 2 ? 'triangle' : 'diamond',
        opacity: 0.32,
      }),
      img(
        'Upload your photo',
        21,
        43 + option,
        89,
        h - 91 - option,
        f % 2 ? 'arch' : 'rounded',
      ),
    );
  if (l === 2)
    d.objects.push(shape('Split rule', 313 - inset, 28, 2, h - 56, a));
  const font = [
    'Arial',
    'Georgia',
    'Verdana',
    'Trebuchet MS',
    'Palatino Linotype',
    'Times New Roman',
    'Tahoma',
    'Segoe UI',
  ][f % 8];
  const section = (key, x, sy, w, height, extra = {}) =>
    layer('text', {
      name: fields[key],
      field: key,
      x,
      y: sy,
      w,
      h: height,
      fill: ink,
      font: 'Arial',
      size: 13,
      ...extra,
    });
  const width = end - start;
  const nameSize = [27, 34, 30, 38, 33, 29][v] + (f % 3);
  d.objects.push(
    section('name', start, y, width, 48, {
      size: nameSize,
      weight: [700, 800, 600][f % 3],
      font,
      spacing: [0, -0.8, -0.35, 1][f % 4],
    }),
  );
  d.objects.push(
    section('role', start, y + 49, width, 21, {
      size: 14,
      fill: muted,
      weight: 600,
    }),
  );
  d.objects.push(
    section('company', start, y + 71, width, 19, { size: 13, fill: ink }),
  );
  const bottom = y + 98;
  const keys = [
    ['email', 'phone', 'website'],
    ['website', 'email', 'phone'],
    ['phone', 'email', 'website'],
    ['email', 'website', 'phone'],
    ['phone', 'website', 'email'],
  ][Math.floor(f / 8)];
  if ([1, 3, 5].includes(v) && width > 200) {
    const half = Math.floor((width - 8) / 2);
    keys.forEach((k, i) =>
      d.objects.push(
        section(
          k,
          start + (i % 2) * (half + 8),
          bottom + 20 * Math.floor(i / 2),
          half,
          19,
          { fill: ink, size: 12 },
        ),
      ),
    );
  } else
    keys.forEach((k, i) =>
      d.objects.push(
        section(k, start, bottom + 18 * i, width, 18, { fill: ink, size: 12 }),
      ),
    );
  if (l === 2)
    d.objects.push(
      section('tagline', 446, 75, 131, 90, { size: 15, font, italic: true }),
    );
  const motif = ['line', 'dots', 'ellipse', 'grid', 'diamond'][
    Math.floor(f / 8)
  ];
  const shapeW = motif === 'line' || motif === 'grid' ? 38 : 16;
  const markerX =
    l === 1 || l === 2
      ? end - shapeW - 6
      : Math.min(end - shapeW, d.width - shapeW - 13);
  d.objects.push(
    shape('Family mark', markerX, h - 20, shapeW, 9, a, {
      shape: motif,
      opacity: dark ? 0.85 : 0.74,
    }),
  );
  return d;
}
