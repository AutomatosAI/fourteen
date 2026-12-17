// The server's lint, for a Node server:
// - no console anywhere: the logger (src/logger.ts) writes to stdout itself, and nothing else logs;
// - no fetch outside src/automatos/: that module is the one caller of Automatos, and the rule is
//   lifted there, and for the two other calls out: Expo's push service (src/push/expo.ts) and the
//   reports webhook (src/safety/webhook.ts). node:https is refused the same way everywhere but
//   src/moves/transport.ts, the one GET to wger for the pictures of the moves;
// - @clerk/backend only in src/clerk/: the one module that calls Clerk;
// - the size limits: files warn over 400 lines and fail over 800, functions 50 lines (tests
//   exempt), depth 4, complexity 10;
// - type-aware checks on the TypeScript: no floating promise, no promise where a value is expected.
import js from '@eslint/js';
import { builtinRules } from 'eslint/use-at-your-own-risk';
import tseslint from 'typescript-eslint';

const ONE_WAY_OUT = 'Only src/automatos/ calls Automatos: nothing else uses fetch (but push/expo.ts and safety/webhook.ts).';
const CLERK_ONLY_IN_CLERK = { group: ['@clerk/*'], message: 'Only src/clerk/ calls Clerk: use the Clerk in AppDeps.' };
const NO_HTTPS = { group: ['node:https', 'https', 'node:http2'], message: 'Only src/moves/transport.ts uses node:https: see ONE_WAY_OUT.' };
const ONE_WAY_TO_CLERK = { patterns: [CLERK_ONLY_IN_CLERK, NO_HTTPS] };
const TEST_FILES = ['src/**/__tests__/**'];
const BROWSER = [
  'document', 'window', 'location', 'navigator', 'localStorage', 'performance', 'matchMedia', 'getComputedStyle',
  'requestAnimationFrame', 'cancelAnimationFrame', 'setTimeout', 'clearTimeout', 'devicePixelRatio', 'innerHeight', 'scrollY',
  'ResizeObserver', 'IntersectionObserver', 'CustomEvent', 'reportError', 'addEventListener',
];
// A second name for the core max-lines rule, so a file can warn at 400 and fail at 800.
const shapePlugin = { rules: { 'target-file-lines': builtinRules.get('max-lines') } };

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['**/*.ts'],
    extends: [tseslint.configs.recommendedTypeChecked],
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', destructuredArrayIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-floating-promises': 'error',
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: { globals: { process: 'readonly', console: 'readonly', URL: 'readonly' } },
  },
  {
    // The public website's own scripts: they run in a browser, and fetch stays refused there too.
    files: ['site/**/*.js'],
    languageOptions: { globals: Object.fromEntries(BROWSER.map((name) => [name, 'readonly'])) },
  },
  {
    files: ['site/js/first-paint.js'],
    languageOptions: { sourceType: 'script' },
  },
  {
    plugins: { shape: shapePlugin },
    rules: {
      'no-console': 'error',
      'no-restricted-globals': ['error', { name: 'fetch', message: ONE_WAY_OUT }],
      'no-restricted-properties': ['error', { object: 'globalThis', property: 'fetch', message: ONE_WAY_OUT }],
      'no-restricted-imports': ['error', ONE_WAY_TO_CLERK],
      'max-lines': ['error', { max: 800, skipBlankLines: true, skipComments: true }],
      'shape/target-file-lines': ['warn', { max: 400, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 50, skipBlankLines: true, skipComments: true, IIFEs: true }],
      'max-depth': ['error', 4],
      complexity: ['error', 10],
    },
  },
  {
    files: ['src/clerk/**'],
    rules: { 'no-restricted-imports': ['error', { patterns: [NO_HTTPS] }] },
  },
  {
    files: ['src/moves/transport.ts'],
    rules: { 'no-restricted-imports': ['error', { patterns: [CLERK_ONLY_IN_CLERK] }] },
  },
  {
    files: ['src/automatos/**', 'src/push/expo.ts', 'src/safety/webhook.ts'],
    rules: { 'no-restricted-globals': 'off', 'no-restricted-properties': 'off' },
  },
  {
    files: TEST_FILES,
    rules: {
      'max-lines-per-function': 'off',
      'max-depth': 'off',
      'no-restricted-globals': 'off',
      'no-restricted-properties': 'off',
      '@typescript-eslint/unbound-method': 'off',
    },
  },
);
