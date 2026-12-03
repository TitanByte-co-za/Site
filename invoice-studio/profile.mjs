import { Avatar, Style } from '@dicebear/core';
import definition from '@dicebear/styles/open-peeps.json' with { type: 'json' };
import { characterOptions, defaultCharacter, premiumCharacterFields } from '../site/assets/character-options.mjs';
import { subscription } from './plans.mjs';

const eyePaths = {
  open: 'M51 106h1m109 0h1',
  happy: 'M42 109q10-17 20 0m91 0q10-17 20 0',
  wink: 'M42 108q9 8 19 0m100-2h1',
  closed: 'M42 109q10 9 20 0m91 0q10 9 20 0',
  bright: 'M43 95q9-8 18 0m94 0q9-8 18 0M51 109h1m109 0h1',
  relaxed: 'M43 103q8 6 19 0m92 0q8 6 19 0M51 111h1m109 0h1',
  curious: 'M42 94q8-9 21-6m89 10 19 4M51 108h1m109 0h1',
  focused: 'M42 94l20 6m90 0 21-6M51 110h1m109 0h1'
};
const mouths = {
  smile: 'M87 183q23 31 50 0',
  grin: 'M83 181q29 12 58-2q-9 29-29 29t-29-27Z',
  calm: 'M94 190q17 3 36 0',
  surprise: 'M102 190a10 14 0 1 0 20 0a10 14 0 1 0-20 0Z',
  smirk: 'M91 192q28 12 46-13',
  laugh: 'M81 180q31 20 63 0q-4 36-31 36t-32-36Z',
  thoughtful: 'M90 191q21-6 39 4m2-11 5 8',
  determined: 'M87 191q27-10 52 1',
  pout: 'M91 192q6-11 20-2q14-9 22 2q-22 12-42 0Z'
};
const outfits = { neutral: '#a7c1ff', feminine: '#bfaff3', masculine: '#7ed5e9' };
const shirts = { cobalt: '#3565ef', charcoal: '#596883', ivory: '#faf5e9', violet: '#a78cdd', teal: '#32aeac' };
const ties = {
  cobalt: '<path d="M399 700h30l-4 18 13 72-24 22-24-22 13-72z" fill="#235fed" stroke="#15377f" stroke-width="7"/>',
  graphite: '<path d="M399 700h30l-4 18 13 72-24 22-24-22 13-72z" fill="#273551" stroke="#132343" stroke-width="7"/>',
  bow: '<path d="M369 691l43 15 43-15v42l-43-14-43 14z" fill="#542995" stroke="#2b1a66" stroke-width="7"/><rect x="403" y="703" width="19" height="20" rx="4" fill="#c08cff"/>'
};
const extras = {
  star: '<path d="m522 718 7 13 15 2-11 10 3 15-14-7-14 7 3-15-11-10 15-2z" fill="#f8c654" stroke="#825d21" stroke-width="4"/>',
  prism: '<path d="m522 717 20 20-20 21-20-21z" fill="#80f1ef" stroke="#364ad0" stroke-width="5"/><path d="m505 739 17 13 16-13" fill="none" stroke="#c383ff" stroke-width="5"/>',
  headphones: '<path d="M206 365C173 92 500 68 558 309" fill="none" stroke="#122a55" stroke-width="19" stroke-linecap="round"/><path d="M192 355q14-20 33 0l4 38q-16 17-34-2zM548 300q25-12 33 9l8 39q-13 22-33 5z" fill="#6f91ff" stroke="#17295b" stroke-width="7"/>'
};
const styles = new Map();
const premiumFieldSet = new Set(premiumCharacterFields);

export function normalizeCharacter(value, premium = true) {
  return Object.fromEntries(Object.entries(characterOptions).map(([key, choices]) => {
    const selected = value?.[key];
    const allowed = premium || !premiumFieldSet.has(key);
    return [key, allowed && typeof selected === 'string' && Object.hasOwn(choices, selected) ? selected : defaultCharacter[key]];
  }));
}

export const hasPremiumCharacter = (db, uid) => subscription(db, uid).key !== 'free';
export function characterIdentity(db, user) {
  if (!user) return { name: '', avatar: null, premium: false };
  const id = typeof user === 'object' ? user.id : user;
  const row = db.prepare('SELECT name, character FROM profiles WHERE uid=?').get(id);
  const premium = hasPremiumCharacter(db, id);
  const character = normalizeCharacter(row ? JSON.parse(row.character) : null, premium);
  return {
    name: row?.name || user.username || '',
    avatar: '/api/character.svg?' + new URLSearchParams(character),
    premium
  };
}

