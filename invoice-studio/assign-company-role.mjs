import { DatabaseSync } from 'node:sqlite';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { migrate } from './migrate.mjs';
import { assignCompanyRole } from './company-operations.mjs';

const [idText, role] = process.argv.slice(2);
const id = Number(idText);
if (!Number.isSafeInteger(id) || id < 1 || !role) {
  console.error(
    'Usage: node assign-company-role.mjs <existing-user-id> <super_admin|admin|project_manager|sales|technical|management_readonly>',
  );
  process.exitCode = 2;
} else {
  const directory =
    process.env.DATA_DIR ||
    join(dirname(fileURLToPath(import.meta.url)), 'data');
  const db = new DatabaseSync(join(directory, 'studio.sqlite'));
  try {
    migrate(db);
    assignCompanyRole(db, id, role);
    console.log(`Assigned ${role} to account id ${id}.`);
  } finally {
    db.close();
  }
}
