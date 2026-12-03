// Signature-specific compositions. Every field occupies an editable region on the canvas.
export const requestedEditions = {
  skeuo: {
    style: 'Skeuomorphism',
    title: 'Desk Plate',
    group: 'Editorial & Heritage',
    layout: 'Modular',
    family: 'Personal Branding',
    colors: ['#3b2b28', '#2e211b', '#b99461', '#806149'],
    dark: true,
    draw: ({ box, stroke, t, role, title, g, mark }) => {
      box('Leather backing', 0, 0, 640, 224, '#3b2b28', {
        gradient: g('#594233', '#2a1c1b', 155),
      });
      mark('Leather stipple', 0, 0, 640, 224, 'spray', {
        fill: '#8a6b51',
        opacity: 0.32,
      });
      stroke('Stitched seam', 10, 10, 620, 204, '#967550', { radius: 13 });
      box('Brass desk plate', 30, 28, 580, 120, '#d6b584', {
        radius: 11,
        shadow: 10,
        gradient: g('#f7e1b6', '#b98a56', 151),
      });
      stroke('Engraved keyline', 40, 38, 560, 100, '#805832', { radius: 6 });
      [48, 580].forEach((x) =>
        mark('Slotted screw', x, 81, 12, 12, 'screw', { fill: '#714b30' }),
      );
      title(82, 53, 476, 42, { align: 'center', font: 'Georgia', weight: 600 });
      role(83, 108, 474, { align: 'center', font: 'Georgia' });
      t('website', 57, 174, 160, 13, { fill: '#f6e4c9' });
      t('email', 230, 174, 182, 13, { fill: '#f6e4c9', align: 'center' });
      t('phone', 426, 174, 154, 13, { fill: '#f6e4c9', align: 'right' });
    },
  },
  softdock: {
    style: 'Neumorphism',
    title: 'Recessed Dock',
    group: 'Digital & Future',
    layout: 'Modular',
    family: 'Enterprise Technology',
    colors: ['#e5ebf4', '#28394d', '#4b6796', '#fbfcff'],
    draw: ({ box, stroke, title, role, t, g }) => {
      box('Pillow light edge', 30, 17, 580, 113, '#ffffff', {
        radius: 26,
        shadow: 7,
      });
      box('Pillow face', 33, 20, 574, 107, '#e7edf6', {
        radius: 24,
        gradient: g('#f4f7fc', '#d7e0ed', 130),
      });
      title(56, 43, 292, 40, { weight: 600 });
      role(350, 71, 221, { align: 'right', weight: 400 });
      const wells = [
        ['email', 40, 220],
        ['phone', 276, 156],
        ['website', 447, 152],
      ];
      wells.forEach(([field, x, width]) => {
        box('Recessed channel', x, 151, width, 47, '#d9e2f0', {
          radius: 16,
          gradient: g('#cbd6e7', '#f8faff', 133),
        });
        stroke('Well lip', x + 1, 152, width - 2, 45, '#c3cede', {
          radius: 15,
          opacity: 0.6,
        });
        t(field, x + 13, 166, width - 26, 13, { align: 'center' });
      });
    },
  },
  nouveauarc: {
    style: 'Art Nouveau',
    title: 'Iris Arcade',
    group: 'Editorial & Heritage',
    layout: 'Type led',
    family: 'Fashion Editorial',
    colors: ['#f5ead8', '#3d3038', '#8d4970', '#cdb18b'],
    draw: ({ stroke, mark, title, role, row, rule }) => {
      stroke('Ivory frame', 12, 12, 616, 200, '#9b744d', { radius: 33 });
      mark('Left tendril', 17, 24, 115, 180, 'botanical', { fill: '#527354' });
      mark('Right tendril', 508, 24, 115, 180, 'botanical', {
        fill: '#527354',
        rotation: 180,
      });
      mark('Iris crown', 293, 17, 54, 34, 'iris');
      title(122, 58, 396, 46, {
        font: 'Georgia',
        weight: 400,
        italic: true,
        align: 'center',
      });
      role(132, 118, 376, { font: 'Georgia', spacing: 1.4, align: 'center' });
      rule(160, 148, 320, '#b89872');
      row(144, 164, 352, { font: 'Georgia' });
    },
  },
  liquid: {
    style: 'Liquid Chrome',
    title: 'Mercury Line',
    group: 'Digital & Future',
    layout: 'Asymmetrical',
    family: 'Futuristic Experimental',
    colors: ['#171928', '#f4f7ff', '#a8d8ed', '#536c9c'],
    dark: true,
    draw: ({ box, mark, halo, title, role, t }) => {
      const chrome = {
        type: 'linear',
        angle: 155,
        x: 50,
        y: 50,
        stops: [
          { at: 0, color: '#506184', opacity: 1 },
          { at: 22, color: '#f4fbff', opacity: 1 },
          { at: 39, color: '#8ab5eb', opacity: 1 },
          { at: 49, color: '#182437', opacity: 1 },
          { at: 69, color: '#f8f5fa', opacity: 1 },
          { at: 100, color: '#7591bd', opacity: 1 },
        ],
      };
      halo('Cool reflected light', 376, 10, 257, 204, '#344b87');
      mark('Mercury loop', 439, 13, 183, 193, 'liquidloop', {
        gradient: chrome,
      });
      box('Chrome divider', 26, 128, 386, 4, '#b2cddd', { gradient: chrome });
      title(22, 26, 410, 54, { font: 'Trebuchet MS', italic: true });
      role(25, 100, 325, { fill: '#b5d8ef' });
      t('email', 26, 154, 213);
      t('website', 26, 183, 213);
      t('phone', 249, 155, 163, 13, { align: 'right' });
    },
  },
  destijl: {
    style: 'De Stijl',
    title: 'Primary Plan',
    group: 'Type & Grid',
    layout: 'Modular',
    family: 'Architecture',
    colors: ['#f6f4eb', '#171716', '#db2e24', '#e7bd37'],
    draw: ({ box, title, role, t }) => {
      box('Red plane', 0, 0, 132, 95, '#dc3125');
      box('Blue plane', 0, 149, 132, 75, '#204b9d');
      box('Yellow plane', 499, 0, 141, 70, '#e7bd37');
      [
        [129, 0, 6, 224],
        [493, 0, 6, 224],
        [0, 94, 135, 6],
        [0, 143, 135, 6],
        [135, 122, 364, 6],
        [499, 69, 141, 6],
        [135, 173, 505, 6],
      ].forEach(([x, y, w, h]) =>
        box('Black grid member', x, y, w, h, '#171716'),
      );
      title(151, 47, 329, 43, { spacing: -1.3 });
      role(153, 141, 326, { weight: 700, spacing: 1.5 });
      t('email', 149, 192, 334, 13, { weight: 700 });
      t('phone', 508, 95, 124, 13);
      t('website', 508, 138, 124, 13);
    },
  },
  memphisparty: {
    style: 'Memphis',
    title: 'Confetti Dial',
    group: 'Street & Print',
    layout: 'Asymmetrical',
    family: 'Creative Agency',
    colors: ['#e4f3ef', '#242237', '#f49c37', '#5c47b9'],
    draw: ({ box, mark, title, role, t, glow }) => {
      glow('Pink name disc', 10, 12, 248, 194, '#f7abc9', 1);
      mark('Corner triangles', 250, 13, 69, 49, 'triangle', {
        fill: '#fcaa40',
        rotation: 34,
      });
      mark('Black zigzag', 284, 143, 90, 50, 'zigzag', {
        fill: '#252237',
        rotation: -13,
      });
      mark('Dot constellation', 535, 136, 81, 56, 'dots', { fill: '#4e3ba1' });
      box('Violet contact sticker', 371, 28, 224, 101, '#5b45b9', {
        rotation: 6,
        radius: 18,
      });
      title(30, 60, 232, 37, {
        font: 'Trebuchet MS',
        spacing: -1.2,
        rotation: -7,
      });
      role(36, 120, 206, { rotation: -7 });
      t('email', 390, 57, 180, 13, { fill: '#ffffff', rotation: 6 });
      t('phone', 391, 84, 178, 13, { fill: '#ffffff', rotation: 6 });
      t('website', 401, 163, 158, 15, { weight: 800 });
    },
  },
  acid: {
    style: 'Psychedelic',
    title: 'Orange Ripple',
    group: 'Street & Print',
    layout: 'Split colour',
    family: 'Music and Entertainment',
    colors: ['#462047', '#fff1d5', '#ed8f50', '#f4b5ce'],
    dark: true,
    draw: ({ mark, glow, title, role, contact, rule }) => {
      mark('Printed lavender waves', 0, 0, 640, 224, 'waves', {
        fill: '#7e3d88',
        opacity: 0.63,
      });
      glow('Orange fluid field', 150, 12, 469, 199, '#f48c50', 1);
      glow('Peach centre', 175, 22, 421, 180, '#ffd9a1', 1);
      title(257, 42, 303, 48, {
        fill: '#432045',
        font: 'Georgia',
        italic: true,
        weight: 600,
        align: 'right',
      });
      role(252, 110, 302, { fill: '#432045', align: 'right', font: 'Georgia' });
      rule(258, 138, 287, '#a45974');
      contact(23, 96, 124, 29, { font: 'Georgia', weight: 700 });
    },
  },
  vapor: {
    style: 'Vaporwave',
    title: 'Sunset 95',
    group: 'Digital & Future',
    layout: 'Split colour',
    family: 'Music and Entertainment',
    colors: ['#25133e', '#fff0ff', '#ff89bc', '#67e6ed'],
    dark: true,
    draw: ({ box, mark, title, role, row, g }) => {
      box('Twilight sky', 0, 0, 640, 224, '#291846', {
        gradient: g('#25133e', '#57336d', 167),
      });
      mark('Striped sunset', 28, 14, 164, 146, 'sunset', {
        gradient: g('#ffc48b', '#ed66b9', 171),
      });
      mark('Perspective grid', 0, 140, 640, 84, 'perspective', {
        fill: '#78dce4',
        opacity: 0.52,
      });
      box('Cassette label', 210, 27, 397, 122, '#2b1648', {
        radius: 5,
        opacity: 0.88,
      });
      title(231, 47, 346, 43, { font: 'Verdana', italic: true, weight: 800 });
      role(232, 109, 351, {
        fill: '#8bf3f2',
        font: 'Courier New',
        spacing: 1.5,
      });
      box('Dark contact track', 208, 168, 404, 40, '#201035');
      row(223, 181, 379, { font: 'Courier New' });
    },
  },
  steam: {
    style: 'Steampunk',
    title: 'Pressure Gauge',
    group: 'Editorial & Heritage',
    layout: 'Asymmetrical',
    family: 'Industrial',
    colors: ['#30251e', '#fff0d5', '#d2a25c', '#7c5533'],
    dark: true,
    draw: ({ mark, stroke, title, role, t, g, rule }) => {
      stroke('Riveted casing', 11, 11, 618, 202, '#ae7c4b', { radius: 15 });
      mark('Drive wheel', 33, 29, 141, 141, 'gear', {
        gradient: g('#f4cc86', '#8e5832', 163),
      });
      mark('Small gear', 145, 122, 65, 65, 'gear', {
        fill: '#a67745',
        rotation: 15,
      });
      title(220, 31, 382, 45, { font: 'Georgia', weight: 600 });
      role(223, 95, 371, { font: 'Georgia', fill: '#f5c88c' });
      rule(222, 126, 366, '#a37145');
      t('email', 224, 148, 237, 13, { font: 'Georgia' });
      t('website', 224, 175, 237, 13, { font: 'Georgia' });
      t('phone', 461, 162, 134, 13, { font: 'Courier New', align: 'right' });
    },
  },
  grunge: {
    style: 'Grunge',
    title: 'Worn Stock',
    group: 'Street & Print',
    layout: 'Asymmetrical',
    family: 'Music and Entertainment',
    colors: ['#ddd5c4', '#22201d', '#7f2c28', '#7f7564'],
    draw: ({ box, mark, title, role, t }) => {
      mark('Ink abrasion', 0, 0, 640, 224, 'spray', {
        fill: '#67594f',
        opacity: 0.46,
      });
      mark('Frayed stamp field', 8, 17, 190, 185, 'swipe', {
        fill: '#3a342e',
        rotation: -6,
      });
      mark('Dry ink cross', 52, 47, 103, 103, 'roughcross', {
        fill: '#d9c8ad',
        rotation: 12,
      });
      title(229, 28, 363, 53, { font: 'Impact', weight: 400, rotation: 2 });
      box('Oxblood strip', 224, 96, 352, 30, '#702c28', { rotation: 2 });
      role(240, 105, 324, {
        fill: '#fff2d9',
        font: 'Courier New',
        rotation: 2,
      });
      t('email', 231, 155, 211, 13, { font: 'Courier New', weight: 700 });
      t('website', 231, 182, 211, 13, { font: 'Courier New', weight: 700 });
      t('phone', 451, 184, 144, 13, { font: 'Courier New', align: 'right' });
    },
  },
  paper: {
    style: 'Paper Cutout',
    title: 'Folded Garden',
    group: 'Street & Print',
    layout: 'Asymmetrical',
    family: 'Creative Agency',
    colors: ['#e7bc79', '#30283d', '#f4e8cb', '#8ab39a'],
    draw: ({ mark, title, role, t }) => {
      mark('Pink folded sheet', 7, 9, 318, 199, 'paperedge', {
        fill: '#ec9db5',
        rotation: -5,
        shadow: 9,
      });
      mark('Ivory name sheet', 17, 26, 405, 131, 'paperedge', {
        fill: '#faf1dd',
        rotation: 2,
        shadow: 8,
      });
      mark('Green address sheet', 432, 39, 188, 164, 'paperedge', {
        fill: '#9bbfa0',
        rotation: 5,
        shadow: 7,
      });
      title(47, 54, 342, 42, { font: 'Georgia', weight: 600, rotation: 2 });
      role(49, 116, 331, { rotation: 2 });
      t('email', 448, 77, 150, 13, { rotation: 5 });
      t('phone', 451, 109, 143, 13, { rotation: 5 });
      t('website', 65, 178, 290, 16, { weight: 800, rotation: -4 });
    },
  },
  glitch: {
    style: 'Glitch',
    title: 'Packet Slip',
    group: 'Digital & Future',
    layout: 'Asymmetrical',
    family: 'Cybersecurity',
    colors: ['#192332', '#effaff', '#5debe7', '#fd7198'],
    dark: true,
    draw: ({ box, mark, title, role, t, rule }) => {
      mark('Scan field', 0, 0, 640, 224, 'scan', {
        fill: '#5debe7',
        opacity: 0.13,
      });
      mark('Cyan displaced bars', 10, 19, 328, 146, 'glitchbars', {
        fill: '#56e8e5',
        opacity: 0.67,
      });
      mark('Pink displaced bars', 22, 13, 334, 146, 'glitchbars', {
        fill: '#fc648c',
        opacity: 0.63,
      });
      box('Dark name plate', 59, 41, 363, 58, '#192332');
      title(67, 50, 344, 41, { font: 'Courier New', spacing: -2 });
      role(228, 119, 356, { font: 'Courier New', align: 'right' });
      rule(35, 151, 568, '#5debe7');
      t('website', 45, 174, 153, 13, { fill: '#84f6f1' });
      t('email', 202, 174, 222, 13);
      t('phone', 438, 174, 158, 13, { fill: '#ff92ae', align: 'right' });
    },
  },
  anti: {
    style: 'Anti-Design',
    title: 'Wrong Grid',
    group: 'Street & Print',
    layout: 'Asymmetrical',
    family: 'Futuristic Experimental',
    colors: ['#e0ed48', '#202030', '#3f28bf', '#ec9275'],
    draw: ({ box, mark, title, role, t }) => {
      box('Off-grid purple tab', 13, 32, 183, 164, '#3f28bf', { rotation: 7 });
      mark('Misaligned arrow', 523, 20, 88, 74, 'corner', {
        fill: '#3f28bf',
        rotation: 10,
      });
      box('Peach interruption', 218, 119, 381, 66, '#eca487', { rotation: -5 });
      title(207, 43, 335, 57, {
        font: 'Impact',
        weight: 400,
        rotation: -9,
        fill: '#211f2d',
      });
      role(232, 157, 337, { rotation: -5, spacing: 2.1 });
      t('email', 29, 136, 150, 13, { fill: '#ffffff', rotation: 7 });
      t('phone', 31, 159, 148, 13, { fill: '#ffffff', rotation: 7 });
      t('website', 433, 191, 159, 13, { align: 'right', weight: 900 });
    },
  },
  inflated: {
    style: '3D Inflated',
    title: 'Air Bladder',
    group: 'Digital & Future',
    layout: 'Modular',
    family: 'Creative Agency',
    colors: ['#ded7fa', '#292143', '#855cad', '#f097b7'],
    draw: ({ box, mark, title, role, contact, g, halo }) => {
      halo('Pink reflected light', 387, 9, 242, 205, '#f3abc9');
      const candy = {
        type: 'radial',
        x: 35,
        y: 28,
        stops: [
          { at: 0, color: '#fff2ef', opacity: 1 },
          { at: 29, color: '#ffcce0', opacity: 1 },
          { at: 78, color: '#e882b1', opacity: 1 },
          { at: 100, color: '#9564b1', opacity: 1 },
        ],
      };
      mark('Inflated balloon ribbons', 414, 17, 199, 189, 'puff', {
        gradient: candy,
        shadow: 17,
        rotation: -10,
      });
      box('Soft name cushion', 22, 28, 366, 83, '#f8e6f8', {
        radius: 37,
        shadow: 11,
        gradient: g('#fff1fa', '#d1baf4', 148),
      });
      title(42, 48, 321, 38, { font: 'Trebuchet MS', weight: 800 });
      role(44, 127, 325, { weight: 700 });
      contact(44, 151, 335, 19, { weight: 600 });
    },
  },
  iso: {
    style: 'Isometric',
    title: 'Axonometric Stack',
    group: 'Type & Grid',
    layout: 'Asymmetrical',
    family: 'Architecture',
    colors: ['#e5ecf4', '#20313f', '#5485a7', '#adbdce'],
    draw: ({ box, mark, title, role, t, rule }) => {
      mark('Axonometric graph', 0, 0, 640, 224, 'isogrid', {
        fill: '#9bb1c4',
        opacity: 0.5,
      });
      mark('Tall extrusion', 49, 23, 130, 158, 'isocube', { fill: '#5a91b2' });
      mark('Low extrusion', 126, 99, 81, 78, 'isocube', { fill: '#73a58d' });
      box('Identity block', 223, 24, 389, 112, '#e5ecf4', { opacity: 0.95 });
      title(235, 45, 355, 43, { font: 'Verdana', weight: 700 });
      role(238, 105, 339);
      rule(232, 141, 362, '#6e8ba6');
      t('email', 234, 161, 199, 13);
      t('phone', 234, 185, 187, 13);
      t('website', 451, 184, 142, 13, { align: 'right' });
    },
  },
  ukiyo: {
    style: 'Ukiyo-e',
    title: 'Tidal Print',
    group: 'Editorial & Heritage',
    layout: 'Split colour',
    family: 'Photography',
    colors: ['#f3e7ce', '#243447', '#a14032', '#376a86'],
    draw: ({ box, mark, glow, title, role, t, rule }) => {
      glow('Vermilion sun', 492, 22, 92, 92, '#ba5945', 0.94);
      mark('Woodblock tide', 359, 76, 279, 140, 'tide', { fill: '#376a86' });
      mark('Sea foam', 395, 105, 240, 102, 'tide', {
        fill: '#688da0',
        opacity: 0.55,
      });
      box('Vermilion seal', 29, 27, 19, 27, '#a74132');
      title(29, 64, 356, 44, { font: 'Georgia', weight: 400 });
      role(32, 122, 321, { font: 'Georgia', italic: true });
      rule(31, 152, 305, '#b78c67');
      t('email', 32, 171, 195, 13, { font: 'Georgia' });
      t('phone', 32, 192, 172, 13, { font: 'Georgia' });
      t('website', 202, 192, 138, 13, { font: 'Georgia', align: 'right' });
    },
  },
  brutal: {
    style: 'Brutalism',
    title: 'Cast Form',
    group: 'Type & Grid',
    layout: 'Modular',
    family: 'Industrial',
    colors: ['#bdbbb2', '#181818', '#353633', '#85877d'],
    draw: ({ box, mark, title, role, t }) => {
      mark('Aggregate texture', 0, 0, 640, 224, 'spray', {
        fill: '#76766c',
        opacity: 0.51,
      });
      box('Structural header', 0, 0, 640, 16, '#222222');
      box('Heavy vertical rib', 418, 16, 10, 208, '#292929');
      box('Black contact block', 428, 16, 212, 208, '#242424');
      box('Keel', 0, 195, 418, 29, '#85877d');
      title(18, 43, 384, 63, { font: 'Impact', weight: 400, spacing: -0.5 });
      role(20, 126, 381, { font: 'Courier New', spacing: 1.1 });
      t('phone', 445, 49, 174, 14, { fill: '#f9f5e7', weight: 800 });
      t('email', 445, 94, 174, 13, { fill: '#f9f5e7' });
      t('website', 445, 145, 174, 13, { fill: '#f9f5e7' });
    },
  },
  bauhausstudy: {
    style: 'Bauhaus',
    title: 'Workshop Study',
    group: 'Type & Grid',
    layout: 'Asymmetrical',
    family: 'Architecture',
    colors: ['#eee8da', '#202223', '#c54732', '#356189'],
    draw: ({ box, mark, glow, title, role, t, rule }) => {
      box('Vertical blue axis', 302, 17, 7, 184, '#365b79');
      mark('Golden lower triangle', 331, 96, 101, 96, 'triangle', {
        fill: '#d6a33e',
        rotation: 90,
      });
      glow('Red wheel', 448, 18, 152, 152, '#bb482f', 1);
      glow('Negative counter', 468, 39, 111, 111, '#eee8da', 1);
      box('Blue baseline block', 442, 174, 154, 28, '#365b79');
      title(26, 35, 250, 43, { font: 'Trebuchet MS', weight: 800 });
      role(28, 100, 247, { spacing: 1.1 });
      rule(28, 127, 240, '#b0a793');
      t('email', 28, 147, 244, 13);
      t('phone', 28, 170, 244, 13);
      t('website', 28, 193, 244, 13);
    },
  },
  midcenturystar: {
    style: 'Mid-century Modern',
    title: 'Atomic Lounge',
    group: 'Editorial & Heritage',
    layout: 'Split colour',
    family: 'Architecture',
    colors: ['#f4ead7', '#302d2a', '#a6563d', '#4c776d'],
    draw: ({ box, mark, glow, title, role, t, rule }) => {
      box('Teal right end', 420, 0, 220, 224, '#4c776d');
      glow('Persimmon ovals', 481, 26, 113, 173, '#bb6547', 1);
      mark('Atomic burst', 441, 39, 171, 147, 'atomic', {
        fill: '#f7e4b4',
        rotation: -10,
      });
      title(26, 26, 374, 47, { font: 'Trebuchet MS', weight: 700 });
      role(29, 94, 369, { font: 'Georgia', italic: true });
      rule(29, 126, 355, '#a68b70');
      t('email', 28, 149, 226, 13);
      t('phone', 28, 177, 226, 13);
      t('website', 256, 176, 128, 13, { align: 'right' });
    },
  },
  nihil: {
    style: 'Nihilism',
    title: 'Void Margin',
    group: 'Type & Grid',
    layout: 'Type led',
    family: 'Typography First',
    colors: ['#101012', '#efefec', '#888886', '#353538'],
    dark: true,
    draw: ({ box, stroke, title, role, t, mark }) => {
      stroke('Unoccupied margin', 29, 20, 370, 124, '#454549');
      mark('Cancellation bar', 29, 140, 370, 4, 'rectangle', {
        fill: '#777774',
      });
      box('Upper crop mark', 615, 19, 2, 45, '#6f6f71');
      title(425, 39, 185, 32, {
        font: 'Courier New',
        weight: 400,
        spacing: -1,
      });
      role(427, 91, 176, { font: 'Courier New', weight: 400 });
      t('phone', 428, 137, 175, 13, { font: 'Courier New', fill: '#c6c6c4' });
      t('email', 29, 178, 226, 13, { font: 'Courier New', fill: '#dededb' });
      t('website', 426, 178, 177, 13, { font: 'Courier New', fill: '#c6c6c4' });
    },
  },
};