export function renderCharacter(character) {
  const { gender, hair, eyes, expression, eyewear, shirt, tie, accessory } = normalizeCharacter(character);
  const key = eyes + ':' + expression;
  if (!styles.has(key)) {
    const lines = {
      type: 'element', name: 'path', attributes: {
        d: eyePaths[eyes] + ' M110 124q13 12 4 26 ' + mouths[expression],
        fill: 'none', stroke: { type: 'color', name: 'ink' },
        'stroke-width': '8', 'stroke-linecap': 'round', 'stroke-linejoin': 'round'
      }
    };
    styles.set(key, new Style({
      ...definition,
      components: {
        ...definition.components,
        expression: { ...definition.components.expression, variants: { smile: { elements: [lines] } } }
      }
    }));
  }
  let svg = new Avatar(styles.get(key), {
    seed: 'TitanByte', headVariant: hair, expressionVariant: 'smile', expressionProbability: 100,
    accessoriesProbability: eyewear === 'none' ? 0 : 100,
    ...(eyewear === 'none' ? {} : { accessoriesVariant: eyewear }),
    facialHairProbability: 0, maskProbability: 0,
    clothingColor: shirts[shirt] || outfits[gender], inkColor: '#1945b6', skinColor: '#edf3ff'
  }).toString();
  if (tie !== 'none' || accessory === 'star' || accessory === 'prism') {
    svg = svg.replace('viewBox="0 0 704 704"', 'viewBox="-47 35 800 800"')
      .replace('<rect width="704" height="704"', '<rect width="704" height="835"');
  }
  return svg.replace('</svg>', (ties[tie] || '') + (extras[accessory] || '') + '</svg>');
}

export function installProfiles(app, db, account, onCharacterChange = () => {}) {
  db.exec(`CREATE TABLE IF NOT EXISTS profiles (
    uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, character TEXT NOT NULL
  );`);
  const read = db.prepare('SELECT name,email,phone,character FROM profiles WHERE uid=?');
  const save = db.prepare(`INSERT INTO profiles(uid,name,email,phone,character) VALUES(?,?,?,?,?)
    ON CONFLICT(uid) DO UPDATE SET name=excluded.name,email=excluded.email,phone=excluded.phone,character=excluded.character`);

  function payload(user, details, premium) {
    return { username:user.username, name:details?.name ?? '', email:details?.email ?? '', phone:details?.phone ?? '',
      character:normalizeCharacter(details ? JSON.parse(details.character) : null, premium), premium };
  }

  app.get('/api/character.svg', (req, res) => {
    res.type('image/svg+xml').send(renderCharacter(req.query));
  });
  app.get('/api/profile', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({error:'Log in to view your profile.'});
    res.json(payload(user, read.get(user.id), hasPremiumCharacter(db, user.id)));
  });
  app.put('/api/profile', (req, res) => {
    const user = account(req);
    if (!user) return res.status(401).json({error:'Log in to edit your profile.'});
    const field = key => typeof req.body?.[key] === 'string' ? req.body[key].trim() : '';
    const name = field('name'), email = field('email'), phone = field('phone');
    if (!name || name.length > 100) return res.status(400).json({error:'Enter a display name of up to 100 characters.'});
    if (email && (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)))
      return res.status(400).json({error:'Enter a valid email address.'});
    if (phone && (!/^\+?[\d ()-]{7,30}$/.test(phone) || phone.replace(/\D/g,'').length < 7))
      return res.status(400).json({error:'Enter a phone number with at least seven digits.'});
    const premium = hasPremiumCharacter(db, user.id);
    const character = normalizeCharacter(req.body?.character);
    if (!premium) {
      if (premiumCharacterFields.some(key => character[key] !== defaultCharacter[key]))
        return res.status(403).json({error:'Premium wardrobe options are available on Starter, Pro and Elite.'});
      const previous = read.get(user.id);
      const wardrobe = normalizeCharacter(previous ? JSON.parse(previous.character) : null);
      for (const key of premiumCharacterFields) character[key] = wardrobe[key];
    }
    const details = { name, email, phone, character:JSON.stringify(character) };
    save.run(user.id, name, email, phone, details.character);
    res.json(payload(user, details, premium));
    onCharacterChange(user.id);
  });
}
