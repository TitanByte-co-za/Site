/* Refraction samples live backdrop pixels. The foreground stays outside the filter. */
const svgNS = 'http://www.w3.org/2000/svg';
const glassSurfaces = [
  '.header', '.navlinks', '.pagehero', '.breadcrumb', '.feature', '.dashboard',
  '.web-preview', '.faq details > summary', '.disclosure-hud', '.hero-slot',
  '.tile', '.prose', '.notice', '.plan-details', '.plan-panel', '.cta'
].join(', ');

function svgElement(name, attributes = {}) {
  const node = document.createElementNS(svgNS, name);
  for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
  return node;
}

function makeOptics(id) {
  const filter = svgElement('filter', {
    id, x: '0%', y: '0%', width: '100%', height: '100%',
    'color-interpolation-filters': 'sRGB'
  });
  const image = svgElement('feImage', { x: 0, y: 0, preserveAspectRatio: 'none', result: 'surface' });
  const channels = [
    ['red', 1.09, '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['green', 1, '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['blue', .90, '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0']
  ];
  filter.append(image);
  const maps = channels.map(([channel, factor, matrix]) => {
    const map = svgElement('feDisplacementMap', {
      in: 'SourceGraphic', in2: 'surface', xChannelSelector: 'R',
      yChannelSelector: 'G', result: channel + 'Warp'
    });
    filter.append(map, svgElement('feColorMatrix', {
      in: channel + 'Warp', type: 'matrix', values: matrix, result: channel
    }));
    return { map, factor };
  });
  filter.append(
    svgElement('feBlend', { in: 'red', in2: 'green', mode: 'screen', result: 'redGreen' }),
    svgElement('feBlend', { in: 'redGreen', in2: 'blue', mode: 'screen' })
  );
  return { filter, image, maps };
}

function drawSurface(canvas, width, height, radius) {
  const ratio = Math.min(.72, 480 / width, 360 / height);
  const columns = canvas.width = Math.max(8, Math.round(width * ratio));
  const rows = canvas.height = Math.max(8, Math.round(height * ratio));
  const context = canvas.getContext('2d');
  const pixels = context.createImageData(columns, rows);
  const halfW = width / 2;
  const halfH = height / 2;
  const shoulder = Math.max(11, Math.min(52, height * .35, width * .24));
  for (let row = 0; row < rows; row++) {
    const y = (row + .5) / rows * height - halfH;
    const qy = Math.abs(y) - (halfH - radius);
    for (let column = 0; column < columns; column++) {
      const x = (column + .5) / columns * width - halfW;
      const qx = Math.abs(x) - (halfW - radius);
      const ox = Math.max(0, qx);
      const oy = Math.max(0, qy);
      const corner = Math.hypot(ox, oy);
      const depth = radius - corner - Math.min(Math.max(qx, qy), 0);
      // The curved bevel turns more strongly close to the rim than in the center.
      const edge = Math.max(0, Math.min(1, 1 - depth / shoulder));
      const bend = .429 * (edge ** 1.42);
      const nx = corner > 0 ? ox / corner : Number(qx > qy);
      const ny = corner > 0 ? oy / corner : Number(qx <= qy);
      const i = (row * columns + column) * 4;
      const centerWeight = .055 * (1 - edge);
      pixels.data[i] = 127.5 - 255 * (bend * nx * Math.sign(x) + centerWeight * x / halfW);
      pixels.data[i + 1] = 127.5 - 255 * (bend * ny * Math.sign(y) + centerWeight * y / halfH);
      pixels.data[i + 2] = 128;
      pixels.data[i + 3] = 255;
    }
  }
  context.putImageData(pixels, 0, 0);
  return canvas.toDataURL('image/png');
}

export function setupGlass() {
  if (!CSS.supports('backdrop-filter', 'url("#sample")') || !('ResizeObserver' in window) ||
      !('IntersectionObserver' in window)) return;

  const library = svgElement('svg', { width: 0, height: 0, 'aria-hidden': 'true', focusable: 'false' });
  library.classList.add('glass-optics');
  const defs = svgElement('defs');
  library.append(defs);
  document.body.prepend(library);
  const buffer = document.createElement('canvas');
  const surfaces = new Map();
  const maps = new Map();
  let serial = 0;

  function update(panel) {
    const surface = surfaces.get(panel);
    const width = panel.offsetWidth;
    const height = panel.offsetHeight;
    if (!width || !height) return;
    const radius = Math.min(parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0, width / 2, height / 2);
    const key = width + ':' + height + ':' + Math.round(radius);
    if (surface.last === key) return;
    surface.last = key;
    if (!maps.has(key)) {
      if (maps.size > 45) maps.delete(maps.keys().next().value);
      maps.set(key, drawSurface(buffer, width, height, radius));
    }

    const strength = Math.min(104, Math.max(24, Math.min(width, height) * .81));
    surface.image.setAttribute('href', maps.get(key));
    surface.image.setAttribute('width', width);
    surface.image.setAttribute('height', height);
    for (const { map, factor } of surface.maps) map.setAttribute('scale', (strength * factor).toFixed(2));
  }

  const resize = new ResizeObserver(entries => {
    for (const entry of entries) update(entry.target);
  });
  const visible = new IntersectionObserver(entries => {
    for (const entry of entries) {
      const panel = entry.target;
      if (!entry.isIntersecting) continue;
      visible.unobserve(panel);
      const id = 'titanbyte-lens-' + ++serial;
      const optics = makeOptics(id);
      defs.append(optics.filter);
      surfaces.set(panel, optics);
      panel.style.setProperty('--glass-refraction', 'url("#' + id + '")');
      panel.classList.add('has-liquid-glass');
      resize.observe(panel);
      update(panel);
    }
  }, { rootMargin: '90px 0px' });

  for (const panel of document.querySelectorAll(glassSurfaces)) visible.observe(panel);
}
