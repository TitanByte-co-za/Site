import {
  chmodSync,
  copyFileSync,
  constants,
  existsSync,
  lstatSync,
  linkSync,
  mkdirSync,
  readdirSync,
  realpathSync,
  unlinkSync,
} from 'node:fs';
import { randomBytes } from 'node:crypto';
import { DatabaseSync } from 'node:sqlite';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const publicRoots = [
  resolve(projectRoot, 'public'),
  resolve(projectRoot, '../site'),
];
const isWithin = (parent, candidate) => {
  const path = relative(parent, candidate);
  return (
    path === '' ||
    (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`))
  );
};

function resolveThroughExistingAncestor(candidate) {
  let existingPath = candidate;
  while (!existsSync(existingPath)) {
    const parent = dirname(existingPath);
    if (parent === existingPath)
      throw new Error('The restore directory has no existing parent.');
    existingPath = parent;
  }
  return resolve(realpathSync(existingPath), relative(existingPath, candidate));
}

function validateDatabase(path, label) {
  const database = new DatabaseSync(path, { readOnly: true });
  try {
    if (
      database.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok'
    )
      throw new Error(`${label} failed SQLite integrity_check.`);
    if (database.prepare('PRAGMA foreign_key_check').all().length)
      throw new Error(`${label} contains foreign-key violations.`);
    const hasMigrations = database
      .prepare(
        "SELECT 1 FROM sqlite_master WHERE type='table' AND name='studio_migrations'",
      )
      .get();
    if (!hasMigrations)
      throw new Error(`${label} is missing the TitanByte migration history.`);
  } finally {
    database.close();
  }
}

export function restoreDatabaseBackup(backupPath, dataDirectory) {
  const source = resolve(backupPath);
  const requestedDestination = resolve(dataDirectory);
  if (
    existsSync(requestedDestination) &&
    lstatSync(requestedDestination).isSymbolicLink()
  )
    throw new Error('The restore destination must not be a symbolic link.');
  const destination = resolveThroughExistingAncestor(requestedDestination);
  if (!existsSync(source)) throw new Error('The SQLite backup does not exist.');
  const sourceStats = lstatSync(source);
  if (sourceStats.isSymbolicLink() || !sourceStats.isFile())
    throw new Error('The SQLite backup must be a regular file.');

  const publicRootsReal = publicRoots.map((root) =>
    existsSync(root) ? realpathSync(root) : root,
  );
  if (publicRootsReal.some((root) => isWithin(root, destination)))
    throw new Error('The restore directory must be outside public web roots.');

  const sourceRealPath = realpathSync(source);
  validateDatabase(sourceRealPath, 'The SQLite backup');

  if (existsSync(destination)) {
    const stats = lstatSync(destination);
    if (stats.isSymbolicLink() || !stats.isDirectory())
      throw new Error('The restore destination must be a real directory.');
    if (readdirSync(destination).length)
      throw new Error(
        'The restore destination must be empty; existing data was not changed.',
      );
  } else {
    mkdirSync(destination, { recursive: true, mode: 0o700 });
  }

  const destinationRealPath = realpathSync(destination);
  if (publicRootsReal.some((root) => isWithin(root, destinationRealPath)))
    throw new Error('The restore directory must be outside public web roots.');
  const stats = lstatSync(destinationRealPath);
  if (!stats.isDirectory() || readdirSync(destinationRealPath).length)
    throw new Error(
      'The restore destination must be an empty real directory; existing data was not changed.',
    );
  if (process.platform !== 'win32' && (stats.mode & 0o077) !== 0)
    throw new Error(
      'The restore directory must not grant group or other access.',
    );

  const suffix = randomBytes(8).toString('hex');
  const temporaryPath = join(
    destinationRealPath,
    `.studio.sqlite.${suffix}.partial`,
  );
  const databasePath = join(destinationRealPath, 'studio.sqlite');
  if (existsSync(temporaryPath) || existsSync(databasePath))
    throw new Error(
      'The restore destination changed; existing data was not changed.',
    );

  try {
    copyFileSync(sourceRealPath, temporaryPath, constants.COPYFILE_EXCL);
    validateDatabase(temporaryPath, 'The restored database');
    if (process.platform !== 'win32') chmodSync(temporaryPath, 0o600);
    linkSync(temporaryPath, databasePath);
    try {
      unlinkSync(temporaryPath);
    } catch {
      // The completed database is published; the extra link is private.
    }
    return databasePath;
  } catch (error) {
    try {
      unlinkSync(temporaryPath);
    } catch {
      // The temporary file may not have been created.
    }
    throw error;
  }
}

function main() {
  const [backupPath, dataDirectory, ...extraArguments] = process.argv.slice(2);
  if (!backupPath || !dataDirectory || extraArguments.length)
    throw new Error(
      'Usage: npm run restore:db -- <verified-backup.sqlite> <empty-data-directory>',
    );
  const restoredPath = restoreDatabaseBackup(backupPath, dataDirectory);
  console.log('Verified SQLite backup restored to an empty data directory.');
  console.log(`Database: ${restoredPath}`);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  try {
    main();
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
