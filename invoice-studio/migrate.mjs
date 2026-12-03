import { readFileSync, readdirSync } from 'node:fs';
import { transact } from './plans.mjs';

export function migrate(db) {
  db.exec(
    'PRAGMA foreign_keys=ON; CREATE TABLE IF NOT EXISTS studio_migrations(name TEXT PRIMARY KEY, applied TEXT NOT NULL)',
  );
  const directory = new URL('./migrations/', import.meta.url);
  for (const file of readdirSync(directory)
    .filter((name) => name.endsWith('.sql'))
    .sort()) {
    transact(db, () => {
      if (
        db.prepare('SELECT name FROM studio_migrations WHERE name=?').get(file)
      )
        return;
      db.exec(readFileSync(new URL(file, directory), 'utf8'));
      db.prepare('INSERT INTO studio_migrations VALUES(?,?)').run(
        file,
        new Date().toISOString(),
      );
    });
  }
}
