import { blank, fields, layer } from './model.mjs';
import { photography } from './sample-photography.mjs';

const palettes = [
  ['Citron', '#f3f2e7', '#222414', '#d6ef37', '#d8dcc9', '#f7fadf'],
  ['Ultramarine', '#161c39', '#f8f8ff', '#5d72ff', '#3b456e', '#222b54'],
  ['Terracotta', '#f4e6dc', '#351f1d', '#c2583e', '#d9b8aa', '#fdf4eb'],
  ['Pine', '#102c26', '#fff8e9', '#a8c99a', '#46695a', '#193b33'],
  ['Ink', '#f0eeeb', '#211e1d', '#262224', '#c9c4c1', '#ffffff'],
  ['Rose Quartz', '#f5e2ea', '#352338', '#9f4e7c', '#dab0c6', '#fff2f6'],
  ['Sky', '#e5f1f7', '#162e40', '#186aa2', '#b3cde0', '#f6fbff'],
  ['Flame', '#211913', '#fff3e8', '#fc9f59', '#715040', '#38261e'],
];
const directions = [
  ['Margin Call', 'Typography First', 'Type led', null, [0, 4, 6, 2, 5, 3]],
  [
    'After Hours',
    'Software Engineering',
    'Right portrait',
    1,
    [1, 7, 3, 4, 6, 5],
  ],
  ['Soft Focus', 'Fashion Editorial', 'Left portrait', 2, [2, 5, 4, 0, 6, 3]],
  ['Pace Notes', 'Fitness', 'Wide banner', 3, [6, 1, 0, 2, 3, 7]],
  ['North Window', 'Architecture', 'Split colour', 4, [3, 2, 6, 4, 7, 5]],
  [
    'Shape Study',
    'Geometric Abstract',
    'Central portrait',
    0,
    [5, 0, 1, 4, 2, 7],
  ],
  ['Blue Hour', 'Enterprise Technology', 'Modular', 1, [1, 6, 3, 7, 2, 4]],
  ['Still Life', 'Luxury', 'Left portrait', 5, [4, 3, 5, 2, 6, 0]],
  ['Field Marks', 'Creative Agency', 'Asymmetrical', 0, [0, 6, 2, 7, 3, 5]],
  [
    'Terminal Post',
    'Software Engineering',
    'Central portrait',
    2,
    [7, 1, 3, 6, 0, 2],
  ],
  ['Between Lines', 'Real Estate', 'Wide banner', 4, [2, 3, 5, 4, 6, 7]],
  ['Porcelain', 'Wellness', 'Right portrait', 1, [5, 2, 4, 3, 6, 0]],
  ['Bureau Notes', 'Consultancy', 'Modular', null, [4, 6, 0, 2, 3, 1]],
  ['Night Bloom', 'Photography', 'Asymmetrical', 5, [3, 7, 1, 5, 4, 2]],
  ['Open Water', 'Personal Branding', 'Wide banner', 3, [6, 2, 1, 3, 5, 4]],
  ['Paper Fold', 'Corporate Executive', 'Type led', null, [2, 4, 6, 0, 5, 1]],
  ['Contact Ledger', 'Accounting', 'Right portrait', 2, [6, 4, 7, 3, 1, 2]],
  ['Property Crest', 'Real Estate', 'Left portrait', 1, [2, 4, 3, 6, 5, 7]],
  ['Ivory Seal', 'Luxury', 'Left portrait', 1, [4, 5, 6, 0, 3, 2]],
  ['Colour Assembly', 'Creative Agency', 'Modular', null, [6, 0, 5, 2, 1, 7]],
];
const galleryOrder = [
  0, 1, 2, 3, 4, 5, 6, 16, 17, 18, 19, 7, 8, 9, 10, 11, 12, 13, 14, 15,
];
export const editorialCatalogue = Array.from({ length: 6 }, (_, edition) =>
  galleryOrder.map((direction) => {
    const [title, family, layout, photo, colors] = directions[direction];
    const palette = colors[edition];
    return {
      id: 'ED-' + (direction + 1) + '-' + (edition + 1),
      title,
      family,
      layout,
      photo,
      palette,
      direction,
      edition,
      variation: palettes[palette][0],
      image: photo !== null,
      dark: [1, 3, 7].includes(palette),
      editorial: true,
    };
  }),
).flat();

