import { characterOptions, defaultCharacter, premiumCharacterFields } from './character-options.mjs?v=character-3';

const categories = {
  gender: { label: 'Gender presentation', groups: { gender: 'Presentation', shirt: 'Shirt', tie: 'Tie', accessory: 'Accessories' } },
  hair: { label: 'Hair', groups: { hair: 'Hair' } },
  eyes: { label: 'Eyes', groups: { eyes: 'Eye shape', eyewear: 'Eyewear' } },
  expression: { label: 'Facial expression', groups: { expression: 'Facial expression' } },
};
const premiumFields = new Set(premiumCharacterFields);
const previewView = { gender:'stage', shirt:'outfit', tie:'outfit', accessory:'stage' };

function previewUrl(character, view = 'face') {
  return '/api/character.svg?' + new URLSearchParams({ ...character, view, revision:'3' });
}

export function createCharacterStudio(form, status) {
  const picture = form.querySelector('#character-preview');
  const caption = form.querySelector('#character-preview-caption');
  const menu = form.querySelector('[data-character-menu]');
  const triggers = [...menu.querySelectorAll('[data-character-category]')];
  const panel = form.querySelector('.character-popout');
  const heading = panel.querySelector('h3');
  const groups = panel.querySelector('.character-groups');
  const choices = panel.querySelector('.character-choices');
  const planNote = panel.querySelector('.character-plan-note');
  const save = form.querySelector('#save-profile');
  let character = { ...defaultCharacter };
  let candidate = null;
  let premium = false;
  let trigger = null;
  let field = null;

  function preview(value, editing = false) {
    picture.src = previewUrl(value, 'stage');
    caption.textContent = editing ? 'Choice preview' : 'Profile preview';
  }

  function updateMenu() {
    for (const button of triggers) {
      const key = button.dataset.characterCategory;
      button.querySelector('img').src = previewUrl(character, previewView[key]);
      button.querySelector('small').textContent = characterOptions[key][character[key]];
    }
    preview(character);
  }

  function tile(value, label) {
    const locked = premiumFields.has(field) && !premium && value !== defaultCharacter[field];
    const option = document.createElement('button');
    option.type = 'button';
    option.className = 'character-choice';
    option.dataset.value = value;
    option.setAttribute('aria-pressed', String(candidate[field] === value));
    if (locked) {
      option.setAttribute('aria-disabled', 'true');
      option.setAttribute('aria-label', label + ' · Premium option');
    }
    const art = document.createElement('span');
    art.className = 'character-tile-art';
    const image = document.createElement('img');
    const sample = { ...candidate, [field]: value };
    if (field === 'eyes') sample.eyewear = 'none';
    const view = field === 'accessory' && ['star', 'prism'].includes(value) ? 'outfit' : previewView[field];
    image.src = previewUrl(sample, view);
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    art.append(image);
    if (locked) {
      const cross = document.createElement('span');
      cross.className = 'character-locked-mark';
      cross.setAttribute('aria-hidden', 'true');
      cross.textContent = '×';
      art.append(cross);
    }
    const text = document.createElement('span');
    text.textContent = label;
    option.append(art, text);
    return option;
  }

  function renderChoices() {
    const tabs = categories[trigger.dataset.characterCategory].groups;
    groups.hidden = Object.keys(tabs).length === 1;
    groups.replaceChildren(...Object.entries(tabs).map(([key, label]) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.group = key;
      button.textContent = label;
      button.setAttribute('aria-pressed', String(key === field));
      return button;
    }));
    planNote.hidden = premium || !premiumFields.has(field);
    choices.setAttribute('aria-label', tabs[field]);
    choices.replaceChildren(...Object.entries(characterOptions[field]).map(([value, label]) => tile(value, label)));
    choices.scrollTop = 0;
  }

  function close(confirm) {
    if (!trigger) return;
    if (confirm && Object.keys(character).some(key => character[key] !== candidate[key])) {
      character = candidate;
      status.textContent = 'Character updated. Save your profile to apply changes.';
    }
    candidate = null;
    panel.hidden = true;
    menu.hidden = false;
    save.disabled = false;
    trigger.setAttribute('aria-expanded', 'false');
    updateMenu();
    trigger.focus({ preventScroll: true });
    trigger = null;
  }

  for (const button of triggers) {
    button.addEventListener('click', () => {
      if (save.disabled) return;
      trigger = button;
      field = button.dataset.characterCategory;
      candidate = { ...character };
      heading.textContent = categories[field].label;
      trigger.setAttribute('aria-expanded', 'true');
      menu.hidden = true;
      panel.hidden = false;
      save.disabled = true;
      renderChoices();
      preview(candidate, true);
      heading.focus({ preventScroll: true });
    });
  }

  groups.addEventListener('click', event => {
    const button = event.target.closest('[data-group]');
    if (!button || button.dataset.group === field) return;
    field = button.dataset.group;
    renderChoices();
    groups.querySelector('[aria-pressed=true]').focus({ preventScroll: true });
  });
  choices.addEventListener('click', event => {
    const button = event.target.closest('[data-value]');
    if (!button || button.getAttribute('aria-disabled') === 'true') return;
    candidate[field] = button.dataset.value;
    choices.querySelector('[aria-pressed=true]')?.setAttribute('aria-pressed', 'false');
    button.setAttribute('aria-pressed', 'true');
    preview(candidate, true);
  });
  panel.querySelector('[data-character-confirm]').addEventListener('click', () => close(true));
  for (const button of panel.querySelectorAll('[data-character-cancel]')) {
    button.addEventListener('click', () => close(false));
  }
  panel.addEventListener('keydown', event => {
    if (event.key === 'Escape') { event.preventDefault(); close(false); }
  });

  return {
    load(data) {
      premium = data.premium === true;
      character = Object.fromEntries(Object.entries(characterOptions).map(([key, options]) => {
        const value = data.character?.[key];
        return [key, Object.hasOwn(options, value) ? value : defaultCharacter[key]];
      }));
      updateMenu();
    },
    get character() { return character; },
    get editing() { return candidate !== null; }
  };
}
