const menu = document.querySelector('.menu');
const nav = document.querySelector('.navlinks');
if (menu && nav) {
  menu.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    menu.setAttribute('aria-expanded', String(open));
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      nav.classList.remove('open');
      menu.setAttribute('aria-expanded', 'false');
    }
  });
}
const enquiryForm = document.querySelector('#enquiry-form');
if (enquiryForm) {
  if (new URLSearchParams(location.search).get('product') === 'studio-bundle') {
    import('/assets/bundle-options.mjs')
      .then(({ prefillBundleEnquiry }) =>
        prefillBundleEnquiry(enquiryForm, new URLSearchParams(location.search)),
      )
      .catch(() => {});
  }
  const name = enquiryForm.elements.namedItem('Name');
  const email = enquiryForm.elements.namedItem('Email');
  const phone = enquiryForm.elements.namedItem('Phone');
  const status = document.querySelector('#form-status');
  const submit = enquiryForm.querySelector('[type="submit"]');
  let intakeConfig = null;

  function validateContact() {
    const phoneNumber = phone.value.trim();
    email.required = !phoneNumber;
    phone.setCustomValidity(
      phoneNumber && phoneNumber.replace(/\D/g, '').length < 7
        ? 'Enter a phone number with at least seven digits.'
        : '',
    );
    name.setCustomValidity(
      name.value && !name.value.trim() ? 'Enter your name.' : '',
    );
  }

  enquiryForm.addEventListener('input', () => {
    validateContact();
    status.textContent = '';
  });
  enquiryForm.addEventListener('change', validateContact);
  window.addEventListener('pageshow', validateContact);
  validateContact();
  fetch('/api/company/enquiries/config')
    .then((response) => response.json())
    .then((config) => {
      intakeConfig = config.enabled ? config : null;
      if (intakeConfig) {
        const consent = document.createElement('label');
        consent.className = 'plan-consent';
        consent.innerHTML =
          '<input type="checkbox" name="privacyAcknowledged" required> I have read the <a href="/legal/privacy/">Privacy Notice</a> and agree to TitanByte using these details to respond to my enquiry.';
        enquiryForm.querySelector('.plan-submit').before(consent);
        const version = document.createElement('input');
        version.type = 'hidden';
        version.name = 'privacyNoticeVersion';
        version.value = config.privacyNoticeVersion;
        enquiryForm.append(version);
        submit.querySelector('span')?.remove();
        submit.firstChild.textContent = 'Send enquiry ';
        enquiryForm.querySelector('.plan-submit p').textContent =
          'Your enquiry will be securely submitted to TitanByte.';
      }
    })
    .catch(() => {})
    .finally(() => {
      submit.disabled = false;
    });

  enquiryForm.addEventListener('submit', (event) => {
    event.preventDefault();
    validateContact();
    if (!enquiryForm.reportValidity()) return;

    if (intakeConfig) {
      submit.disabled = true;
      status.textContent = 'Submitting your enquiry…';
      const values = Object.fromEntries(new FormData(enquiryForm));
      const payload = {
        name: values.Name,
        email: values.Email,
        phone: values.Phone,
        service: values.Service,
        goal: values.Goal,
        business: values.Business,
        budget: values.Budget,
        requirements: values.Requirements,
        privacyAcknowledged: Boolean(values.privacyAcknowledged),
        privacyNoticeVersion: values.privacyNoticeVersion,
        website: values.website,
      };
      fetch('/api/company/enquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
        .then(async (response) => {
          const result = await response.json();
          if (!response.ok)
            throw new Error(
              result.error || 'The enquiry could not be submitted.',
            );
          return result;
        })
        .then((result) => {
          status.textContent = result.reference
            ? 'Thank you. Your enquiry reference is ' + result.reference + '.'
            : 'Thank you.';
          enquiryForm.reset();
        })
        .catch((error) => {
          status.textContent =
            error.message + ' You can still email sha-lai@titanbyte.co.za.';
        })
        .finally(() => {
          submit.disabled = false;
        });
      return;
    }

    const brief = Array.from(new FormData(enquiryForm), ([label, value]) => [
      label,
      value.trim(),
    ])
      .filter(([, value]) => value)
      .map(([label, value]) => label + ': ' + value)
      .join('\n\n');
    const recipient = enquiryForm.dataset.email;
    if (recipient) {
      location.href =
        'mailto:' +
        recipient +
        '?subject=' +
        encodeURIComponent('TitanByte project enquiry') +
        '&body=' +
        encodeURIComponent(brief);
      status.textContent = 'Send the prepared enquiry from your email app.';
    } else {
      const url = URL.createObjectURL(
        new Blob([brief], { type: 'text/plain' }),
      );
      const download = document.createElement('a');
      download.href = url;
      download.download = 'TitanByte-project-brief.txt';
      download.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      status.textContent =
        'Project brief downloaded. No information has been transmitted.';
    }
  });
}

/* Static-site adaptations of Skiper UI's Hover Members and Text Roll. */
function makeRollWord(value, start = 0) {
  const word = document.createElement('span');
  word.className = 'roll-word';
  word.setAttribute('aria-hidden', 'true');
  for (const [index, letter] of Array.from(value).entries()) {
    const character = document.createElement('span');
    character.className = 'roll-char';
    character.style.setProperty(
      '--roll-delay',
      Math.min((start + index) * 17, 170) + 'ms',
    );
    character.dataset.letter = letter;
    const part = document.createElement('span');
    part.textContent = letter;
    character.append(part);
    word.append(character);
  }
  return word;
}

function setupHeroPreview() {
  const slots = document.querySelector('.hero-slots');
  if (!slots) return;

  const display = document.querySelector('.hero-display');
  const preview = display.querySelector('.hero-hover-title');
  const headingLines = Array.from(
    display.querySelectorAll('h1 .hero-title-line'),
  );
  let selected = null;
  let shown = null;

  function fitTitles() {
    const width = display.clientWidth;
    if (!width) return;

    const previewLines = Array.from(preview.children);
    for (const line of [...headingLines, ...previewLines]) {
      const fittedWidth = Math.min(line.offsetWidth, width);
      line.style.setProperty(
        '--line-fit',
        fittedWidth / Math.max(1, line.offsetWidth),
      );
      if (line === previewLines[0] && shown) {
        const slot = shown.getBoundingClientRect();
        const slotCenter =
          slot.left + slot.width / 2 - display.getBoundingClientRect().left;
        const reach = fittedWidth * 0.42;
        const aligned = Math.max(
          slotCenter - reach,
          Math.min(width / 2, slotCenter + reach),
        );
        const center = Math.max(
          fittedWidth / 2,
          Math.min(width - fittedWidth / 2, aligned),
        );
        line.style.setProperty('--line-center', center + 'px');
      }
    }
  }

  display.classList.add('is-fitted');
  fitTitles();
  document.fonts?.ready.then(fitTitles);
  if ('ResizeObserver' in window)
    new ResizeObserver(fitTitles).observe(display);
  else window.addEventListener('resize', fitTitles);

  function show(slot) {
    if (slot === shown) return;
    shown = slot;
    display.classList.toggle('has-preview', Boolean(slot));
    preview.replaceChildren();
    if (slot) {
      const title = slot.getAttribute('aria-label');
      const split = title.lastIndexOf(' ');
      const lines =
        split > 0 ? [title.slice(0, split), title.slice(split + 1)] : [title];
      let offset = 0;
      for (const value of lines) {
        const line = document.createElement('span');
        line.className = 'hero-title-line';
        for (const word of value.split(' ')) {
          if (line.childNodes.length) line.append(' ');
          line.append(makeRollWord(word, offset));
          offset += word.length;
        }
        if (preview.childNodes.length) preview.append(' ');
        preview.append(line);
      }
      fitTitles();
    }
  }

  function select(slot) {
    selected?.setAttribute('aria-pressed', 'false');
    selected = slot;
    selected?.setAttribute('aria-pressed', 'true');
    show(selected);
  }

  for (const slot of slots.querySelectorAll('.hero-slot')) {
    slot.addEventListener('pointerenter', (event) => {
      if (event.pointerType !== 'touch') show(slot);
    });
    slot.addEventListener('focus', () => {
      if (slot.matches(':focus-visible')) show(slot);
    });
    slot.addEventListener('click', () =>
      select(selected === slot ? null : slot),
    );
  }
  slots.addEventListener('pointerleave', () => show(selected));
  slots.addEventListener('focusout', (event) => {
    if (!slots.contains(event.relatedTarget)) show(selected);
  });
  slots.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') select(null);
  });
}

