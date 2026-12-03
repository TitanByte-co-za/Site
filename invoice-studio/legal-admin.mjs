import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { transact } from './plans.mjs';
import { registrationLegal, recordAcceptance } from './legal.mjs';

const [action, id, value, reference, dueOn, outcome] = process.argv.slice(2);
const folder =
  process.env.DATA_DIR || fileURLToPath(new URL('./data', import.meta.url));
const db = new DatabaseSync(folder + '/studio.sqlite');
db.exec('PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000');
const safeReference = (input) => /^[\w.-]{1,100}$/.test(input || '');
try {
  if (action === 'privacy-list') {
    console.table(
      db
        .prepare(
          `SELECT r.*, e.stage, e.due_on, e.case_reference FROM privacy_requests r
      LEFT JOIN privacy_request_events e ON e.id=(SELECT max(id) FROM privacy_request_events WHERE request_id=r.id)
      ORDER BY r.at`,
        )
        .all(),
    );
  } else if (action === 'privacy-event') {
    const stages = [
      'received',
      'identity-verified',
      'review',
      'restricted',
      'decision',
      'completed',
    ];
    if (
      !stages.includes(value) ||
      !safeReference(reference) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dueOn || '') ||
      !Number.isFinite(Date.parse(dueOn)) ||
      new Date(dueOn).toISOString().slice(0, 10) !== dueOn
    )
      throw Error(
        'Usage: privacy-event REQUEST_ID STAGE RESTRICTED_CASE_REFERENCE DUE_DATE [OUTCOME_CODE]',
      );
    if (outcome && !safeReference(outcome))
      throw Error('Use a short outcome code.');
    transact(db, () => {
      db.prepare(
        'INSERT INTO privacy_request_events(request_id,recorded_at,stage,case_reference,due_on,outcome) VALUES(?,?,?,?,?,?)',
      ).run(
        id,
        new Date().toISOString(),
        value,
        reference,
        dueOn,
        outcome || null,
      );
      if (value === 'completed')
        db.prepare(
          "UPDATE privacy_requests SET status='resolved' WHERE id=?",
        ).run(id);
    });
  } else if (action === 'commercial-acceptance') {
    if (
      !registrationLegal.effectiveDate ||
      !safeReference(value) ||
      !reference ||
      !Number.isFinite(Date.parse(reference)) ||
      Date.parse(reference) <
        Date.parse(registrationLegal.effectiveDate + 'T00:00:00+02:00') ||
      Date.parse(reference) > Date.now()
    )
      throw Error(
        'Usage with an approved policy: commercial-acceptance USERNAME TRANSACTION_REFERENCE ACCEPTED_TIMESTAMP',
      );
    transact(db, () => {
      const user = db
        .prepare('SELECT id FROM users WHERE username=?')
        .get(id?.toLowerCase() || '');
      if (!user) throw Error('No matching user.');
      recordAcceptance(
        db,
        user.id,
        'verified-external-acceptance',
        value,
        new Date(reference).toISOString(),
      );
    });
  } else {
    throw Error('Use privacy-list, privacy-event or commercial-acceptance.');
  }
} finally {
  db.close();
}
