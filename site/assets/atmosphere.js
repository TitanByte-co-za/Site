/* Background uses React Bits Gradient ASCII.
 * Crowd adapted from https://skiper-ui.com/v1/skiper39 and https://codepen.io/zadvorsky/pen/xxwbBQV
 * using Pablo Stanley's Open Peeps (https://www.openpeeps.com/, CC0).
 */
function makeCanvas(className) {
  const canvas = document.createElement('canvas');
  canvas.className = className;
  canvas.setAttribute('aria-hidden', 'true');
  return canvas;
}

/* Gradient ASCII uses the reference WebGL renderer and a static Canvas fallback. */
function setupBackground(reducedMotion) {
  const page = document.documentElement;
  const stages = [document.body, document.querySelector('.hero')].filter(
    Boolean,
  );

  for (const stage of stages) {
    const isPage = stage === document.body;
    const container = document.createElement('div');
    container.className =
      'gradient-ascii gradient-ascii--' + (isPage ? 'page' : 'hero');
    container.setAttribute('aria-hidden', 'true');
    const fallback = makeCanvas('gradient-ascii-fallback');
    container.append(fallback, makeCanvas('gradient-ascii-canvas'));
    stage.classList.add('gradient-ascii-stage');
    stage.prepend(container);

    const light = () => isPage && page.dataset.theme !== 'dark';
    function colors() {
      return light()
        ? ['#4581ed', '#d4e3fb', '#98bcf5', '#6ba9ec']
        : ['#1e3fd8', '#d7e7ff', '#9bceff', '#38bdf8'];
    }
    function drawFallback() {
      const context = fallback.getContext('2d');
      const width = (fallback.width = Math.max(1, container.clientWidth));
      const height = (fallback.height = Math.max(1, container.clientHeight));
      const pale = light();
      const glow = context.createLinearGradient(0, 0, 0, height * 0.65);
      glow.addColorStop(0, pale ? '#729fea9c' : '#5ab3f7bb');
      glow.addColorStop(0.55, pale ? '#658fdf51' : '#164dff66');
      glow.addColorStop(1, '#164dff00');
      context.fillStyle = glow;
      context.fillRect(0, 0, width, height * 0.65);
      context.font = '12px Consolas, monospace';
      context.textBaseline = 'middle';
      context.fillStyle = pale ? '#174b9c' : '#bfe9ff';
      const characters = '=+xX0S8#@';
      for (let row = 0; row * 18 < height * 0.7; row++) {
        const y = row * 18 + 9;
        for (let column = 0; column * 11 < width; column++) {
          const x = column * 11;
          const curve = height * (0.46 + (x / width - 0.5) ** 2 * 0.58);
          const density = Math.max(0, 1 - y / curve);
          const pattern =
            (Math.imul(column + 1, 1597334677) ^
              Math.imul(row + 1, 3812015801)) >>>
            0;
          if (pattern % 100 > 18 + density * 75) continue;
          context.globalAlpha = density * (pale ? 0.56 : 0.8);
          context.fillText(
            characters[(pattern >>> 16) % characters.length],
            x,
            y,
          );
        }
      }
    }

    const fallbackResize = new ResizeObserver(drawFallback);
    fallbackResize.observe(container);
    let renderer;
    function syncTheme() {
      if (renderer) renderer.setPalette(colors(), light());
      if (!container.classList.contains('has-ascii-renderer')) drawFallback();
    }
    page.addEventListener('titanbyte-theme', syncTheme);
    import('/assets/gradient-ascii.js')
      .then(({ mountGradientASCII }) => {
        renderer = mountGradientASCII(
          container,
          colors(),
          reducedMotion,
          light(),
          () => {
            container.classList.remove('has-ascii-renderer');
            fallbackResize.observe(container);
            drawFallback();
          },
        );
        if (renderer) fallbackResize.disconnect();
      })
      .catch(() => drawFallback());
  }
}
function setupCrowd(reducedMotion) {
  const footer = document.querySelector('.footer');
  if (!footer) return;

  const section = document.createElement('div');
  section.className = 'footer-crowd-section wrap';
  const canvas = makeCanvas('footer-crowd');
  const context = canvas.getContext('2d');
  if (!context) return;

  const controls = document.createElement('div');
  controls.className = 'footer-crowd-controls';
  const credit = document.createElement('a');
  credit.href = 'https://skiper-ui.com/v1/skiper39';
  credit.textContent = 'Canvas Crowd by Skiper UI';
  const pause = document.createElement('button');
  pause.type = 'button';
  pause.hidden = true;
  pause.textContent = 'Pause crowd';
  controls.append(credit, pause);
  section.append(canvas, controls);
  footer.append(section);

  const columns = 15;
  const rows = 7;
  const atlas = document.createElement('canvas');
  const atlasContext = atlas.getContext('2d', { willReadFrequently: true });
  let cellWidth = 0;
  let cellHeight = 0;
  let people = [];
  let width = 0;
  let height = 0;
  let visible = false;
  let paused = false;
  let frame = 0;
  let previous = 0;
  let elapsed = 0;

  function paint() {
    if (!cellWidth || !width || !height) return;
    context.clearRect(0, 0, width, height);
    const spriteHeight = height * 0.71;
    const spriteWidth = (spriteHeight * cellWidth) / cellHeight;
    const travel = width + spriteWidth * 2;
    for (const person of people) {
      const clock = elapsed * person.speed;
      const progress = (person.offset + clock / 10) % 1;
      const x =
        (person.direction === 1 ? progress : 1 - progress) * travel -
        spriteWidth;
      const bounce =
        (1 - Math.cos(clock * 4 * Math.PI + person.phase)) *
        spriteHeight *
        0.016;
      const y =
        height -
        spriteHeight +
        person.depth * height * 0.28 -
        height * 0.13 -
        bounce;
      context.save();
      context.translate(x, y);
      context.scale(person.direction, 1);
      context.drawImage(
        atlas,
        (person.sprite % columns) * cellWidth,
        Math.floor(person.sprite / columns) * cellHeight,
        cellWidth,
        cellHeight,
        -spriteWidth / 2,
        0,
        spriteWidth,
        spriteHeight,
      );
      context.restore();
    }
  }

  function resize() {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    const ratio = Math.min(devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(width * ratio));
    canvas.height = Math.max(1, Math.round(height * ratio));
    context.setTransform(ratio, 0, 0, ratio, 0, 0);

    const count = Math.min(
      39,
      Math.max(11, Math.ceil(width / (height * 0.145))),
    );
    people = Array.from({ length: count }, (_, index) => ({
      sprite: (index * 37 + 11) % (columns * rows),
      offset: (index + 0.35) / count,
      speed: 0.55 + ((index * 17) % 23) / 24,
      direction: index % 3 === 0 ? -1 : 1,
      depth: ((index * 13) % 29) / 29,
      phase: index * 1.9,
    })).sort((left, right) => left.depth - right.depth);
    if (visible) paint();
  }

  function animate(now) {
    const dt = Math.min((now - previous) / 1000, 0.06);
    previous = now;
    elapsed += dt;
    paint();
    frame = requestAnimationFrame(animate);
  }

  function sync() {
    cancelAnimationFrame(frame);
    frame = 0;
    pause.hidden = reducedMotion.matches || !cellWidth;
    if (!visible || !cellWidth) return;
    paint();
    if (reducedMotion.matches || paused || document.hidden) return;
    previous = performance.now();
    frame = requestAnimationFrame(animate);
  }

  // Keep the white paper and alpha, mapping dark ink to TitanByte blue.
  function prepareSprites(image) {
    cellWidth = image.naturalWidth / columns / 2;
    cellHeight = image.naturalHeight / rows / 2;
    atlas.width = cellWidth * columns;
    atlas.height = cellHeight * rows;
    atlasContext.drawImage(image, 0, 0, atlas.width, atlas.height);
    const pixels = atlasContext.getImageData(0, 0, atlas.width, atlas.height);
    const blue = getComputedStyle(footer).getPropertyValue('--blue').trim();
    const [red, green, blueChannel] = blue
      .match(/^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i)
      ?.slice(1)
      .map((channel) => parseInt(channel, 16)) || [22, 77, 255];
    for (let index = 0; index < pixels.data.length; index += 4) {
      if (!pixels.data[index + 3]) continue;
      const lightness =
        (pixels.data[index] + pixels.data[index + 1] + pixels.data[index + 2]) /
        765;
      pixels.data[index] = red + (255 - red) * lightness;
      pixels.data[index + 1] = green + (255 - green) * lightness;
      pixels.data[index + 2] = blueChannel + (255 - blueChannel) * lightness;
    }
    atlasContext.putImageData(pixels, 0, 0);
    sync();
  }

  let requested = false;
  new ResizeObserver(resize).observe(canvas);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (visible && !requested) {
      requested = true;
      const image = new Image();
      image.onload = () => prepareSprites(image);
      image.src = '/assets/skiper39-open-peeps.png';
    }
    sync();
  }).observe(canvas);
  pause.addEventListener('click', () => {
    paused = !paused;
    pause.textContent = paused ? 'Play crowd' : 'Pause crowd';
    sync();
  });
  document.addEventListener('visibilitychange', sync);
  reducedMotion.addEventListener('change', sync);
}

export function setupAtmosphere(reducedMotion) {
  if (!('IntersectionObserver' in window && 'ResizeObserver' in window)) return;
  setupBackground(reducedMotion);
  setupCrowd(reducedMotion);
}