const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* React Bits Fade Content-style viewport reveals, with the existing navigation roll. */
function setupTextMotion() {
  const rollLinks = '.header a, .footer a, .tabs a, .breadcrumb a';
  const skipText =
    'h1,h2,h3,h4,h5,h6,script,style,noscript,svg,option,textarea,' +
    '[aria-hidden="true"]:not(.sidebar),.partner-mark,[role="status"],[aria-live],.skip,.menu';
  const observer = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        entry.target.classList.add('is-visible');
        observer.unobserve(entry.target);
      }
    },
    { threshold: 0.12 },
  );

  const walker = document.createTreeWalker(
    document.body,
    NodeFilter.SHOW_TEXT,
    {
      acceptNode(node) {
        return node.textContent.trim() && !node.parentElement.closest(skipText)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      },
    },
  );
  const nodes = [];
  while (walker.nextNode()) nodes.push(walker.currentNode);

  for (const node of nodes) {
    const value = node.textContent;
    const link = node.parentElement.closest(rollLinks);
    if (link) {
      link.classList.add('roll-link');
      if (!link.hasAttribute('aria-label'))
        link.setAttribute('aria-label', link.textContent.trim());
    }

    const caption = document.createElement('span');
    caption.className = 'fade-copy';
    if (link) {
      for (const token of value.split(/(\s+)/)) {
        caption.append(token.trim() ? makeRollWord(token) : token);
      }
    } else {
      caption.textContent = value;
    }
    node.replaceWith(caption);
    observer.observe(caption);
  }
}

