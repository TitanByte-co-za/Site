import {
  addDays,
  addMonths,
  allowance,
  spendCredit,
  subscription,
  today,
  WorkspaceError,
} from './plans.mjs';
export const includedMeetMinutes = 30;
export const bundleOptions = {
  elite: {
    meet: { monthly: 16, minutes: 360 },
    signature: { monthly: 12, credits: 100 },
  },
  pro: {
    meet: { monthly: 12, minutes: 240 },
    signature: { monthly: 10, credits: 50 },
  },
  starter: {
    meet: { monthly: 9, minutes: 120 },
    signature: { monthly: 7, credits: 25 },
  },
  free: {
    meet: { monthly: 6, minutes: 60 },
    signature: { monthly: 5, credits: 10 },
  },
};
export function activeAddons(db, uid, tier, date = today()) {
  const entries = db
    .prepare(
      'SELECT kind,starts,ends FROM subscription_addons WHERE uid=? AND tier=? AND starts<=? AND ends>?',
    )
    .all(uid, tier, date, date);
  return Object.fromEntries(
    entries.map((row) => [
      row.kind,
      { ...bundleOptions[tier][row.kind], starts: row.starts, ends: row.ends },
    ]),
  );
}
function packCycle(addon, date) {
  const month =
    (Number(date.slice(0, 4)) - Number(addon.starts.slice(0, 4))) * 12 +
    Number(date.slice(5, 7)) -
    Number(addon.starts.slice(5, 7));
  const cycle = addMonths(addon.starts, month);
  return cycle > date ? addMonths(addon.starts, month - 1) : cycle;
}
export function signatureAllowance(db, uid, date = today()) {
  const shared = allowance(db, uid, date);
  const addon = activeAddons(db, uid, shared.plan.key, date).signature;
  const generation = db
    .prepare('SELECT generation FROM signature_addon_generations WHERE uid=?')
    .get(uid)?.generation;
  const cycle = addon
    ? packCycle(addon, date) + (generation ? ':' + generation : '')
    : null;
  const spent = cycle
    ? db
        .prepare(
          'SELECT COUNT(*) AS count FROM signature_addon_exports WHERE uid=? AND cycle=?',
        )
        .get(uid, cycle).count
    : 0;
  const extra = Math.max(0, (addon?.credits ?? 0) - spent);
  return { ...shared, extra, cycle, remaining: shared.remaining + extra };
}
export function spendSignatureCredit(db, uid, date = today()) {
  const balances = signatureAllowance(db, uid, date);
  if (balances.daily || balances.monthly)
    spendCredit(db, uid, 'Email Signature Studio official HTML', date);
  else if (balances.extra)
    db.prepare(
      'INSERT INTO signature_addon_exports(uid,cycle,created) VALUES(?,?,?)',
    ).run(uid, balances.cycle, new Date().toISOString());
  else
    throw new WorkspaceError(
      429,
      'Your signature export credits are used. The daily credit resets at midnight South African time.',
    );
}
export function meetAllowance(db, uid, instant = Date.now()) {
  const date = today(new Date(instant));
  const tier = subscription(db, uid, date).key;
  const addon = activeAddons(db, uid, tier, date).meet;
  const start = Date.parse(date + 'T00:00:00+02:00');
  const minutes = addon?.minutes ?? includedMeetMinutes;
  const used = db
    .prepare(
      `SELECT COALESCE(SUM(MAX(0,MIN(COALESCE(ended,?),expires,?)-MAX(started,?))),0) AS used
    FROM meet_host_time WHERE uid=? AND started<? AND expires>? AND (ended IS NULL OR ended>?)`,
    )
    .get(instant, instant, start, uid, instant, start, start).used;
  return {
    minutes,
    remainingMs: Math.max(0, minutes * 60000 - used),
    nextDaily: addDays(date, 1),
    addon: !!addon,
  };
}
