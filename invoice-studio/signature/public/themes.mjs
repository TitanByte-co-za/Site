import { blank, fields, layer } from './model.mjs';
import { requestedEditions } from './theme-editions.mjs';

const groups = {
  'Type & Grid': [
    [
      'swiss',
      'Swiss Brutalism',
      'Red Index',
      'Type led',
      'Swiss Editorial',
      '#efede8',
      '#171716',
      '#ce231a',
      '#b8b4ab',
    ],
    [
      'minimal',
      'Minimalism',
      'Quiet Line',
      'Type led',
      'Minimalist',
      '#ffffff',
      '#252525',
      '#34433d',
      '#deded9',
    ],
    [
      'bauhaus',
      'Bauhaus',
      'Primary Forms',
      'Asymmetrical',
      'Architecture',
      '#efe9dc',
      '#202020',
      '#c33220',
      '#234f79',
    ],
    [
      'corporate',
      'Corporate Modern',
      'Northbound',
      'Modular',
      'Corporate Executive',
      '#ecf0ee',
      '#142a26',
      '#126453',
      '#c4d7cc',
    ],
    [
      'mono',
      'Monochrome',
      'Positive / Negative',
      'Split colour',
      'Monochromatic',
      '#e8e8e6',
      '#1d1d1e',
      '#303030',
      '#9b9b9d',
    ],
    [
      'blueprint',
      'Technical Blueprint',
      'Datum',
      'Modular',
      'Architecture',
      '#132c54',
      '#f0f6ff',
      '#88d8ff',
      '#2a5083',
    ],
    [
      'architectural',
      'Architectural Modernism',
      'Elevation',
      'Modular',
      'Architecture',
      '#e6e3db',
      '#242827',
      '#aa4734',
      '#c4beb2',
    ],
  ],
  'Street & Print': [
    [
      'graffiti',
      'Graffiti',
      'Wall Run',
      'Asymmetrical',
      'Creative Agency',
      '#211a27',
      '#f8f0e6',
      '#f7e83d',
      '#fa467d',
    ],
    [
      'punk',
      'Punk Xerox',
      'Cut & Paste',
      'Asymmetrical',
      'Music and Entertainment',
      '#e6e0d7',
      '#1a1317',
      '#ac1424',
      '#736763',
    ],
    [
      'riso',
      'Risograph',
      'Overprint',
      'Split colour',
      'Creative Agency',
      '#f6ebdb',
      '#342a37',
      '#d0495b',
      '#6150a3',
    ],
    [
      'psychedelic',
      'Psychedelic',
      'Afterimage',
      'Modular',
      'Music and Entertainment',
      '#2d1945',
      '#fff0e0',
      '#ff915b',
      '#d36fe5',
    ],
    [
      'memphis',
      'Memphis',
      'Squiggle Club',
      'Asymmetrical',
      'Creative Agency',
      '#f7dde3',
      '#251e40',
      '#533495',
      '#0c735b',
    ],
    [
      'sports',
      'Sports Editorial',
      'Split Time',
      'Brand strip',
      'Fitness',
      '#d7ee43',
      '#171a17',
      '#252a1d',
      '#afc831',
    ],
    [
      'neo',
      'Neobrutalism',
      'Open Tab',
      'Modular',
      'Startup',
      '#f7eaf5',
      '#212019',
      '#917ee3',
      '#f9cd61',
    ],
  ],
  'Digital & Future': [
    [
      'dither',
      '2-Bit Dither',
      'Signal/04',
      'Asymmetrical',
      'Software Engineering',
      '#151815',
      '#f6f7f0',
      '#a3b193',
      '#4c5547',
    ],
    [
      'surreal',
      'AI Surrealism',
      'Mirage Ring',
      'Asymmetrical',
      'Futuristic Experimental',
      '#191127',
      '#fff1ff',
      '#e186dd',
      '#745fff',
    ],
    [
      'glass',
      'Glassmorphism',
      'Refraction',
      'Modular',
      'Enterprise Technology',
      '#152442',
      '#f6fbff',
      '#9be6f7',
      '#c38df0',
    ],
    [
      'terminal',
      'Terminal',
      'Command Line',
      'Type led',
      'Software Engineering',
      '#121812',
      '#d4ffd3',
      '#93ef9e',
      '#47754a',
    ],
    [
      'cyber',
      'Cyberpunk',
      'Voltage',
      'Asymmetrical',
      'Cybersecurity',
      '#211329',
      '#ffe8f4',
      '#f56b9b',
      '#68e6f6',
    ],
    [
      'y2k',
      'Y2K Chrome',
      'Chrome Pop',
      'Modular',
      'Content Creator',
      '#d1edfb',
      '#142c53',
      '#833792',
      '#5aacdf',
    ],
    [
      'holo',
      'Holographic',
      'Prism Shift',
      'Modular',
      'Futuristic Experimental',
      '#22203b',
      '#f9f0ff',
      '#ff94c9',
      '#81e2ce',
    ],
    [
      'soft',
      'Neumorphism',
      'Soft Press',
      'Modular',
      'Enterprise Technology',
      '#e2e8f0',
      '#243656',
      '#3c6091',
      '#f7f9ff',
    ],
  ],
  'Editorial & Heritage': [
    [
      'luxury',
      'Editorial Luxury',
      'The Imprint',
      'Type led',
      'Luxury',
      '#f3ece0',
      '#2a201d',
      '#6f3f38',
      '#c5af9a',
    ],
    [
      'deco',
      'Art Deco',
      'Gilt Frame',
      'Modular',
      'Luxury',
      '#202e29',
      '#fff2dc',
      '#d8bb78',
      '#687d6b',
    ],
    [
      'nouveau',
      'Art Nouveau',
      'Belle Ligne',
      'Asymmetrical',
      'Fashion Editorial',
      '#ebeddd',
      '#282f22',
      '#687a44',
      '#b4b98e',
    ],
    [
      'wabi',
      'Japanese Minimalism',
      'Still Interval',
      'Type led',
      'Wellness',
      '#eeebe1',
      '#292a22',
      '#827f57',
      '#b7b19f',
    ],
    [
      'midcentury',
      'Mid-century Modern',
      'Sunroom',
      'Split colour',
      'Architecture',
      '#f5ead7',
      '#29241e',
      '#9d4434',
      '#526348',
    ],
    [
      'vintage',
      'Vintage Letterpress',
      'Postmark',
      'Modular',
      'Photography',
      '#f2e7c9',
      '#38291e',
      '#853b29',
      '#ad8157',
    ],
    [
      'type',
      'Typography Maximalism',
      'Full Volume',
      'Type led',
      'Typography First',
      '#32256d',
      '#fff1e2',
      '#ffba45',
      '#e18897',
    ],
    [
      'organic',
      'Organic Editorial',
      'Field Notes',
      'Asymmetrical',
      'Personal Branding',
      '#e6ebd7',
      '#273224',
      '#4e623b',
      '#a2b27f',
    ],
  ],
};