/* Scroll Velocity behavior using actual logo-list widths and a smoothed scroll delta. */
function setupPartnerMotion() {
  const partners = document.querySelector('.partners');
  if (!partners) return;

  const toggle = partners.querySelector('.partner-toggle');
  const lanes = Array.from(
    partners.querySelectorAll('.partner-lane'),
    (lane) => ({
      lane,
      track: lane.querySelector('.partner-track'),
      list: lane.querySelector('.partner-list'),
      speed: Number(lane.dataset.speed),
      distance: 0,
      position: 0,
    }),
  );

  let visible = false;
  let paused = false;
  let frame = 0;
  let lastTime = 0;
  let lastScroll = window.scrollY;
  let velocity = 0;

  function measure() {
    if (reducedMotion.matches) return;
    for (const row of lanes) {
      const width = row.list.getBoundingClientRect().width;
      if (!width) continue;
      row.distance = width;
      const copies = Math.ceil(row.lane.clientWidth / width) + 1;
      while (row.track.children.length > copies)
        row.track.lastElementChild.remove();
      while (row.track.children.length < copies) {
        const duplicate = row.list.cloneNode(true);
        duplicate.setAttribute('aria-hidden', 'true');
        row.track.append(duplicate);
      }
    }
  }

  function tick(time) {
    const dt = Math.min((time - lastTime) / 1000, 0.05);
    lastTime = time;
    const scroll = window.scrollY;
    const delta = dt ? (scroll - lastScroll) / dt : 0;
    lastScroll = scroll;
    velocity +=
      (Math.max(-2600, Math.min(2600, delta)) - velocity) * Math.min(dt * 8, 1);
    for (const row of lanes) {
      if (!row.distance) continue;
      const pace = 1 + Math.max(-0.55, Math.min(0.65, velocity / 1300));
      row.position =
        (((row.position + row.speed * pace * dt) % row.distance) +
          row.distance) %
        row.distance;
      row.track.style.transform = 'translate3d(' + -row.position + 'px,0,0)';
    }
    frame = requestAnimationFrame(tick);
  }

  function syncPlayback() {
    if (visible && !paused && !reducedMotion.matches) {
      if (frame) return;
      lastTime = performance.now();
      lastScroll = window.scrollY;
      velocity = 0;
      frame = requestAnimationFrame(tick);
    } else {
      cancelAnimationFrame(frame);
      frame = 0;
    }
  }

  function syncPreference() {
    const animate = !reducedMotion.matches;
    partners.classList.toggle('is-animated', animate);
    toggle.hidden = !animate;
    if (animate) measure();
    else {
      for (const row of lanes) {
        while (row.track.children.length > 1)
          row.track.lastElementChild.remove();
        row.track.style.transform = '';
      }
    }
    syncPlayback();
  }

  toggle.addEventListener('click', () => {
    paused = !paused;
    toggle.toggleAttribute('data-paused', paused);
    toggle.setAttribute(
      'aria-label',
      paused ? 'Resume partner logo animation' : 'Pause partner logo animation',
    );
    syncPlayback();
  });
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    syncPlayback();
  }).observe(partners);
  const sizes = new ResizeObserver(measure);
  for (const row of lanes) {
    sizes.observe(row.lane);
    sizes.observe(row.list);
  }
  reducedMotion.addEventListener('change', syncPreference);
  syncPreference();
}

