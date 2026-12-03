import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { plans, today, addMonths, transact } from './plans.mjs';
import { validDate } from './records.mjs';

import { assertCommercialAcceptance } from './legal.mjs';

const [
  username,
  key,
  interval = 'month',
  starts = today(),
  end,
  transactionRef,
] = process.argv.slice(2);
if (
  !username ||
  !Object.hasOwn(plans, key) ||
  !['month', 'year'].includes(interval) ||
  !validDate(starts)
) {
  console.error(
    'Usage: node billing-admin.mjs USERNAME elite|pro|starter|free month|year YYYY-MM-DD [ENDS-YYYY-MM-DD] [TRANSACTION-REF]',
  );
  process.exit(2);
}
const ends = end || addMonths(starts, interval === 'year' ? 12 : 1);
if (
  !validDate(ends) ||
  ends <= starts ||
  (key !== 'free' && (starts > today() || ends <= today()))
)
  throw Error('Enter a paid period that includes today in Johannesburg.');
const dir =
  process.env.DATA_DIR || fileURLToPath(new URL('./data', import.meta.url));
const db = new DatabaseSync(dir + '/studio.sqlite');
db.exec('PRAGMA busy_timeout=5000; PRAGMA foreign_keys=ON');
try {
  transact(db, () => {
    const user = db
      .prepare('SELECT id FROM users WHERE username=?')
      .get(username.toLowerCase());
    if (!user) throw Error('No matching user.');
    if (key === 'free')
      db.prepare('DELETE FROM subscriptions WHERE uid=?').run(user.id);
    else {
      assertCommercialAcceptance(db, user.id, transactionRef);
      db.prepare(
        `INSERT INTO subscriptions(uid,plan,interval,starts,ends) VALUES(?,?,?,?,?)
      ON CONFLICT(uid) DO UPDATE SET plan=excluded.plan,interval=excluded.interval,starts=excluded.starts,ends=excluded.ends`,
      ).run(user.id, key, interval, starts, ends);
    }
  });
  console.log('Subscription entitlement updated.');
} finally {
  db.close();
}
