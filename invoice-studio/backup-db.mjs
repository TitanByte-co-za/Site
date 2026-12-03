import { randomBytes } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  realpathSync,
  unlinkSync,
} from 'node:fs';
import { DatabaseSync, backup } from 'node:sqlite';
import {
  basename,
  dirname,
  isAbsolute,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const publicRoots = [
  resolve(projectRoot, 'public'),
  resolve(projectRoot, '../site'),
];

function isWithin(parent, candidate) {
  const path = relative(parent, candidate);
  return (
    path === '' ||
    (!isAbsolute(path) && path !== '..' && !path.startsWith(`..${sep}`))
  );
}

function resolveThroughExistingAncestor(candidate) {
  let existingPath = candidate;
  while (!existsSync(existingPath)) {
    const parent = dirname(existingPath);
    if (parent === existingPath)
      throw new Error('The backup destination has no existing parent.');
    existingPath = parent;
  }
  const realAncestor = realpathSync(existingPath);
  return resolve(realAncestor, relative(existingPath, candidate));
}

function assertDatabaseHealthy(database, label) {
  const integrity = database.prepare('PRAGMA integrity_check').get();
  if (integrity?.integrity_check !== 'ok')
    throw new Error(`${label} failed SQLite integrity_check.`);

  const foreignKeyViolations = database
    .prepare('PRAGMA foreign_key_check')
    .all();
  if (foreignKeyViolations.length)
    throw new Error(`${label} contains foreign-key violations.`);
}

export async function createDatabaseBackup(
  sourcePath,
  destinationDirectory,
  createdAt = new Date(),
) {
  const source = resolve(sourcePath);
  const destination = resolve(destinationDirectory);
  if (!existsSync(source))
    throw new Error('The configured SQLite database does not exist.');
  const sourceStats = lstatSync(source);
  if (sourceStats.isSymbolicLink() || !sourceStats.isFile())
    throw new Error('The configured SQLite database must be a regular file.');
  if (sourceStats.nlink !== 1)
    throw new Error(
      'The configured SQLite database must have exactly one hard link.',
    );
  if (!Number.isFinite(createdAt.getTime()))
    throw new Error('Invalid backup timestamp.');
  const sourceDirectory = realpathSync(dirname(source));
  const destinationBeforeCreation = resolveThroughExistingAncestor(destination);
  if (
    publicRoots.some(
      (root) =>
        isWithin(root, destination) ||
        (existsSync(root) &&
          isWithin(realpathSync(root), destinationBeforeCreation)),
    )
  )
    throw new Error('The backup destination must be outside public web roots.');
  if (
    isWithin(sourceDirectory, destination) ||
    isWithin(sourceDirectory, destinationBeforeCreation)
  )
    throw new Error('The backup destination must be outside DATA_DIR.');

  if (!existsSync(destination))
    mkdirSync(destination, { recursive: true, mode: 0o700 });
  const destinationStats = lstatSync(destination);
  if (destinationStats.isSymbolicLink() || !destinationStats.isDirectory())
    throw new Error('The backup destination must be a real directory.');

  const destinationRealPath = realpathSync(destination);
  const destinationRealStats = lstatSync(destinationRealPath);
  if (
    publicRoots.some(
      (root) =>
        existsSync(root) && isWithin(realpathSync(root), destinationRealPath),
    )
  )
    throw new Error('The backup destination must be outside public web roots.');
  if (isWithin(sourceDirectory, destinationRealPath))
    throw new Error('The backup destination must be outside DATA_DIR.');
  if (
    process.platform !== 'win32' &&
    (destinationRealStats.mode & 0o700) !== 0o700
  )
    throw new Error('The backup destination must be accessible by its owner.');
  if (process.platform !== 'win32' && (destinationRealStats.mode & 0o077) !== 0)
    throw new Error(
      'The backup destination must not grant group or other access.',
    );

  const timestamp = createdAt.toISOString().replace(/[:.]/g, '-');
  const suffix = randomBytes(8).toString('hex');
  const fileName = `titanbyte-${timestamp}-${suffix}.sqlite`;
  const temporaryPath = join(destinationRealPath, `.${fileName}.partial`);
  const finalPath = join(destinationRealPath, fileName);
  if (existsSync(temporaryPath) || existsSync(finalPath))
    throw new Error(
      'The generated backup path already exists. Retry the command.',
    );

  const sourceRealPath = realpathSync(source);
  const sourceRealStats = lstatSync(sourceRealPath);
  if (
    process.platform !== 'win32' &&
    (sourceRealStats.dev !== sourceStats.dev ||
      sourceRealStats.ino !== sourceStats.ino)
  )
    throw new Error(
      'The configured SQLite database changed during validation.',
    );
  const sourceDatabase = new DatabaseSync(sourceRealPath, { readOnly: true });
  let backupDatabase;
  try {
    const openedSourceStats = lstatSync(sourceRealPath);
    if (
      process.platform !== 'win32' &&
      (openedSourceStats.dev !== sourceStats.dev ||
        openedSourceStats.ino !== sourceStats.ino)
    )
      throw new Error(
        'The configured SQLite database changed while opening the snapshot.',
      );
    sourceDatabase.exec('PRAGMA busy_timeout=5000;');
    assertDatabaseHealthy(sourceDatabase, 'The source database');
    await backup(sourceDatabase, temporaryPath);

    if (process.platform !== 'win32') chmodSync(temporaryPath, 0o600);
    backupDatabase = new DatabaseSync(temporaryPath, { readOnly: true });
    assertDatabaseHealthy(backupDatabase, 'The backup');
    backupDatabase.close();
    backupDatabase = undefined;

    const currentDestinationStats = lstatSync(destinationRealPath);
    if (
      currentDestinationStats.isSymbolicLink() ||
      !currentDestinationStats.isDirectory() ||
      (process.platform !== 'win32' &&
        (currentDestinationStats.dev !== destinationRealStats.dev ||
          currentDestinationStats.ino !== destinationRealStats.ino))
    )
      throw new Error(
        'The backup destination changed during snapshot creation; backup not published.',
      );
    if (
      process.platform !== 'win32' &&
      ((currentDestinationStats.mode & 0o700) !== 0o700 ||
        (currentDestinationStats.mode & 0o077) !== 0)
    )
      throw new Error(
        'The backup destination permissions changed during snapshot creation; backup not published.',
      );
    const currentSourceStats = lstatSync(sourceRealPath);
    if (
      currentSourceStats.nlink !== 1 ||
      (process.platform !== 'win32' &&
        (currentSourceStats.dev !== sourceStats.dev ||
          currentSourceStats.ino !== sourceStats.ino))
    )
      throw new Error(
        'The configured SQLite database changed while creating the snapshot.',
      );
    const currentSourceEntry = lstatSync(source);
    if (
      currentSourceEntry.isSymbolicLink() ||
      !currentSourceEntry.isFile() ||
      currentSourceEntry.nlink !== 1 ||
      (process.platform !== 'win32' &&
        (currentSourceEntry.dev !== sourceStats.dev ||
          currentSourceEntry.ino !== sourceStats.ino))
    )
      throw new Error(
        'The configured SQLite database path changed during snapshot creation.',
      );
    linkSync(temporaryPath, finalPath);
    try {
      unlinkSync(temporaryPath);
    } catch {
      // The verified backup is published; the extra link is private.
    }
    return finalPath;
  } catch (error) {
    if (backupDatabase) backupDatabase.close();
    try {
      unlinkSync(temporaryPath);
    } catch {
      // The temporary file may not have been created.
    }
    throw error;
  } finally {
    sourceDatabase.close();
  }
}

async function main() {
  const [destinationDirectory, ...extraArguments] = process.argv.slice(2);
  if (!destinationDirectory || extraArguments.length)
    throw new Error('Usage: npm run backup:db -- <private-backup-directory>');

  const dataDirectory = resolve(
    process.env.DATA_DIR || join(projectRoot, 'data'),
  );
  const sourcePath = join(dataDirectory, 'studio.sqlite');
  const backupPath = await createDatabaseBackup(
    sourcePath,
    destinationDirectory,
  );
  console.log(`Verified SQLite backup created: ${basename(backupPath)}`);
  console.log(`Destination: ${backupPath}`);
}

if (
  process.argv[1] &&
  resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