function setupDisclosures() {
  for (const disclosure of document.querySelectorAll('main details')) {
    const summary = disclosure.querySelector('summary');
    if (!summary) continue;

    const label = document.createElement('span');
    label.append(...summary.childNodes);
    summary.append(label);
    const panel =
      disclosure.querySelector('.plan-details-fields') ||
      document.createElement('div');
    if (!panel.parentElement) {
      while (summary.nextSibling) panel.append(summary.nextSibling);
      disclosure.append(panel);
    }
    panel.classList.add('disclosure-hud');
    disclosure.classList.add('has-disclosure-hud');
  }
}

function setupPointerFollower() {
  const finePointer = matchMedia('(any-pointer: fine)');
  const dot = document.createElement('div');
  dot.className = 'pointer-follower';
  dot.setAttribute('aria-hidden', 'true');
  document.body.append(dot);
  let frame = 0;
  let visible = false;
  let x = 0;
  let y = 0;
  let vx = 0;
  let vy = 0;
  let targetX = 0;
  let targetY = 0;

  function move() {
    vx = (vx + (targetX - x) * 0.16) * 0.66;
    vy = (vy + (targetY - y) * 0.16) * 0.66;
    x += vx;
    y += vy;
    dot.style.transform = 'translate3d(' + x + 'px,' + y + 'px,0)';
    const unsettled =
      Math.abs(targetX - x) +
        Math.abs(targetY - y) +
        Math.abs(vx) +
        Math.abs(vy) >
      0.35;
    frame = unsettled && visible ? requestAnimationFrame(move) : 0;
  }

  function hide() {
    visible = false;
    dot.classList.remove('is-visible');
    cancelAnimationFrame(frame);
    frame = 0;
  }

  document.addEventListener(
    'pointermove',
    (event) => {
      if (
        !finePointer.matches ||
        reducedMotion.matches ||
        event.pointerType !== 'mouse' ||
        event.target.closest('input,select,textarea,[contenteditable]')
      ) {
        hide();
        return;
      }
      targetX = event.clientX;
      targetY = event.clientY;
      dot.classList.toggle(
        'is-over-action',
        Boolean(event.target.closest('a,button,summary')),
      );
      if (!visible) {
        visible = true;
        x = targetX;
        y = targetY;
        vx = vy = 0;
        dot.classList.add('is-visible');
      }
      if (!frame) frame = requestAnimationFrame(move);
    },
    { passive: true },
  );
  document.documentElement.addEventListener('pointerleave', hide);
  window.addEventListener('blur', hide);
  reducedMotion.addEventListener('change', hide);
}

