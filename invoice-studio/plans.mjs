const free = {
  monthly: 0,
  yearly: 0,
  credits: 0,
  daily: 1,
  limits: {
    documents: 0,
    customers: 0,
    catalogue: 0,
    recurring: 0,
    businesses: 0,
  },
  features: [],
};
const starter = ['manage', 'payments'];
const pro = [
  ...starter,
  'partial',
  'recurring',
  'reminders',
  'analytics',
  'statements',
  'creditNotes',
  'exports',
  'watermarkRemoval',
];
export const plans = {
  elite: {
    ...free,
    monthly: 49,
    yearly: 490,
    credits: 300,
    limits: {
      documents: null,
      customers: null,
      catalogue: null,
      recurring: null,
      businesses: 5,
    },
    features: [...pro, 'advanced', 'vat', 'audit'],
  },
  pro: {
    ...free,
    monthly: 29,
    yearly: 290,
    credits: 100,
    limits: {
      documents: null,
      customers: 100,
      catalogue: 100,
      recurring: 10,
      businesses: 1,
    },
    features: pro,
  },
  starter: {
    ...free,
    monthly: 19,
    yearly: 190,
    credits: 25,
    limits: {
      documents: 50,
      customers: 15,
      catalogue: 20,
      recurring: 0,
      businesses: 1,
    },
    features: starter,
  },
  free,
};
export const zone = 'Africa/Johannesburg';
export const today = (instant = new Date()) =>
  new Intl.DateTimeFormat('en-CA', {
    timeZone: zone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(instant);
export const addDays = (date, days) =>
  new Date(Date.parse(date + 'T00:00:00Z') + days * 86400000)
    .toISOString()
    .slice(0, 10);
export function addMonths(date, months, anchor = Number(date.slice(8))) {
  const start = new Date(date + 'T00:00:00Z');
  start.setUTCDate(1);
  start.setUTCMonth(start.getUTCMonth() + months);
  const last = new Date(
    Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 0),
  ).getUTCDate();
  start.setUTCDate(Math.min(last, anchor));
  return start.toISOString().slice(0, 10);
}
export function subscription(db, uid, date = today()) {
  const record = db
    .prepare(
      'SELECT plan,interval,starts,ends FROM subscriptions WHERE uid=? AND starts<=? AND ends>?',
    )
    .get(uid, date, date);
  const key = record?.plan || 'free';
  let cycle = date.slice(0, 7),
    next = null;
  if (record) {
    let months =
      (Number(date.slice(0, 4)) - Number(record.starts.slice(0, 4))) * 12 +
      Number(date.slice(5, 7)) -
      Number(record.starts.slice(5, 7));
    if (addMonths(record.starts, months) > date) months--;
    cycle = addMonths(record.starts, months);
    next = [addMonths(record.starts, months + 1), record.ends].sort()[0];
  }
  return {
    key,
    ...plans[key],
    cycle,
    next,
    renewal: record?.ends ?? null,
    interval: record?.interval ?? null,
  };
}
export class WorkspaceError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export function requireFeature(plan, key) {
  if (!plan.features.includes(key)) {
    const [tier, price] =
      Object.entries(plans)
        .reverse()
        .find(([, item]) => item.features.includes(key)) || [];
    throw new WorkspaceError(
      403,
      'This feature requires ' +
        tier.replace(/^./, (x) => x.toUpperCase()) +
        ' (R' +
        price.monthly +
        '/month).',
    );
  }
}
export function transact(db, action) {
  db.exec('BEGIN IMMEDIATE');
  try {
    const value = action();
    db.exec('COMMIT');
    return value;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
}
export function allowance(db, uid, date = today()) {
  const plan = subscription(db, uid, date);
  const daily = Math.max(
    0,
    plan.daily -
      (db
        .prepare('SELECT used FROM credits WHERE uid=? AND day=?')
        .get(uid, date)?.used || 0),
  );
  const used = db
    .prepare(
      "SELECT COUNT(*) AS count FROM credit_exports WHERE uid=? AND cycle=? AND bucket='monthly'",
    )
    .get(uid, plan.cycle).count;
  const monthly = Math.max(0, plan.credits - used);
  return {
    daily,
    monthly,
    remaining: daily + monthly,
    nextDaily: addDays(date, 1),
    nextMonthly: plan.next,
    plan,
  };
}
export function spendCredit(db, uid, purpose, date = today()) {
  const credits = allowance(db, uid, date);
  if (!credits.remaining)
    throw new WorkspaceError(
      429,
      'Export credits used. Daily credits refresh at midnight South African time. Starter includes 25 monthly credits for R19/month.',
    );
  const bucket = credits.daily ? 'daily' : 'monthly';
  if (credits.daily)
    db.prepare(
      'INSERT INTO credits VALUES(?,?,1) ON CONFLICT(uid,day) DO UPDATE SET used=used+1',
    ).run(uid, date);
  db.prepare(
    'INSERT INTO credit_exports(uid,day,cycle,bucket,purpose,created) VALUES(?,?,?,?,?,?)',
  ).run(
    uid,
    date,
    credits.plan.cycle,
    bucket,
    purpose,
    new Date().toISOString(),
  );
  return credits.remaining - 1;
}
