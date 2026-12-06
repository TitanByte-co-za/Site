import { characterOptions, defaultCharacter } from './character-options.mjs';

const signin = document.querySelector('#signin-panel');
const profile = document.querySelector('#profile-panel');
const authForm = document.querySelector('#site-auth');
const profileForm = document.querySelector('#account-profile');
const authStatus = document.querySelector('#auth-status');
const profileStatus = document.querySelector('#profile-status');
const picture = document.querySelector('#character-preview');
const next = new URLSearchParams(location.search).get('next');
const invoice = ['invoice', 'subscription'].includes(next);
const adminTarget = next === 'admin' ? '/admin/' : null;
const signatureTarget =
  next === 'signature' ? '/tools/email-signature-studio/' : null;
const meetReturn = new URLSearchParams(location.search).get('return');
const meetTarget =
  next === 'meet' &&
  /^\/meet\/(?:new|dashboard|join|room\/[\w-]{24})\/?$/.test(meetReturn || '')
    ? meetReturn
    : null;
const studioTarget =
  '/tools/invoice-studio/' +
  (next === 'subscription' ? 'workspace.html?page=subscription' : '');
let mode = 'login';
let active = false;
let registration = null;
const termsFields = document.querySelector('#registration-legal');

async function request(path, method = 'GET', data) {
  const response = await fetch('/api/' + path, {
    method,
    headers: data ? { 'Content-Type': 'application/json' } : undefined,
    body: data ? JSON.stringify(data) : undefined,
  });
  const json = await response.json().catch(() => null);
  if (!response.ok || !json)
    throw new Error(json?.error || 'The account service is unavailable.');
  return json;
}

function showMode(value) {
  mode = value;
  const create = mode === 'register';
  document.querySelector('#signin-title').textContent = create
    ? 'Create your account'
    : 'Log in to TitanByte';
  document.querySelector('#auth-action').textContent = create
    ? 'Create account'
    : 'Log in';
  document.querySelector('#auth-switch').textContent = create
    ? 'Already registered? Log in'
    : 'Create an account';
  document
    .querySelector('#auth-switch')
    .setAttribute('aria-pressed', String(create));
  termsFields.hidden = termsFields.disabled =
    !create || !registration?.required || !registration?.available;
  authForm.elements.acceptTerms.checked = false;
  authForm.elements.termsChecksum.value = registration?.checksum || '';
  authForm.elements.password.autocomplete = create
    ? 'new-password'
    : 'current-password';
  authStatus.textContent = '';
}

function currentCharacter() {
  return Object.fromEntries(
    Object.keys(characterOptions).map((key) => [
      key,
      profileForm.elements[key].value,
    ]),
  );
}

function showCharacter() {
  picture.src = '/api/character.svg?' + new URLSearchParams(currentCharacter());
}

function putProfile(data) {
  document.querySelector('#profile-title').textContent =
    data.name || data.username;
  document.querySelector('#account-username').textContent = '@' + data.username;
  for (const key of ['name', 'email', 'phone'])
    profileForm.elements[key].value = data[key] || '';
  for (const key of Object.keys(characterOptions)) {
    profileForm.elements[key].value =
      data.character?.[key] || defaultCharacter[key];
  }
  showCharacter();
  signin.hidden = true;
  profile.hidden = false;
  const accountLink = document.querySelector('.account-link');
  accountLink.textContent = 'Profile';
  accountLink.setAttribute('aria-label', 'Profile');
  active = true;
}

for (const [key, choices] of Object.entries(characterOptions)) {
  const field = profileForm.elements[key];
  for (const [value, label] of Object.entries(choices))
    field.add(new Option(label, value));
  field.addEventListener('change', showCharacter);
}

document
  .querySelector('#auth-switch')
  .addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (mode === 'register') return showMode('login');
    button.disabled = true;
    try {
      registration = await request('legal/registration');
      if (!registration.available)
        throw new Error('Account registration is currently unavailable.');
      showMode('register');
    } catch (error) {
      authStatus.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
authForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = document.querySelector('#auth-action');
  button.disabled = true;
  authStatus.textContent = '';
  try {
    await request(
      'auth/' + mode,
      'POST',
      Object.fromEntries(new FormData(authForm)),
    );
    authForm.reset();
    if (adminTarget) location.assign(adminTarget);
    else if (signatureTarget) location.assign(signatureTarget);
    else if (meetTarget) location.assign(meetTarget);
    else if (invoice) location.assign(studioTarget);
    else putProfile(await request('profile'));
  } catch (error) {
    authStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

profileForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  const button = profileForm.querySelector('[type="submit"]');
  button.disabled = true;
  profileStatus.textContent = '';
  try {
    const { name, email, phone } = Object.fromEntries(
      new FormData(profileForm),
    );
    putProfile(
      await request('profile', 'PUT', {
        name,
        email,
        phone,
        character: currentCharacter(),
      }),
    );
    profileStatus.textContent = 'Profile saved.';
  } catch (error) {
    profileStatus.textContent = error.message;
  } finally {
    button.disabled = false;
  }
});

document.querySelector('#signout').addEventListener('click', async (event) => {
  const button = event.currentTarget;
  button.disabled = true;
  try {
    await request('logout', 'POST', {});
    location.assign('/account/');
  } catch (error) {
    profileStatus.textContent = error.message;
    button.disabled = false;
  }
});

document
  .querySelector('#signout-all')
  .addEventListener('click', async (event) => {
    const button = event.currentTarget;
    if (
      !window.confirm(
        'Sign out this account on all currently signed-in devices?',
      )
    )
      return;
    button.disabled = true;
    try {
      await request('logout/all', 'POST', {});
      location.assign('/account/');
    } catch (error) {
      profileStatus.textContent = error.message;
      button.disabled = false;
    }
  });

try {
  const session = await request('session');
  if (session.username && adminTarget) location.assign(adminTarget);
  else if (session.username) putProfile(await request('profile'));
  if (!active && invoice)
    document.querySelector('#signin-description').textContent =
      'Log in or create an account to open Invoice Studio and export PDFs.';
} catch (error) {
  authStatus.textContent = error.message;
}
