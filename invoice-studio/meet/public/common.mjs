export const $ = (selector, root = document) => root.querySelector(selector);
export const app = $('#meet-app');
export const date = (value) =>
  new Intl.DateTimeFormat('en-ZA', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(value);
export function el(tag, attributes = {}, ...children) {
  const node = document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value == null || value === false) continue;
    if (name === 'class') node.className = value;
    else if (name.startsWith('on')) node.addEventListener(name.slice(2), value);
    else node.setAttribute(name, value === true ? '' : value);
  }
  node.append(
    ...children.flat().filter((value) => value != null && value !== false),
  );
  return node;
}
export const button = (label, click, classes = '', attrs = {}) =>
  el(
    'button',
    { type: 'button', class: classes, onclick: click, ...attrs },
    label,
  );
export const link = (label, href, classes = '') =>
  el('a', { href, class: classes }, label);
export const field = (label, control) =>
  el('label', {}, el('span', {}, label), control);
export function select(label, name, options, selected) {
  const control = el(
    'select',
    { name },
    options.map(([key, title]) => el('option', { value: key }, title)),
  );
  if (selected != null) control.value = selected;
  return field(label, control);
}
export function input(label, name, type = 'text', options = {}) {
  const control = el('input', { name, type, ...options });
  return field(label, control);
}
export const check = (label, name, value = false) =>
  el(
    'label',
    { class: 'meet-check' },
    el('input', { type: 'checkbox', name, checked: value }),
    label,
  );
export const login = (path) =>
  '/account/?next=meet&return=' + encodeURIComponent(path);
export async function api(path, body, headers = {}) {
  const response = await fetch('/api/meet' + path, {
    ...(body === undefined
      ? {}
      : {
          method: 'POST',
          body: JSON.stringify(body),
          headers: { 'Content-Type': 'application/json', ...headers },
        }),
    credentials: 'same-origin',
    cache: 'no-store',
  });
  if (response.status === 204) return null;
  const result = await response.json();
  if (!response.ok)
    throw Object.assign(
      new Error(result.error || 'Meet could not complete this request.'),
      { code: result.code, status: response.status },
    );
  return result;
}
export function status(text, kind = '') {
  const notice = $('#meet-status');
  notice.hidden = !text;
  notice.textContent = text;
  notice.dataset.kind = kind;
}
export async function act(action, control) {
  if (control) control.disabled = true;
  try {
    return await action();
  } catch (error) {
    status(error.message || 'Something went wrong. Try again.', 'error');
  } finally {
    if (control) control.disabled = false;
  }
}
export function heading(title, description) {
  return el(
    'div',
    { class: 'meet-heading' },
    el('h1', {}, title),
    description && el('p', {}, description),
  );
}
export function invitation(r) {
  const url = r.invite || location.origin + '/meet/room/' + r.id;
  const text = r.title + '\n' + date(r.scheduled) + '\n' + url;
  const copy = (what, label) =>
    button(label, () =>
      act(async () => {
        await navigator.clipboard.writeText(what);
        status(label.replace('Copy', 'Copied') + '.');
      }),
    );
  function calendar() {
    const utc = (n) => new Date(n).toISOString().replace(/[-:]|\.\d{3}/g, '');
    const ics = (value) =>
      String(value)
        .replace(/\\/g, '\\\\')
        .replace(/[\r\n]+/g, '\\n')
        .replace(/,/g, '\\,')
        .replace(/;/g, '\\;');
    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//TitanByte//Meet//EN',
      'BEGIN:VEVENT',
      'UID:' + r.id + '@titanbyte.co.za',
      'DTSTAMP:' + utc(Date.now()),
      'DTSTART:' + utc(r.scheduled),
      'DTEND:' + utc(Math.min(r.expires, r.scheduled + 3600000)),
      'SUMMARY:' + ics(r.title),
      'DESCRIPTION:' + ics(text),
      'URL:' + url,
      'END:VEVENT',
      'END:VCALENDAR',
    ];
    const href = URL.createObjectURL(
      new Blob([lines.join('\r\n') + '\r\n'], {
        type: 'text/calendar;charset=utf-8',
      }),
    );
    el('a', { href, download: 'titanbyte-meet.ics' }).click();
    setTimeout(() => URL.revokeObjectURL(href), 30000);
  }
  return el(
    'div',
    { class: 'meet-invite' },
    field('Invitation link', el('input', { readonly: true, value: url })),
    el(
      'div',
      { class: 'meet-actions' },
      copy(url, 'Copy link'),
      copy(r.id, 'Copy meeting ID'),
      copy(text, 'Copy invitation text'),
      button('Download calendar invite', calendar),
      navigator.share &&
        button('Share', () =>
          act(() => navigator.share({ title: r.title, text: r.title, url })),
        ),
    ),
  );
}
const theme = $('#meet-theme');
function paint(value) {
  document.documentElement.dataset.theme = value;
  if (theme) theme.textContent = value === 'dark' ? 'Light mode' : 'Dark mode';
}
try {
  paint(localStorage.getItem('titanbyte-theme') || 'light');
} catch {
  paint('light');
}
theme?.addEventListener('click', () => {
  const theme =
    document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  paint(theme);
  try {
    localStorage.setItem('titanbyte-theme', theme);
  } catch {}
});
