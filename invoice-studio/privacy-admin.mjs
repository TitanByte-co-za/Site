import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { integer } from './records.mjs';

const [command, idText] = process.argv.slice(2);
const id = integer(idText, 1, Number.MAX_SAFE_INTEGER, 0);
if (
  !['pending', 'inspect', 'resolve'].includes(command) ||
  (command !== 'pending' && !id)
) {
  console.error(
    'Usage: node privacy-admin.mjs pending | inspect REQUEST_ID | resolve REQUEST_ID',
  );
  process.exit(2);
}
const directory =
  process.env.DATA_DIR || fileURLToPath(new URL('./data', import.meta.url));
const db = new DatabaseSync(directory + '/studio.sqlite');
db.exec('PRAGMA busy_timeout=5000');
try {
  if (command === 'pending') {
    console.table(
      db
        .prepare(
          "SELECT id,action,at FROM privacy_requests WHERE status='pending' ORDER BY id LIMIT 100",
        )
        .all(),
    );
  } else if (command === 'inspect') {
    const row = db
      .prepare(
        'SELECT r.id,r.action,r.at,r.status,r.detail,u.username,p.email FROM privacy_requests r JOIN users u ON u.id=r.uid LEFT JOIN profiles p ON p.uid=u.id WHERE r.id=?',
      )
      .get(id);
    if (!row) throw Error('Request not found.');
    console.log(JSON.stringify(row, null, 2));
  } else {
    const changed = db
      .prepare(
        "UPDATE privacy_requests SET status='resolved' WHERE id=? AND status='pending'",
      )
      .run(id);
    if (!changed.changes) throw Error('Pending request not found.');
    console.log('Request marked resolved.');
  }
} finally {
  db.close();
}
