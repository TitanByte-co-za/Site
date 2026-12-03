import { randomBytes } from 'node:crypto';
import {
  chmodSync,
  existsSync,
  linkSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  unlinkSync,
} from 'node:fs';
import { DatabaseSync, backup } from 'node:sqlite';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const publicRoots = [
  resolve(projectRoot, 'public'),
  resolve(projectRoot, '../site'),
];
const migrationNames = readdirSync(new URL('./migrations/', import.meta.url))
  .filter((name) => name.endsWith('.sql'))
  .sort();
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

function assertTrustedParent(candidate) {
  let parent = dirname(candidate);
  while (!existsSync(parent)) {
    const ancestor = dirname(parent);
    if (ancestor === parent)
      throw new Error('The restore directory has no existing parent.');
    parent = ancestor;
  }
  const parentStats = lstatSync(realpathSync(parent));
  if (!parentStats.isDirectory())
    throw new Error('The restore directory parent must be a real directory.');
  if (
    process.platform !== 'win32' &&
    (parentStats.mode & 0o022) !== 0 &&
    (parentStats.mode & 0o1000) === 0
  )
    throw new Error(
      'The restore directory must have a trusted parent or a sticky-bit parent.',
    );
}

function quoteIdentifier(identifier) {
  return `"${identifier.replaceAll('"', '""')}"`;
}

