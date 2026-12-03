import { access, readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const ignoreFile = resolve(repositoryRoot, '.dockerignore');
const workflowFile = resolve(repositoryRoot, '.github', 'workflows', 'ci.yml');
const dockerfile = resolve(repositoryRoot, 'invoice-studio', 'Dockerfile');
const dockerfileOverride = resolve(
  repositoryRoot,
  'invoice-studio',
  'Dockerfile.dockerignore',
);
const requiredRules = [
  '.git',
  '**/node_modules',
  '**/data',
  '**/*.sqlite*',
  '**/.env',
  '**/.env.*',
  '**/.npmrc',
  '**/*.pem',
  '**/*.key',
  '**/*.p12',
  '**/*.pfx',
  '**/*.crt',
  '**/*.cer',
  '**/*.der',
  '**/.ssh',
  '**/id_rsa',
  '**/id_ed25519',
  '**/id_ecdsa',
  '**/id_dsa',
  'invoice-studio/meet/infrastructure',
  '**/*.zip',
  '**/*.test.mjs',
  '**/room.bundle.mjs',
  'work/',
];

const rules = new Set(
  (await readFile(ignoreFile, 'utf8'))
    .split(/\r?\n/)
    .map((rule) => rule.trim())
    .filter((rule) => rule && !rule.startsWith('#')),
);
const missingRules = requiredRules.filter((rule) => !rules.has(rule));
if (missingRules.length)
  throw new Error(
    `Docker context exclusions are missing: ${missingRules.join(', ')}`,
  );

try {
  await access(dockerfileOverride);
  throw new Error(
    'A Dockerfile-specific ignore file overrides the root security exclusions.',
  );
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const dockerfileSource = await readFile(dockerfile, 'utf8');
if (/^\s*COPY\s+\.\s+/im.test(dockerfileSource))
  throw new Error('Avoid copying the entire build context into the image.');

const workflowSource = await readFile(workflowFile, 'utf8');
if (
  !/^\s*run:\s*docker build\b[^\r\n]*\s-f\s+invoice-studio\/Dockerfile\b[^\r\n]*\s\.\s*$/im.test(
    workflowSource,
  )
)
  throw new Error(
    'CI must build the repository root with the tracked invoice-studio/Dockerfile.',
  );

console.log(
  `Validated ${requiredRules.length} Docker build-context exclusions, the root ignore policy, and CI's repository-root build command.`,
);
