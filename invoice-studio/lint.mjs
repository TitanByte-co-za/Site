import { ESLint } from 'eslint';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = dirname(fileURLToPath(import.meta.url));
const repositoryRoot = resolve(projectRoot, '..');
const eslint = new ESLint({ cwd: repositoryRoot });
const results = await eslint.lintFiles(['invoice-studio', 'site']);
const formatter = await eslint.loadFormatter('stylish');
const output = formatter.format(results);
if (output) process.stdout.write(output);

const errorCount = results.reduce(
  (total, result) => total + result.errorCount,
  0,
);
const warningCount = results.reduce(
  (total, result) => total + result.warningCount,
  0,
);
console.log(
  `ESLint checked ${results.length} files: ${errorCount} errors, ${warningCount} warnings.`,
);
if (errorCount) process.exitCode = 1;