function schemaShape(database) {
  const tables = database
    .prepare(
      "SELECT name, sql FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .all()
    .map(({ name, sql }) => {
      const table = quoteIdentifier(name);
      return {
        name,
        definition: sql?.replaceAll(/\s+/g, ' ').trim(),
        columns: database.prepare(`PRAGMA table_xinfo(${table})`).all(),
        foreignKeys: database
          .prepare(`PRAGMA foreign_key_list(${table})`)
          .all(),
        indexes: database
          .prepare(`PRAGMA index_list(${table})`)
          .all()
          .map((index) => ({
            ...index,
            columns: database
              .prepare(`PRAGMA index_xinfo(${quoteIdentifier(index.name)})`)
              .all(),
          })),
      };
    });
  const objects = database
    .prepare(
      "SELECT type, name, tbl_name, sql FROM sqlite_master WHERE type IN ('index','trigger','view') AND name NOT LIKE 'sqlite_%' ORDER BY type, name",
    )
    .all()
    .map((object) => ({
      ...object,
      sql:
        object.type === 'trigger'
          ? object.sql?.replaceAll(/\s+/g, ' ').trim()
          : undefined,
    }));
  return { tables, objects };
}

function expectedSchema(migrationCount) {
  const database = new DatabaseSync(':memory:');
  try {
    database.exec(`
      PRAGMA foreign_keys=ON;
      CREATE TABLE users(id INTEGER PRIMARY KEY,username TEXT UNIQUE,salt TEXT,hash TEXT);
      CREATE TABLE sessions(token TEXT PRIMARY KEY, uid INTEGER, expires INTEGER);
      CREATE TABLE credits(uid INTEGER, day TEXT, used INTEGER, PRIMARY KEY(uid,day));
      CREATE TABLE profiles (
        uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
        name TEXT NOT NULL, email TEXT NOT NULL, phone TEXT NOT NULL, character TEXT NOT NULL
      );
      CREATE TABLE studio_migrations(name TEXT PRIMARY KEY, applied TEXT NOT NULL);
    `);
    for (const name of migrationNames.slice(0, migrationCount)) {
      database.exec(
        readFileSync(new URL(`./migrations/${name}`, import.meta.url), 'utf8'),
      );
      database
        .prepare('INSERT INTO studio_migrations(name, applied) VALUES(?, ?)')
        .run(name, 'schema-validation');
    }
    return schemaShape(database);
  } finally {
    database.close();
  }
}

function validateDatabase(database, label) {
  if (
    database.prepare('PRAGMA integrity_check').get()?.integrity_check !== 'ok'
  )
    throw new Error(`${label} failed SQLite integrity_check.`);
  if (database.prepare('PRAGMA foreign_key_check').all().length)
    throw new Error(`${label} contains foreign-key violations.`);

  const tables = new Set(
    database
      .prepare("SELECT name FROM sqlite_master WHERE type='table'")
      .all()
      .map((row) => row.name),
  );
  for (const table of ['users', 'sessions', 'credits', 'studio_migrations'])
    if (!tables.has(table))
      throw new Error(`${label} is missing required table ${table}.`);

  const migrations = database
    .prepare('SELECT name FROM studio_migrations')
    .all()
    .map((row) => row.name);
  const orderedMigrations = [...migrations].sort();
  if (
    !migrations.length ||
    orderedMigrations.some((name, index) => name !== migrationNames[index])
  )
    throw new Error(
      `${label} has no contiguous, recognizable TitanByte migration history.`,
    );
  const actualSchema = schemaShape(database);
  const recordedSchema = expectedSchema(orderedMigrations.length);
  if (JSON.stringify(actualSchema) !== JSON.stringify(recordedSchema)) {
    const actualTables = new Map(
      actualSchema.tables.map((table) => [table.name, table]),
    );
    const recordedTables = new Map(
      recordedSchema.tables.map((table) => [table.name, table]),
    );
    const actualObjects = new Map(
      actualSchema.objects.map((object) => [
        `${object.type}:${object.name}`,
        object,
      ]),
    );
    const recordedObjects = new Map(
      recordedSchema.objects.map((object) => [
        `${object.type}:${object.name}`,
        object,
      ]),
    );
    const tableDifferences = [
      ...new Set([...actualTables.keys(), ...recordedTables.keys()]),
    ].filter(
      (name) =>
        JSON.stringify(actualTables.get(name)) !==
        JSON.stringify(recordedTables.get(name)),
    );
    const objectDifferences = [
      ...new Set([...actualObjects.keys(), ...recordedObjects.keys()]),
    ].filter(
      (name) =>
        JSON.stringify(actualObjects.get(name)) !==
        JSON.stringify(recordedObjects.get(name)),
    );
    throw new Error(
      `${label} schema does not match its recorded TitanByte migration history (tables: ${tableDifferences.join(', ') || 'none'}; objects: ${objectDifferences.join(', ') || 'none'}).`,
    );
  }
}

export async function restoreDatabaseBackup(backupPath, dataDirectory) {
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
  assertTrustedParent(destination);

  const sourceDatabase = new DatabaseSync(realpathSync(source), {
    readOnly: true,
  });
  try {
    validateDatabase(sourceDatabase, 'The SQLite backup');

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
      throw new Error(
        'The restore directory must be outside public web roots.',
      );
    const stats = lstatSync(destinationRealPath);
    if (!stats.isDirectory() || readdirSync(destinationRealPath).length)
      throw new Error(
        'The restore destination must be an empty real directory; existing data was not changed.',
      );
    if (process.platform !== 'win32' && (stats.mode & 0o077) !== 0)
      throw new Error(
        'The restore directory must not grant group or other access.',
      );
    assertTrustedParent(destinationRealPath);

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
      await backup(sourceDatabase, temporaryPath);
      const restoredDatabase = new DatabaseSync(temporaryPath, {
        readOnly: true,
      });
      try {
        validateDatabase(restoredDatabase, 'The restored database');
      } finally {
        restoredDatabase.close();
      }
      if (process.platform !== 'win32') chmodSync(temporaryPath, 0o600);
      const currentDestinationStats = lstatSync(destinationRealPath);
      if (
        currentDestinationStats.isSymbolicLink() ||
        !currentDestinationStats.isDirectory() ||
        (process.platform !== 'win32' &&
          (currentDestinationStats.dev !== stats.dev ||
            currentDestinationStats.ino !== stats.ino))
      )
        throw new Error(
          'The restore directory changed during restoration; existing data was not changed.',
        );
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
  } finally {
    sourceDatabase.close();
  }
}

async function main() {
  const [backupPath, dataDirectory, ...extraArguments] = process.argv.slice(2);
  if (!backupPath || !dataDirectory || extraArguments.length)
    throw new Error(
      'Usage: npm run restore:db -- <verified-backup.sqlite> <empty-data-directory>',
    );
  const restoredPath = await restoreDatabaseBackup(backupPath, dataDirectory);
  console.log('Verified SQLite backup restored to an empty data directory.');
  console.log(`Database: ${restoredPath}`);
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