function revealPage() {
  const page = document.documentElement;
  if (!page.classList.contains('has-site-entry')) return;

  const curtain = document.querySelector('.site-entry');
  requestAnimationFrame(() =>
    requestAnimationFrame(() => page.classList.add('site-entry-ready')),
  );
  curtain.addEventListener('animationend', (event) => {
    if (event.target === curtain)
      page.classList.remove('has-site-entry', 'site-entry-ready');
  });
}

function setupTheme() {
  const page = document.documentElement;
  const button = document.querySelector('.theme-toggle');
  if (!button) return;

  function apply(theme) {
    const dark = theme === 'dark';
    page.dataset.theme = theme;
    button.setAttribute('aria-pressed', String(dark));
    document
      .querySelector('meta[name="theme-color"]')
      ?.setAttribute('content', dark ? '#111724' : '#e8ebef');
    page.dispatchEvent(new Event('titanbyte-theme'));
  }

  button.addEventListener('click', () => {
    const theme = page.dataset.theme === 'dark' ? 'light' : 'dark';
    apply(theme);
    try {
      localStorage.setItem('titanbyte-theme', theme);
    } catch {}
  });
  window.addEventListener('storage', (event) => {
    if (event.key === 'titanbyte-theme')
      apply(event.newValue === 'dark' ? 'dark' : 'light');
  });
  function restore() {
    let theme = page.dataset.theme;
    try {
      theme = localStorage.getItem('titanbyte-theme') || theme;
    } catch {}
    apply(theme === 'dark' ? 'dark' : 'light');
  }
  window.addEventListener('pageshow', restore);
  restore();
  button.hidden = false;
}

// Give preview documents a new cache key as well as their shared assets.
function setupPreviewLinks() {
  if (location.origin !== 'http://127.0.0.1:8080' || !document.currentScript)
    return;
  const revision = new URL(document.currentScript.src).searchParams.get('v');
  if (!revision) return;

  for (const link of document.querySelectorAll(
    'a[href^="/"]:not([href^="//"])',
  )) {
    const target = new URL(link.href);
    if (!target.pathname.endsWith('/') && !target.pathname.endsWith('.html'))
      continue;
    target.searchParams.set('preview', revision);
    link.href = target.pathname + target.search + target.hash;
  }
}

function setupAccountLink() {
  const link = document.querySelector('.account-link');
  if (!link) return;
  async function sync() {
    try {
      const response = await fetch('/api/session');
      const session = response.ok && (await response.json());
      const caption = session?.username ? 'Profile' : 'Log in';
      const label = link.querySelector('.fade-copy');
      if (label) {
        label.textContent = caption;
        label.classList.add('is-visible');
        link.setAttribute('aria-label', caption);
      } else link.textContent = caption;
    } catch {}
  }
  window.addEventListener('pageshow', sync);
}

function loadAtmosphere() {
  import('/assets/glass-optics.js?v=tools-preview-6')
    .then(({ setupGlass }) => setupGlass())
    .catch((error) =>
      console.warn('TitanByte glass effects could not load.', error),
    );
  import('/assets/atmosphere.js?v=tools-preview-6')
    .then(({ setupAtmosphere }) => setupAtmosphere(reducedMotion))
    .catch((error) =>
      console.warn('TitanByte decorative effects could not load.', error),
    );
}

setupTheme();
setupPreviewLinks();
setupAccountLink();
setupDisclosures();
revealPage();
setupPointerFollower();
if ('requestIdleCallback' in window)
  requestIdleCallback(loadAtmosphere, { timeout: 900 });
else window.addEventListener('load', loadAtmosphere, { once: true });

setupHeroPreview();
if ('IntersectionObserver' in window && 'ResizeObserver' in window) {
  setupTextMotion();
  setupPartnerMotion();
}