const names = [
  'Alex Rivera',
  'Nico Hayes',
  'Maya Park',
  'Jordan Vale',
  'Samira Chen',
  'Jules Morgan',
  'Ari Bennett',
  'Lou Sato',
  'Micah James',
  'Eli Mercer',
  'Taylor Shaw',
  'Hana Reed',
  'Robin Blake',
  'Noor Bell',
  'Casey Lane',
  'Avery Ellis',
  'Milan James',
  'Lena West',
  'Juno Hart',
  'Rowan Hale',
];
const roles = [
  'Independent Consultant',
  'Software Engineer',
  'Creative Director',
  'Performance Coach',
  'Architect',
  'Art Director',
  'Product Designer',
  'Creative Producer',
  'Brand Designer',
  'Systems Engineer',
  'Property Advisor',
  'Wellness Consultant',
  'Managing Partner',
  'Photographer',
  'Personal Trainer',
  'Business Consultant',
  'Accountant',
  'Property Advisor',
  'Creative Consultant',
  'Graphic Designer',
];
export function editorialTemplate(meta, source) {
  const { direction: i, photo, palette, edition } = meta;
  const [, bg, ink, accent, edge, paper] = palettes[palette];
  const d = {
    ...blank(),
    title: source.title,
    info: { ...source.info },
    hidden: [...source.hidden],
    assets: Object.fromEntries(
      Object.entries(source.assets).filter(
        ([id]) => !id.startsWith('studio-sample-'),
      ),
    ),
    width: 660,
    height: [
      226, 240, 226, 248, 226, 226, 240, 226, 226, 226, 246, 226, 226, 226, 246,
      226, 226, 226, 226, 226,
    ][i],
    bg,
  };
  const H = d.height;
  const add = (type, name, x, y, w, h, extra = {}) =>
    d.objects.push(layer(type, { name, x, y, w, h, ...extra }));
  const box = (name, x, y, w, h, fill = accent, extra = {}) =>
    add('shape', name, x, y, w, h, { fill, ...extra });
  const rule = (x, y, w, fill = edge) =>
    box('Horizontal rule', x, y, w, 1, fill);
  const square = (name, x, y, size, shape, fill = accent) =>
    box(name, x, y, size, size, fill, { shape });
  const outline = (x, y, w, h, radius = 12) =>
    box('Outline', x, y, w, h, accent, {
      radius,
      stroke: edge,
      strokeWidth: 1,
      shape: 'outline',
    });
  const samples = {
    name: names[i],
    role: roles[i],
    email: 'hello@example.com',
    phone: '+27 10 555 0140',
    website: 'example.com',
  };
  const t = (field, x, y, w, h, extra = {}) =>
    add('text', fields[field], x, y, w, h, {
      field,
      sample: samples[field],
      fill: ink,
      font: 'Arial',
      size: 13,
      ...extra,
    });
  const title = (x, y, w, size = 43, extra = {}) =>
    t('name', x, y, w, Math.ceil(size * 2.05), {
      size,
      weight: 800,
      spacing: -1.4,
      ...extra,
    });
  const role = (x, y, w, extra = {}) =>
    t('role', x, y, w, 22, { size: 12, weight: 700, spacing: 0.45, ...extra });
  const contact = (x, y, w, extra = {}, keys = ['email', 'phone', 'website']) =>
    keys.forEach((key, j) => t(key, x, y + j * 20, w, 18, extra));
  const sig = (x, y, w) => {
    const gap = edition % 2 ? 9 : 4;
    ['email', 'website'].forEach((key, j) =>
      t(key, x + j * (w / 2 + gap), y, w / 2 - gap, 18, { size: 12 }),
    );
  };
  const picture = (x, y, w, h, extra = {}) => {
    const asset = 'studio-sample-' + photo;
    if (photography[photo])
      d.assets[asset] = {
        data: photography[photo],
        name: 'Studio sample photo',
        url: '',
      };
    add(
      'image',
      w > 400 ? 'Replace banner photo' : 'Replace sample photo',
      x,
      y,
      w,
      h,
      {
        asset: photography[photo] ? asset : '',
        fill: paper,
        alt: 'Sample photography',
        ...extra,
      },
    );
  };
  const gradient = (a, b, angle) => ({
    type: 'linear',
    angle,
    x: 50,
    y: 50,
    stops: [
      { at: 0, color: a, opacity: 1 },
      { at: 100, color: b, opacity: 1 },
    ],
  });
  const serif = { font: 'Georgia', weight: 400, spacing: -1 };
  const editorial = { font: 'Times New Roman', weight: 400, spacing: -0.65 };
  const spark = (x, y, s) => square('Four-point SVG accent', x, y, s, 'spark');
  const mail = (x, y, s = 14) =>
    square('Envelope SVG icon', x, y, s, 'envelope', ink);
  const dots = (x, y, w, h) =>
    box('SVG dot field', x, y, w, h, accent, { shape: 'dots' });
  const orbit = (x, y, w, h) =>
    box('SVG orbit', x, y, w, h, accent, { shape: 'orbit' });
  switch (i) {
    case 0:
      box('Citron side rail', 0, 0, 12, H);
      rule(30, 36, 600);
      dots(559, 14, 69, 16);
      title(30, 55, 595, 57);
      t('email', 32, 119, 459, 30, { size: 21, underline: true });
      role(32, 164, 235);
      t('website', 32, 191, 260, 19);
      t('phone', 307, 191, 218, 19);
      square('Directional SVG arrow', 575, 154, 53, 'corner');
      break;
    case 1:
      dots(0, 0, 126, H);
      box('Photo backplate', 465, 0, 195, H, paper);
      picture(471, 12, 176, 216, { grayscale: 65, mask: 'arch' });
      title(149, 35, 299, 40);
      role(152, 105, 282);
      rule(152, 137, 266);
      contact(152, 153, 303);
      spark(432, 200, 17);
      break;
    case 2:
      box('Portrait backing', 25, 20, 150, 184, accent, { radius: 71 });
      picture(33, 28, 134, 168, { mask: 'arch', grayscale: 22 });
      box('Fold margin', 193, 25, 2, 177, edge);
      title(214, 36, 422, 50, serif);
      role(217, 100, 409, { font: 'Georgia' });
      rule(217, 132, 395);
      mail(218, 147);
      contact(245, 143, 360);
      break;
    case 3:
      box('Sky colour field', 0, 0, 660, 126, '#a9c7db', {
        gradient: gradient('#dceaf1', '#91b4cf', 102),
      });
      picture(269, 0, 391, 126, { cropY: 24 });
      orbit(57, 16, 90, 94);
      spark(162, 48, 35);
      box('Banner accent', 0, 126, 660, 4);
      title(24, 146, 338, 32);
      role(26, 190, 348);
      mail(400, 150, 16);
      contact(424, 149, 213);
      break;
    case 4:
      picture(420, 0, 240, H, { cropX: 62 });
      box('Photo seam', 409, 0, 12, H);
      title(24, 25, 367, 47, editorial);
      role(28, 104, 357);
      rule(28, 138, 353);
      contact(28, 150, 355, {}, ['website', 'email', 'phone']);
      spark(365, 190, 24);
      break;
    case 5:
      box('Colour field', 249, 0, 158, H, accent, {
        gradient: gradient(accent, edge, 145),
      });
      outline(266, 30, 126, 166, 62);
      picture(271, 35, 116, 156, { mask: 'arch', grayscale: 100 });
      title(422, 47, 216, 33, serif);
      role(425, 128, 210);
      spark(601, 33, 20);
      mail(23, 72, 16);
      contact(24, 99, 211);
      rule(24, 172, 175);
      break;
    case 6:
      box('Blueprint field', 0, 0, 660, 188, paper);
      box('Editable vector grid', 0, 0, 660, 188, edge, {
        shape: 'grid',
        opacity: 0.4,
      });
      box('Portrait colour field', 19, 14, 157, 164, accent, { radius: 24 });
      picture(27, 22, 141, 148, { mask: 'rounded' });
      title(208, 25, 423, 50);
      role(211, 103, 420);
      rule(211, 139, 412);
      spark(594, 151, 25);
      box('Contact band', 0, 188, 660, 52, bg);
      mail(24, 205, 16);
      sig(51, 204, 580);
      break;
    case 7:
      picture(13, 13, 193, 200, { cropX: 46 });
      outline(220, 13, 427, 200, 0);
      title(241, 31, 381, 51, editorial);
      role(245, 111, 377, { font: 'Georgia' });
      rule(245, 143, 371);
      sig(245, 159, 365);
      t('phone', 245, 181, 325, 19);
      spark(607, 182, 13);
      break;
    case 8:
      box('Portrait backing', 16, 23, 147, 175, edge, { radius: 14 });
      picture(16, 23, 147, 175, { mask: 'rounded', grayscale: 100 });
      box('Contact slab', 452, 12, 196, 202, paper, { radius: 14 });
      title(183, 42, 256, 39, { font: 'Impact', weight: 400, spacing: -0.1 });
      role(184, 139, 252);
      rule(184, 174, 246);
      mail(470, 45, 17);
      contact(470, 79, 167);
      square('Directional SVG arrow', 608, 169, 23, 'corner');
      break;
    case 9:
      box('Lower colour field', 0, 173, 660, 53);
      box('Upper frame', 12, 11, 636, 149, paper, { radius: 8 });
      box('Terminal heading rule', 23, 37, 614, 1, edge);
      dots(27, 17, 36, 13);
      title(25, 58, 240, 28, { font: 'Courier New', spacing: -1 });
      role(25, 123, 245, { font: 'Courier New' });
      outline(272, 32, 143, 143, 72);
      picture(278, 38, 131, 131, { mask: 'circle', grayscale: 65 });
      contact(430, 64, 206, { font: 'Courier New', size: 12 });
      orbit(573, 135, 61, 58);
      break;
    case 10:
      picture(0, 0, 660, 111, { cropY: 52 });
      box('Corner colour panel', 507, 0, 153, 111, bg);
      orbit(539, 11, 84, 84);
      box('Photo seam', 0, 112, 660, 3);
      title(24, 134, 409, 39, serif);
      role(26, 203, 360);
      contact(447, 147, 195, {}, ['email', 'phone', 'website']);
      break;
    case 11:
      title(27, 29, 389, 51, serif);
      role(30, 112, 358);
      rule(30, 146, 388);
      sig(30, 164, 380);
      t('phone', 30, 190, 353, 18);
      box('Rounded colour plate', 447, 18, 191, 190, paper, { radius: 94 });
      picture(457, 28, 171, 170, { mask: 'circle' });
      spark(416, 173, 22);
      break;
    case 12:
      box('Identity panel', 0, 0, 352, H, paper);
      rule(23, 37, 306);
      title(23, 56, 303, 43, serif);
      role(26, 157, 295);
      box('Contact panel', 365, 14, 280, 198, bg, { radius: 8 });
      mail(387, 48, 20);
      contact(388, 80, 233);
      orbit(570, 143, 57, 57);
      break;
    case 13:
      picture(0, 0, 280, H, { cropX: 49 });
      box('Colour seam', 281, 0, 9, H);
      title(310, 26, 327, 51, editorial);
      role(314, 117, 315);
      rule(314, 149, 310);
      contact(314, 158, 308, { size: 12 });
      spark(614, 25, 17);
      break;
    case 14:
      box('Banner colour field', 22, 22, 616, 130, paper, {
        radius: 15,
        gradient: gradient(paper, edge, 104),
      });
      picture(22, 22, 312, 130, { mask: 'rounded', cropY: 25 });
      outline(16, 16, 628, 142, 16);
      orbit(425, 37, 80, 95);
      spark(533, 49, 25);
      title(22, 175, 318, 31);
      role(24, 216, 302);
      mail(353, 174, 16);
      contact(377, 173, 260, { size: 12 });
      break;
    case 15:
      box('Folded colour panel', 476, 0, 184, H, accent, {
        gradient: gradient(accent, edge, 135),
      });
      orbit(504, 34, 122, 155);
      spark(546, 92, 40);
      rule(25, 36, 423);
      title(24, 57, 423, 51, serif);
      role(27, 135, 421);
      sig(27, 164, 403);
      t('phone', 27, 191, 395, 19);
      break;
    case 16:
      box('Foot rule', 0, 216, 660, 10);
      dots(478, 6, 164, 38);
      picture(465, 48, 161, 148, { mask: 'rounded', grayscale: 23 });
      title(30, 29, 398, 49);
      role(33, 92, 378, { spacing: 1.8 });
      rule(33, 126, 230);
      ['email', 'phone', 'website'].forEach((key, j) => {
        square(
          'Contact vector',
          34,
          143 + j * 19,
          12,
          ['envelope', 'spark', 'orbit'][j],
          ink,
        );
        t(key, 56, 140 + j * 19, 340, 17);
      });
      break;
    case 17:
      outline(24, 36, 147, 147, 74);
      picture(30, 42, 135, 135, { mask: 'circle', grayscale: 22 });
      box('Centre rule', 198, 17, 1, 183, edge);
      square('Divider ornament', 194, 108, 9, 'diamond');
      title(221, 30, 370, 44, serif);
      role(224, 94, 324, { font: 'Georgia' });
      rule(224, 119, 137);
      contact(224, 135, 316);
      orbit(550, 123, 60, 64);
      box('Lower border', 0, 210, 660, 16, ink);
      box('Lower keyline', 0, 208, 660, 2, accent);
      break;
    case 18:
      picture(47, 32, 159, 159, { mask: 'circle', grayscale: 100 });
      orbit(156, 146, 65, 65);
      box('Vertical rule', 244, 23, 1, 178, edge);
      title(276, 33, 358, 41, { spacing: 0.6 });
      role(278, 94, 347, { italic: true });
      mail(279, 128);
      contact(302, 125, 324);
      spark(596, 169, 24);
      break;
    case 19:
      box('Top colour field', 0, 0, 660, 157, edge);
      box('Abstract sweep', 453, 18, 135, 97, accent, { shape: 'corner' });
      spark(605, 106, 26);
      box('Identity axis', 25, 39, 3, 93, ink);
      title(45, 38, 403, 51);
      role(48, 111, 355);
      box('Contact band', 0, 157, 660, 69, paper);
      box('Contact accent', 493, 157, 167, 69, bg);
      t('email', 25, 177, 228, 18);
      t('website', 257, 177, 223, 18);
      t('phone', 509, 177, 142, 18, { size: 12 });
      break;
  }
  return d;
}
