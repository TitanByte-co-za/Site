import { readdirSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(projectRoot, '..');
const sourceRoots = [
  join(repositoryRoot, 'invoice-studio'),
  join(repositoryRoot, 'site'),
];
const ignoredDirectories = new Set(['node_modules', '.git']);
const files = [];

function collect(directory) {
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name))
        collect(join(directory, entry.name));
    } else if (
      entry.isFile() &&
      ['.js', '.mjs'].includes(extname(entry.name))
    ) {
      files.push(join(directory, entry.name));
    }
  }
}

for (const root of sourceRoots) collect(root);

const failures = [];
for (const file of files.sort()) {
  const result = spawnSync(process.execPath, ['--check', file], {
    encoding: 'utf8',
  });
  if (result.error || result.status !== 0) {
    failures.push({
      file,
      output: result.error?.message || result.stderr || result.stdout,
    });
  }
}

if (failures.length) {
  for (const failure of failures) {
    console.error(`Syntax check failed: ${failure.file}`);
    if (failure.output) console.error(failure.output.trim());
  }
  process.exitCode = 1;
} else {
  console.log(`Syntax check passed for ${files.length} JavaScript files.`);
}
