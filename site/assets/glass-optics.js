/* Refraction samples live backdrop pixels. The foreground stays outside the filter. */
const svgNS = 'http://www.w3.org/2000/svg';
const glassSurfaces = [
  '.header',
  '.navlinks',
  '.pagehero',
  '.breadcrumb',
  '.feature',
  '.dashboard',
  '.web-preview',
  '.faq details > summary',
  '.disclosure-hud',
  '.hero-slot',
  '.tile',
  '.prose',
  '.notice',
  '.plan-details',
  '.plan-panel',
  '.cta',
  '[data-optical-glass]',
].join(', ');

function svgElement(name, attributes = {}) {
  const node = document.createElementNS(svgNS, name);
  for (const [key, value] of Object.entries(attributes))
    node.setAttribute(key, value);
  return node;
}

function makeOptics(id) {
  const filter = svgElement('filter', {
    id,
    x: '0%',
    y: '0%',
    width: '100%',
    height: '100%',
    'color-interpolation-filters': 'sRGB',
  });
  const channels = [
    ['red', '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['green', '0 0 0 0 0  0 1 0 0 0  0 0 0 0 0  0 0 0 1 0'],
    ['blue', '0 0 0 0 0  0 0 0 0 0  0 0 1 0 0  0 0 0 1 0'],
  ];
  const maps = channels.map(([channel, matrix]) => {
    const image = svgElement('feImage', {
      x: 0,
      y: 0,
      preserveAspectRatio: 'none',
      result: channel + 'Map',
    });
    const map = svgElement('feDisplacementMap', {
      in: 'SourceGraphic',
      in2: channel + 'Map',
      xChannelSelector: 'R',
      yChannelSelector: 'G',
      result: channel + 'Warp',
    });
    filter.append(
      image,
      map,
      svgElement('feColorMatrix', {
        in: channel + 'Warp',
        type: 'matrix',
        values: matrix,
        result: channel,
      }),
    );
    return { image, map };
  });
  const glare = svgElement('feImage', {
    x: 0,
    y: 0,
    preserveAspectRatio: 'none',
    result: 'glare',
  });
  filter.append(
    svgElement('feBlend', {
      in: 'red',
      in2: 'green',
      mode: 'screen',
      result: 'redGreen',
    }),
    svgElement('feBlend', {
      in: 'redGreen',
      in2: 'blue',
      mode: 'screen',
      result: 'light',
    }),
    glare,
    svgElement('feComposite', { in: 'glare', in2: 'light', operator: 'over' }),
  );
  return { filter, glare, maps };
}

/* Convex front face and flat exit plane, ported from the supplied optical model. */
function drawSurface(canvas, width, height, radius) {
  const ratio = Math.min(0.65, 410 / width, 280 / height);
  const columns = (canvas.width = Math.max(8, Math.round(width * ratio)));
  const rows = (canvas.height = Math.max(8, Math.round(height * ratio)));
  const context = canvas.getContext('2d');
  const layers = Array.from({ length: 4 }, () =>
    context.createImageData(columns, rows),
  );
  const indices = [1.508, 1.519, 1.535];
  const halfWidth = width / 2,
    halfHeight = height / 2;
  const size = Math.min(width, height);
  const bevel = Math.min(54, Math.max(9, size * 0.32));
  const slab = Math.min(47, Math.max(7, size * 0.29));
  const gap = Math.min(34, Math.max(4, size * 0.18));
  const extent = Math.min(size * 0.46, slab * 2.4);

  function remap(position, offset, limit) {
    const bounded = Math.max(-extent, Math.min(extent, offset));
    const sample = position + bounded;
    return (
      Math.max(
        0,
        Math.min(
          limit,
          sample < 0 ? -sample : sample > limit ? 2 * limit - sample : sample,
        ),
      ) - position
    );
  }

  for (let row = 0; row < rows; row++) {
    const py = ((row + 0.5) / rows) * height;
    const y = py - halfHeight;
    const qy = Math.abs(y) - (halfHeight - radius);
    for (let column = 0; column < columns; column++) {
      const px = ((column + 0.5) / columns) * width;
      const x = px - halfWidth;
      const qx = Math.abs(x) - (halfWidth - radius);
      const ox = Math.max(0, qx),
        oy = Math.max(0, qy);
      const corner = Math.hypot(ox, oy);
      const distance = Math.max(
        0,
        radius - corner - Math.min(Math.max(qx, qy), 0),
      );
      const t = Math.min(distance / bevel, 1);
      const slope = (1 - t) ** 1.55 * 2.6;
      const dx = (corner ? ox / corner : Number(qx > qy)) * Math.sign(x);
      const dy = (corner ? oy / corner : Number(qx <= qy)) * Math.sign(y);
      let nx = dx * slope + (0.085 * x) / halfWidth;
      let ny = dy * slope + (0.085 * y) / halfHeight;
      const nz = 1 / Math.hypot(nx, ny, 1);
      nx *= nz;
      ny *= nz;
      const thickness = slab * (0.55 + 0.45 * t * t * (3 - 2 * t));
      const reflectedX = 2 * nz * nx,
        reflectedY = 2 * nz * ny,
        reflectedZ = 2 * nz * nz - 1;
      const fresnel = 0.042 + 0.958 * (1 - nz) ** 5;
      const pixel = (row * columns + column) * 4;

      for (const [channel, ior] of indices.entries()) {
        const eta = 1 / ior;
        const front = eta * nz - Math.sqrt(1 - eta * eta * (1 - nz * nz));
        const insideX = front * nx,
          insideY = front * ny,
          insideZ = -eta + front * nz;
        const exitX = ior * insideX,
          exitY = ior * insideY;
        const exitSquared = 1 - exitX * exitX - exitY * exitY;
        const reflectedWeight = exitSquared <= 0 ? 0.94 : fresnel;
        const exitZ = Math.max(0.2, Math.sqrt(Math.max(0, exitSquared)));
        const lightPathX =
          (thickness * insideX) / Math.max(0.12, -insideZ) +
          (gap * exitX) / exitZ;
        const lightPathY =
          (thickness * insideY) / Math.max(0.12, -insideZ) +
          (gap * exitY) / exitZ;
        const sampleX =
          lightPathX * (1 - reflectedWeight) +
          reflectedX * slab * 1.35 * reflectedWeight;
        const sampleY =
          lightPathY * (1 - reflectedWeight) +
          reflectedY * slab * 1.35 * reflectedWeight;
        const data = layers[channel].data;
        data[pixel] = 127.5 + (127.5 * remap(px, sampleX, width)) / extent;
        data[pixel + 1] = 127.5 + (127.5 * remap(py, sampleY, height)) / extent;
        data[pixel + 2] = 128;
        data[pixel + 3] = 255;
      }

      const key = Math.max(
        0,
        (-0.44 * reflectedX - 0.65 * reflectedY + 0.8 * reflectedZ) / 1.12,
      );
      const fill = Math.max(
        0,
        0.72 * reflectedX + 0.35 * reflectedY + 0.6 * reflectedZ,
      );
      const rim =
        Math.exp(-(((distance - 1.2) / 1.65) ** 2)) *
        Math.max(0.03, 0.35 - 0.28 * nx - 0.4 * ny);
      const glare = layers[3].data;
      glare[pixel] = 216;
      glare[pixel + 1] = 234;
      glare[pixel + 2] = 255;
      glare[pixel + 3] =
        255 *
        Math.min(
          0.65,
          0.35 * key ** 28 + 0.17 * fill ** 40 + 0.62 * rim + 0.09 * fresnel,
        );
    }
  }
  const images = layers.map((layer) => {
    context.putImageData(layer, 0, 0);
    return canvas.toDataURL('image/png');
  });
  return { images, scale: 2 * extent };
}

export function setupGlass() {
  if (
    !CSS.supports('backdrop-filter', 'url("#sample")') ||
    !('ResizeObserver' in window) ||
    !('IntersectionObserver' in window)
  )
    return;

  const library = svgElement('svg', {
    width: 0,
    height: 0,
    'aria-hidden': 'true',
    focusable: 'false',
  });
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
    const radius = Math.min(
      parseFloat(getComputedStyle(panel).borderTopLeftRadius) || 0,
      width / 2,
      height / 2,
    );
    const key = width + ':' + height + ':' + Math.round(radius);
    if (surface.last === key) return;
    surface.last = key;
    if (!maps.has(key)) {
      if (maps.size > 45) maps.delete(maps.keys().next().value);
      maps.set(key, drawSurface(buffer, width, height, radius));
    }

    const optics = maps.get(key);
    const applyImage = (image, href) => {
      image.setAttribute('href', href);
      image.setAttribute('width', width);
      image.setAttribute('height', height);
    };
    for (const [channel, { image, map }] of surface.maps.entries()) {
      applyImage(image, optics.images[channel]);
      map.setAttribute('scale', optics.scale.toFixed(2));
    }
    applyImage(surface.glare, optics.images[3]);
  }

  const resize = new ResizeObserver((entries) => {
    for (const entry of entries) update(entry.target);
  });
  const visible = new IntersectionObserver(
    (entries) => {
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
    },
    { rootMargin: '90px 0px' },
  );

  for (const panel of document.querySelectorAll(glassSurfaces))
    visible.observe(panel);
}
