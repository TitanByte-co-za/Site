import { Avatar, Style } from '@dicebear/core';
import definition from '@dicebear/styles/open-peeps.json' with { type: 'json' };
import {
  characterOptions,
  defaultCharacter,
} from '../site/assets/character-options.mjs';

const eyePaths = {
  open: 'M51 106h1m109 0h1',
  happy: 'M42 109q10-17 20 0m91 0q10-17 20 0',
  wink: 'M42 108q9 8 19 0m100-2h1',
  closed: 'M42 109q10 9 20 0m91 0q10 9 20 0',
};
const mouths = {
  smile: 'M87 183q23 31 50 0',
  grin: 'M83 181q29 12 58-2q-9 29-29 29t-29-27Z',
  calm: 'M94 190q17 3 36 0',
  surprise: 'M102 190a10 14 0 1 0 20 0a10 14 0 1 0-20 0Z',
};
const outfits = {
  neutral: '#a7c1ff',
  feminine: '#bfaff3',
  masculine: '#7ed5e9',
};
const styles = new Map();

export function normalizeCharacter(value) {
  return Object.fromEntries(
    Object.entries(characterOptions).map(([key, choices]) => {
      const selected = value?.[key];
      return [
        key,
        typeof selected === 'string' && Object.hasOwn(choices, selected)
          ? selected
          : defaultCharacter[key],
      ];
    }),
  );
}

export function renderCharacter(character) {
  const { gender, hair, eyes, expression } = normalizeCharacter(character);
  const key = eyes + ':' + expression;
  if (!styles.has(key)) {
    const lines = {
      type: 'element',
      name: 'path',
      attributes: {
        d: eyePaths[eyes] + ' M110 124q13 12 4 26 ' + mouths[expression],
        fill: 'none',
        stroke: { type: 'color', name: 'ink' },
        'stroke-width': '8',
        'stroke-linecap': 'round',
        'stroke-linejoin': 'round',
      },
    };
    styles.set(
      key,
      new Style({
        ...definition,
        components: {
          ...definition.components,
          expression: {
            ...definition.components.expression,
            variants: { smile: { elements: [lines] } },
          },
        },
      }),
    );
  }
  return new Avatar(styles.get(key), {
    seed: 'TitanByte',
    headVariant: hair,
    expressionVariant: 'smile',
    expressionProbability: 100,
    accessoriesProbability: 0,
    facialHairProbability: 0,
    maskProbability: 0,
    clothingColor: outfits[gender],
    inkColor: '#1945b6',
    skinColor: '#edf3ff',
  }).toString();
}

export function installProfiles(app, db, account) {
  db.exec(`CREATE TABLE IF NOT EXISTS profiles (
    uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, character TEXT NOT NULL
  );`);
  const read = db.prepare(
    'SELECT name,email,phone,character FROM profiles WHERE uid=?',
  );
  const save =
    db.prepare(`INSERT INTO profiles(uid,name,email,phone,character) VALUES(?,?,?,?,?)
    ON CONFLICT(uid) DO UPDATE SET name=excluded.name,email=excluded.email,phone=excluded.phone,character=excluded.character`);

  app.get('/api/character.svg', (req, res) => {
    res.type('image/svg+xml').send(renderCharacter(req.query));
  });
  app.get('/api/profile', (req, res) => {
    const user = account(req);
    if (!user)
      return res.status(401).json({ error: 'Log in to view your profile.' });
    const details = read.get(user.id);
    res.json({
      username: user.username,
      name: details?.name ?? '',
      email: details?.email ?? '',
      phone: details?.phone ?? '',
      character: details ? JSON.parse(details.character) : defaultCharacter,
    });
  });
  app.put('/api/profile', (req, res) => {
    const user = account(req);
    if (!user)
      return res.status(401).json({ error: 'Log in to edit your profile.' });
    const field = (key) =>
      typeof req.body?.[key] === 'string' ? req.body[key].trim() : '';
    const name = field('name'),
      email = field('email'),
      phone = field('phone');
    if (!name || name.length > 100)
      return res
        .status(400)
        .json({ error: 'Enter a display name of up to 100 characters.' });
    if (
      email &&
      (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
    )
      return res.status(400).json({ error: 'Enter a valid email address.' });
    if (
      phone &&
      (!/^\+?[\d ()-]{7,30}$/.test(phone) ||
        phone.replace(/\D/g, '').length < 7)
    )
      return res
        .status(400)
        .json({ error: 'Enter a phone number with at least seven digits.' });
    const character = normalizeCharacter(req.body?.character);
    save.run(user.id, name, email, phone, JSON.stringify(character));
    res.json({ username: user.username, name, email, phone, character });
  });
}
