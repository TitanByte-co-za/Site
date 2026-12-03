import { DatabaseSync } from 'node:sqlite';
import { randomUUID } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { addMonths, subscription, today, transact } from './plans.mjs';
import { validDate } from './records.mjs';
import { assertCommercialAcceptance } from './legal.mjs';

const [username, kind, action, end, transactionRef] = process.argv.slice(2);
const date = today();
if (
  !username ||
  !['meet', 'signature'].includes(kind) ||
  !['activate', 'remove'].includes(action) ||
  (end && (!validDate(end) || end <= date))
)
  throw Error(
    'Usage: node bundle-admin.mjs USERNAME meet|signature activate|remove [ENDS-YYYY-MM-DD] [TRANSACTION-REF]',
  );
const directory =
  process.env.DATA_DIR || fileURLToPath(new URL('./data', import.meta.url));
const db = new DatabaseSync(directory + '/studio.sqlite');
db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON');
try {
  transact(db, () => {
    const user = db
      .prepare('SELECT id FROM users WHERE username=?')
      .get(username.toLowerCase());
    if (!user) throw Error('No matching user.');
    if (action === 'remove') {
      db.prepare(
        'UPDATE subscription_addons SET ends=? WHERE uid=? AND kind=? AND starts<=? AND ends>?',
      ).run(date, user.id, kind, date, date);
      return;
    }
    assertCommercialAcceptance(db, user.id, transactionRef);
    const { key, renewal } = subscription(db, user.id, date);
    const previous = db
      .prepare(
        'SELECT starts,ends FROM subscription_addons WHERE uid=? AND kind=?',
      )
      .get(user.id, kind);
    const active = previous?.ends > date;
    const starts = active ? previous.starts : date;
    if (kind === 'signature' && !active)
      db.prepare(
        `INSERT INTO signature_addon_generations(uid,generation) VALUES(?,?)
        ON CONFLICT(uid) DO UPDATE SET generation=excluded.generation`,
      ).run(user.id, randomUUID());
    const ends = [end || addMonths(date, 1), renewal].filter(Boolean).sort()[0];
    db.prepare(
      `INSERT INTO subscription_addons VALUES(?,?,?,?,?) ON CONFLICT(uid,kind)
      DO UPDATE SET tier=excluded.tier,starts=excluded.starts,ends=excluded.ends`,
    ).run(user.id, kind, key, starts, ends);
  });
  console.log('Add-on entitlement updated.');
} finally {
  db.close();
}
