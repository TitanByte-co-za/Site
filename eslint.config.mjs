import { createRequire } from 'node:module';

const require = createRequire(new URL('./invoice-studio/package.json', import.meta.url));
const js = require('@eslint/js');
const globals = require('globals');

const recommendedRules = {
  ...js.configs.recommended.rules,
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-unused-vars': ['error', {
    args: 'none',
    caughtErrors: 'none',
    ignoreRestSiblings: true
  }]
};

export default [
  { ignores: ['**/node_modules/**', 'invoice-studio/meet/public/room.bundle.mjs'] },
  {
    files: ['invoice-studio/**/*.mjs', 'site/**/*.mjs'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser }
    },
    rules: recommendedRules
  },
  {
    files: ['site/**/*.js'],
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: { ...globals.node, ...globals.browser }
    },
    rules: { ...recommendedRules, 'no-control-regex': 'off' }
  },
  {
    files: ['invoice-studio/reports.mjs', 'invoice-studio/signature/public/model.mjs'],
    rules: { 'no-control-regex': 'off' }
  }
];
