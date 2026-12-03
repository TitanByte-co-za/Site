const apiRoot = '/api/studio';
export async function request(path, body, method = 'POST') {
  const response = await fetch(
    apiRoot + path,
    body === undefined
      ? {}
      : {
          method,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(body),
        },
  );
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw Error(data.error || 'The request could not be completed.');
  }
  return response;
}
export const get = async (path) => (await request(path)).json();
export const send = async (path, body, method) =>
  (await request(path, body, method)).json();
export async function download(response, filename) {
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.download = filename;
  link.href = url;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
export const bizPath = (id) => '/businesses/' + id;
export const getActiveBusiness = () =>
  Number(localStorage.getItem('tb-active-business'));
export const setActiveBusiness = (id) =>
  localStorage.setItem('tb-active-business', String(id));
export const tierName = (key) => key[0].toUpperCase() + key.slice(1);
export const query = (params = {}) =>
  '?' +
  new URLSearchParams(
    Object.entries(params).filter(([, value]) => value !== '' && value != null),
  ).toString();
export const cash = (cents) =>
  new Intl.NumberFormat('en-ZA', { style: 'currency', currency: 'ZAR' }).format(
    cents / 100,
  );
export const dateLabel = (value) =>
  value
    ? new Intl.DateTimeFormat('en-ZA', {
        dateStyle: 'medium',
        timeZone: 'Africa/Johannesburg',
      }).format(new Date(value.length === 10 ? value + 'T10:00:00Z' : value))
    : '—';
export const localDay = () =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Africa/Johannesburg',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format();