const themes = Object.entries(groups).flatMap(([group, entries]) =>
  entries.map(
    ([theme, style, title, layout, family, bg, ink, accent, edge]) => ({
      id: 'STYLE-' + theme,
      theme,
      style,
      title,
      layout,
      family,
      bg,
      ink,
      accent,
      edge,
      group,
      variation: style,
      image: false,
      dark: [
        'graffiti',
        'psychedelic',
        'dither',
        'surreal',
        'glass',
        'terminal',
        'cyber',
        'holo',
        'deco',
        'blueprint',
        'type',
      ].includes(theme),
    }),
  ),
);
export const themeGroups = Object.keys(groups);
export const latestThemes = Object.entries(requestedEditions).map(
  ([theme, edition]) => {
    const {
      style,
      title,
      layout,
      family,
      group,
      colors: [bg, ink, accent, edge],
      dark = false,
    } = edition;
    return {
      id: 'STYLE-' + theme,
      theme,
      style,
      title,
      layout,
      family,
      group,
      bg,
      ink,
      accent,
      edge,
      variation: style,
      image: false,
      dark,
    };
  },
);
const legacyThemes = [
  'dither',
  'swiss',
  'minimal',
  'graffiti',
  'surreal',
  'glass',
]
  .map((id) => themes.find((m) => m.theme === id))
  .concat(
    themes.filter(
      (m) =>
        ![
          'dither',
          'swiss',
          'minimal',
          'graffiti',
          'surreal',
          'glass',
        ].includes(m.theme),
    ),
  );

