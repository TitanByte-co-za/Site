import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { migrate } from './migrate.mjs';
import { allowance, transact } from './plans.mjs';
import {
  activeAddons,
  meetAllowance,
  signatureAllowance,
  spendSignatureCredit,
} from './bundles.mjs';
import { blank } from './signature/public/model.mjs';
import { compile } from './signature/public/email.mjs';
import { svg } from './signature/public/render.mjs';

function fixture(t) {
  const db = new DatabaseSync(':memory:');
  t.after(() => db.close());
  db.exec(
    'CREATE TABLE users(id INTEGER PRIMARY KEY); INSERT INTO users VALUES (1),(2); CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER); CREATE TABLE credits(uid INTEGER, day TEXT, used INTEGER, PRIMARY KEY(uid,day));',
  );
  migrate(db);
  return db;
}
test('Signature charges daily, shared monthly, then its own pack', (t) => {
  const db = fixture(t),
    date = '2026-12-02';
  db.prepare(
    "INSERT INTO subscriptions VALUES (1,'starter','month',?,'2027-01-02')",
  ).run(date);
  db.prepare(
    "INSERT INTO subscription_addons VALUES (1,'signature','starter',?,'2027-01-02')",
  ).run(date);
  assert.equal(signatureAllowance(db, 1, date).remaining, 51);
  transact(db, () => spendSignatureCredit(db, 1, date));
  assert.equal(allowance(db, 1, date).daily, 0);
  assert.equal(allowance(db, 1, date).monthly, 25);
  for (let i = 0; i < 26; i++)
    transact(db, () => spendSignatureCredit(db, 1, date));
  assert.equal(allowance(db, 1, date).remaining, 0);
  assert.equal(signatureAllowance(db, 1, date).extra, 24);
  assert.equal(activeAddons(db, 1, 'free', date).signature, undefined);
  assert.equal(signatureAllowance(db, 1, '2027-01-02').extra, 0);
});
test('Meet hosting allowance uses South African days and retains usage after deleting history', (t) => {
  const db = fixture(t);
  const start = Date.parse('2026-12-01T21:50:00Z');
  const next = Date.parse('2026-12-01T22:10:00Z');
  db.prepare(
    "INSERT INTO meet_rooms(id,host,title,description,config,created,scheduled,expires) VALUES('room',1,'Time test','','{}',?,?,?)",
  ).run(start, start, next + 1800000);
  db.prepare("UPDATE meet_rooms SET started=? WHERE id='room'").run(start);
  assert.equal(meetAllowance(db, 1, next).remainingMs, 20 * 60000);
  db.exec(
    "INSERT INTO subscriptions VALUES(1,'elite','month','2026-12-02','2027-01-02'); INSERT INTO subscription_addons VALUES(1,'meet','elite','2026-12-02','2027-01-02')",
  );
  assert.equal(meetAllowance(db, 1, next).remainingMs, 350 * 60000);
  db.prepare("UPDATE meet_rooms SET ended=? WHERE id='room'").run(next);
  db.exec("DELETE FROM meet_rooms WHERE id='room'");
  assert.equal(meetAllowance(db, 1, next + 60000).remainingMs, 350 * 60000);
});
test('Signature watermark follows policy in HTML, text and visual exports', () => {
  const document = blank();
  assert.match(compile(document).html, /<img alt="TitanByte" width="90"/);
  assert.match(compile(document).plain, /TitanByte email signature studio/);
  assert.match(svg(document), /Email signature designed using/);
  assert.doesNotMatch(
    compile(document, { branded: false }).html,
    /Email signature designed using/,
  );
  assert.doesNotMatch(
    svg(document, { mark: false }),
    /Email signature designed using/,
  );
});