export const themeCatalogue = [...latestThemes, ...legacyThemes];
export const themeStyles = [
  ...new Set(themeCatalogue.map((m) => m.style)),
].sort((a, b) => a.localeCompare(b));

export function themeTemplate(m, source) {
  const { theme, bg, ink, accent, edge } = m;
  const wide = 640,
    high = 224;
  const d = {
    ...blank(),
    title: source.title,
    theme,
    info: { ...source.info },
    hidden: [...source.hidden],
    assets: Object.fromEntries(
      Object.entries(source.assets).filter(
        ([id]) => !id.startsWith('studio-sample-'),
      ),
    ),
    width: wide,
    height: high,
    bg,
  };
  // Accent layers remain editable. Coordinates are authored per style so text follows the layout.
  const shape = (name, x, y, w, h, extra = {}) =>
    d.objects.push(
      layer('shape', { name, x, y, w, h, fill: accent, ...extra }),
    );
  const box = (name, x, y, w, h, fill = accent, extra = {}) =>
    shape(name, x, y, w, h, { fill, ...extra });
  const stroke = (name, x, y, w, h, fill = accent, extra = {}) =>
    shape(name, x, y, w, h, {
      shape: 'outline',
      stroke: fill,
      strokeWidth: 1.25,
      ...extra,
    });
  const mark = (name, x, y, w, h, kind, extra = {}) =>
    shape(name, x, y, w, h, { shape: kind, ...extra });
  const rule = (x, y, w, fill = edge) => box('Rule', x, y, w, 1.5, fill);
  const rail = (x, y, h, fill = edge) =>
    box('Vertical rule', x, y, 1.5, h, fill);
  const g = (a, b, angle = 120) => ({
    type: 'linear',
    angle,
    x: 50,
    y: 50,
    stops: [
      { at: 0, color: a, opacity: 1 },
      { at: 100, color: b, opacity: 1 },
    ],
  });
  const glow = (name, x, y, w, h, fill, opacity) =>
    shape(name, x, y, w, h, { shape: 'ellipse', fill, opacity });
  const halo = (name, x, y, w, h, fill) =>
    shape(name, x, y, w, h, {
      shape: 'ellipse',
      fill,
      gradient: {
        type: 'radial',
        x: 50,
        y: 50,
        stops: [
          { at: 0, color: fill, opacity: 0.83 },
          { at: 100, color: fill, opacity: 0 },
        ],
      },
    });
  const samples = {
    name: 'Alex Rivera',
    role: 'Creative Director',
    email: 'hello@example.com',
    phone: '+27 10 555 0140',
    website: 'example.com',
  };
  const t = (field, x, y, w, size = 13, extra = {}) =>
    d.objects.push(
      layer('text', {
        name: fields[field],
        field,
        sample: samples[field],
        x,
        y,
        w,
        h: Math.ceil(size * 1.55),
        fill: ink,
        size,
        fitText: true,
        ...extra,
      }),
    );
  const label = (text, x, y, w, extra = {}) =>
    d.objects.push(
      layer('text', {
        name: text,
        text,
        x,
        y,
        w,
        h: 16,
        size: 11,
        weight: 700,
        fill: ink,
        ...extra,
      }),
    );
  const title = (x, y, w, size, extra = {}) =>
    t('name', x, y, w, size, { weight: 800, spacing: -1, ...extra });
  const role = (x, y, w, extra = {}) =>
    t('role', x, y, w, 13, { weight: 700, ...extra });
  const contact = (x, y, w, step = 20, extra = {}) =>
    ['email', 'phone', 'website'].forEach((key, j) =>
      t(key, x, y + j * step, w, 13, extra),
    );
  const row = (x, y, w, extra = {}) => {
    const [email, phone, web] = [0.42, 0.33, 0.25].map((n) =>
      Math.floor(w * n),
    );
    t('email', x, y, email - 8, 13, extra);
    t('phone', x + email, y, phone - 8, 13, extra);
    t('website', x + email + phone, y, web - 6, 13, extra);
  };
  const serif = { font: 'Georgia', weight: 400, spacing: -0.7 };
  const mono = { font: 'Courier New', weight: 700, spacing: 0.14 };
  const tech = { font: 'Verdana', weight: 700 };
  const fontItalic = { font: 'Georgia', italic: true };
  if (Object.hasOwn(requestedEditions, theme)) {
    requestedEditions[theme].draw({
      shape,
      box,
      stroke,
      mark,
      rule,
      rail,
      g,
      glow,
      halo,
      t,
      title,
      role,
      contact,
      row,
      ink,
    });
    return d;
  }
  switch (theme) {
    case 'dither':
      box('Four-tone dither', 0, 0, 198, 224, '#f6f7f0', { shape: 'dither' });
      box('Screen edge', 198, 0, 5, 224, ink);
      stroke('Pixel plate', 218, 16, 407, 191, edge);
      title(232, 45, 365, 41, { ...mono, spacing: -2 });
      role(235, 105, 350, mono);
      rule(234, 135, 372);
      row(234, 159, 372, mono);
      break;
    case 'swiss':
      box('Vermilion masthead block', 0, 0, 226, 57);
      rule(0, 57, 640, ink);
      rail(422, 57, 167, ink);
      title(22, 67, 387, 59, { spacing: -2.4 });
      role(24, 171, 372, { font: 'Arial', spacing: 1 });
      contact(446, 79, 170, 29, { weight: 700 });
      rule(445, 173, 163, accent);
      break;
    case 'minimal':
      title(38, 49, 430, 33, { weight: 400, spacing: -0.7 });
      role(40, 101, 418, { weight: 400 });
      rule(40, 151, 560);
      row(40, 171, 560);
      break;
    case 'graffiti':
      mark('Overspray', 0, 0, 640, 224, 'spray', { opacity: 0.47, fill: edge });
      mark('Pink paint swipe', 13, 18, 374, 76, 'swipe', {
        fill: edge,
        rotation: -4,
      });
      mark('Acid paint swipe', 183, 52, 416, 84, 'swipe', { rotation: 3 });
      mark('Paint drips', 465, 107, 93, 55, 'drips', {
        fill: accent,
        rotation: -5,
      });
      title(211, 68, 350, 57, {
        font: 'Impact',
        weight: 400,
        fill: '#211a27',
        rotation: -4,
      });
      role(35, 139, 270, { font: 'Verdana', spacing: 1.12 });
      rule(35, 170, 570, accent);
      row(35, 183, 568, { weight: 700 });
      break;
    case 'surreal':
      glow('Lilac horizon', 93, 35, 441, 160, edge, 0.2);
      glow('Pink shadow', 167, 48, 412, 128, accent, 0.12);
      box('Iridescent outer border', 13, 13, 614, 198, accent, {
        radius: 30,
        gradient: g(accent, '#7aeff1'),
      });
      box('Inner night', 16, 16, 608, 192, bg, { radius: 28 });
      halo('Violet depth', 20, 22, 224, 172, edge);
      mark('Floating refracted object', 36, 34, 147, 149, 'impossible', {
        gradient: g('#ffe0ff', '#657eff', 145),
        rotation: -19,
      });
      mark('Orbit trail', 24, 139, 166, 27, 'orbit', {
        fill: accent,
        rotation: -12,
        opacity: 0.66,
      });
      glow('Suspended pearl', 516, 45, 67, 65, accent, 0.33);
      mark('Far star', 562, 42, 20, 20, 'spark');
      title(208, 48, 382, 46, serif);
      role(213, 111, 348, { font: 'Georgia', italic: true });
      rule(211, 143, 375, edge);
      row(211, 166, 376);
      break;
    case 'glass':
      halo('Aqua light', 0, 0, 358, 209, '#24bbdf');
      halo('Violet light', 251, 5, 389, 219, '#a05af1');
      box('Frosted identity pane', 23, 26, 335, 164, '#c5eaff', {
        opacity: 0.22,
        radius: 24,
        gradient: g('#edfaff', '#58add9', 146),
      });
      stroke('Identity rim', 23, 26, 335, 164, accent, {
        radius: 24,
        opacity: 0.75,
      });
      box('Frosted contact pane', 377, 51, 239, 147, '#f3dcff', {
        opacity: 0.18,
        radius: 20,
        gradient: g('#ebd7ff', '#784fa7', 143),
      });
      stroke('Contact rim', 377, 51, 239, 147, edge, {
        radius: 20,
        opacity: 0.72,
      });
      title(45, 61, 294, 41, { weight: 600 });
      role(48, 127, 272, { weight: 400 });
      contact(402, 80, 195, 29);
      mark('Glint', 568, 29, 28, 28, 'spark', { fill: '#dae9ff' });
      break;
    case 'bauhaus':
      box('Cobalt column', 0, 0, 124, 224, edge);
      glow('Primary disc', 16, 15, 92, 92, accent, 1);
      mark('Lower triangle', 22, 130, 84, 76, 'triangle', { fill: '#dfad42' });
      title(148, 23, 463, 53, { font: 'Arial' });
      role(151, 92, 422, { spacing: 1.8 });
      rule(152, 124, 450, ink);
      contact(151, 143, 450, 20, { font: 'Verdana' });
      break;
    case 'corporate':
      box('Pale information panel', 342, 0, 298, 224, edge);
      box('Green inset', 22, 21, 68, 4);
      title(25, 60, 310, 39, tech);
      role(27, 123, 292, { weight: 400 });
      contact(376, 67, 230, 30, { weight: 700 });
      rule(376, 167, 190, accent);
      break;
    case 'mono':
      box('Deep black header', 0, 0, 640, 123, '#202020');
      title(29, 22, 577, 51, { fill: '#ffffff' });
      role(31, 91, 550, { fill: '#eeeeee', weight: 400 });
      row(31, 162, 575, { font: 'Verdana' });
      break;
    case 'blueprint':
      mark('Drafting grid', 0, 0, 640, 224, 'grid', { fill: edge });
      stroke('Plot frame', 18, 18, 604, 188, accent);
      rail(404, 19, 187, accent);
      rule(18, 147, 386, accent);
      mark('Survey target', 328, 53, 52, 52, 'orbit');
      title(37, 53, 280, 37, mono);
      role(38, 113, 337, mono);
      contact(427, 70, 168, 29, mono);
      break;
    case 'architectural':
      mark('Elevation hatch', 456, 0, 184, 224, 'hatch', { opacity: 0.5 });
      stroke('Geometry A', 491, 35, 120, 159, ink);
      stroke('Geometry B', 508, 24, 83, 164, accent);
      rule(28, 35, 405, ink);
      title(27, 57, 401, 46, { weight: 400 });
      role(28, 124, 388, { spacing: 1 });
      row(28, 168, 404);
      break;
    case 'punk':
      mark('Xerox scuff', 0, 0, 640, 224, 'spray', {
        fill: edge,
        opacity: 0.24,
      });
      mark('Torn black paper', 13, 25, 455, 96, 'swipe', {
        fill: ink,
        rotation: -5,
      });
      title(32, 42, 414, 52, {
        fill: '#f6efe0',
        font: 'Impact',
        weight: 400,
        rotation: -5,
      });
      box('Red tab', 477, 25, 141, 60, accent, { rotation: 6 });
      mark('Print cross', 519, 30, 56, 53, 'spark', {
        fill: '#fff7e2',
        rotation: 15,
      });
      role(33, 132, 413, { ...mono, rotation: 2 });
      rule(33, 168, 570, ink);
      row(33, 181, 572, mono);
      break;
    case 'riso':
      glow('Red ink field', 24, 20, 124, 124, accent, 0.66);
      glow('Violet second pass', 67, 58, 111, 111, edge, 0.65);
      mark('Print dots', 0, 136, 197, 88, 'dots', {
        opacity: 0.34,
        fill: edge,
      });
      title(222, 40, 382, 43, serif);
      role(226, 104, 371, mono);
      rule(226, 138, 369, edge);
      row(226, 160, 376);
      break;
    case 'psychedelic':
      mark('Screenprinted waves', 0, 0, 211, 224, 'waves', { fill: edge });
      mark('Offset wave', 35, 0, 165, 224, 'waves', { opacity: 0.65 });
      box('Printed edge', 209, 0, 3, 224);
      title(238, 33, 366, 47, { ...serif, italic: true });
      role(241, 102, 354, fontItalic);
      contact(242, 135, 352, 23, { font: 'Georgia' });
      break;
    case 'memphis':
      mark('Green spots', 479, 23, 135, 54, 'dots', { fill: edge });
      mark('Purple squiggles', 491, 89, 115, 93, 'waves', { opacity: 0.82 });
      mark('Tilted triangle', 354, 34, 61, 55, 'triangle', {
        fill: '#db526f',
        rotation: 21,
      });
      title(26, 35, 398, 41, tech);
      role(29, 103, 312, { spacing: 0.6 });
      box('Mint strip', 13, 150, 614, 57, '#dbefe1', { radius: 17 });
      row(29, 171, 573);
      break;
    case 'sports':
      box('Angled number field', 0, 0, 154, 224, edge);
      mark('Forward mark', 32, 37, 94, 89, 'corner', {
        fill: ink,
        rotation: -92,
      });
      title(173, 21, 445, 63, { font: 'Impact', weight: 400, italic: true });
      role(178, 113, 422, { spacing: 2.4 });
      rule(177, 149, 433, ink);
      row(177, 170, 432, { weight: 800 });
      break;
    case 'neo':
      box('Hard shadow', 24, 23, 595, 181, ink);
      box('Heavy outline', 18, 16, 596, 181, ink);
      box('Lavender block', 21, 19, 591, 175, accent);
      box('Yellow tab', 434, 19, 178, 175, edge);
      rail(432, 19, 175, ink);
      title(36, 39, 376, 49, { spacing: -2 });
      role(38, 114, 353, { weight: 800 });
      contact(451, 57, 149, 27, { weight: 700 });
      break;
    case 'terminal':
      stroke('Window border', 16, 16, 608, 192, edge, { radius: 7 });
      box('Title strip', 17, 17, 606, 25, edge, { radius: 5 });
      [27, 41, 55].forEach((x) =>
        glow('Window indicator', x, 26, 5, 5, '#def5dd', 1),
      );
      label('>', 34, 63, 20, { ...mono, size: 16, fill: accent });
      title(57, 59, 534, 33, mono);
      role(58, 107, 508, mono);
      rule(58, 137, 515, edge);
      row(58, 162, 522, mono);
      break;
    case 'cyber':
      mark('Scan lines', 0, 0, 640, 224, 'hatch', {
        fill: edge,
        opacity: 0.11,
      });
      box('Hot rail', 14, 17, 6, 191);
      mark('Signal block', 488, 14, 123, 90, 'corner', {
        fill: edge,
        opacity: 0.6,
        rotation: -6,
      });
      title(38, 32, 430, 50, { ...tech, italic: true });
      role(40, 101, 400, { fill: edge, spacing: 1 });
      box('Terminal plate', 30, 144, 580, 58, '#392144');
      row(42, 165, 553, { ...mono, fill: '#fff1f9' });
      break;
    case 'y2k':
      box('Liquid chrome face', 13, 14, 614, 196, accent, {
        radius: 36,
        gradient: g('#e3f8ff', '#a3d5ff', 132),
      });
      mark('Iridescent star', 29, 46, 134, 138, 'spark', {
        gradient: g('#f1f7ff', accent, 149),
      });
      title(177, 28, 422, 49, {
        font: 'Trebuchet MS',
        weight: 800,
        italic: true,
      });
      role(182, 104, 395, { fill: ink });
      stroke('Silver pill', 170, 140, 427, 48, accent, { radius: 22 });
      row(181, 156, 404);
      break;
    case 'holo':
      box('Iridescent side plate', 0, 0, 211, 224, accent, {
        gradient: g(accent, edge, 145),
      });
      mark('Prismatic loop', 27, 33, 156, 159, 'orbit', {
        fill: '#34305f',
        rotation: 12,
      });
      title(237, 39, 373, 47, tech);
      role(240, 112, 360, { weight: 400 });
      rule(239, 145, 366, edge);
      row(240, 169, 366);
      break;
    case 'soft':
      box('Diffuse panel', 22, 25, 597, 169, edge, { radius: 26, shadow: 16 });
      box('Recessed dock', 383, 39, 219, 142, '#dfe8f5', { radius: 20 });
      title(46, 52, 306, 39, { weight: 600 });
      role(48, 121, 310, { weight: 400 });
      contact(402, 74, 181, 25);
      break;
    case 'luxury':
      rule(24, 25, 592, edge);
      rule(24, 202, 592, edge);
      title(27, 43, 470, 54, serif);
      role(30, 115, 431, fontItalic);
      mark('Seal', 526, 49, 70, 70, 'orbit', { fill: accent });
      row(30, 163, 560, { font: 'Georgia' });
      break;
    case 'deco':
      stroke('Outer gilt line', 17, 14, 606, 196, accent);
      stroke('Inner gilt line', 23, 20, 594, 184, edge);
      mark('Stepped ornament', 32, 30, 80, 80, 'deco');
      mark('Stepped ornament', 528, 31, 80, 80, 'deco');
      title(131, 42, 378, 41, { ...serif, align: 'center', spacing: 2.2 });
      role(131, 108, 378, { font: 'Georgia', spacing: 2, align: 'center' });
      rule(102, 142, 436, edge);
      row(98, 162, 448, { font: 'Georgia' });
      break;
    case 'nouveau':
      mark('Botanical engraving', 0, 13, 178, 191, 'botanical', {
        fill: accent,
      });
      rail(185, 28, 169);
      title(215, 23, 389, 46, serif);
      role(217, 96, 366, fontItalic);
      rule(217, 127, 367);
      contact(217, 143, 371, 23, { font: 'Georgia' });
      break;
    case 'wabi':
      glow('Ink stamp', 545, 27, 53, 53, accent, 0.8);
      rail(510, 22, 162, edge);
      rule(31, 173, 568, edge);
      title(36, 60, 447, 43, { ...serif, spacing: 1.2 });
      role(38, 127, 425, fontItalic);
      row(37, 192, 558, { font: 'Georgia' });
      break;
    case 'midcentury':
      box('Dense olive field', 0, 0, 210, 224, edge);
      glow('Sun', 45, 14, 115, 115, '#f3bd67', 1);
      mark('Abstract shadow', 30, 95, 153, 109, 'archmark', { fill: accent });
      title(235, 32, 375, 43, { font: 'Trebuchet MS' });
      role(237, 98, 350);
      contact(238, 132, 360, 26, { font: 'Trebuchet MS' });
      break;
    case 'vintage':
      stroke('Printed deckle frame', 18, 17, 604, 190, accent);
      stroke('Inner rule', 23, 22, 594, 180, edge);
      title(41, 41, 387, 44, { ...serif, spacing: 1.2 });
      role(43, 110, 377, fontItalic);
      mark('Postal cancel', 464, 46, 111, 97, 'orbit', {
        fill: accent,
        opacity: 0.78,
        rotation: -12,
      });
      rule(42, 146, 551, edge);
      row(42, 168, 553, { font: 'Georgia' });
      break;
    case 'type':
      title(25, 14, 591, 79, { font: 'Impact', weight: 400, spacing: -2.2 });
      box('Sunshine bar', 23, 104, 594, 37);
      role(33, 111, 568, { fill: '#261c51', spacing: 1.5 });
      row(30, 170, 569, { font: 'Verdana', weight: 700 });
      break;
    case 'organic':
      glow('Leaf field', 0, 13, 190, 198, edge, 0.58);
      mark('Branch lines', 15, 28, 157, 168, 'botanical', {
        fill: accent,
        rotation: -10,
      });
      title(210, 31, 398, 48, serif);
      role(213, 103, 383, fontItalic);
      rule(213, 136, 381, edge);
      row(213, 161, 381, { font: 'Georgia' });
      break;
  }
  return d;
}
