// ESLint settings for the prototype: the recommended rules, a few more that keep the code plain to read, and
// Prettier left in charge of layout (eslint-config-prettier switches off every rule that would argue with it).
import js from '@eslint/js';
import globals from 'globals';
import prettier from 'eslint-config-prettier';

export default [
  // the game's files, this computer's own, the notes and the tools are not linted
  {
    ignores: [
      'dist/',
      'tests/out/',
      'node_modules/',
      'game/',
      'local/',
      'previews/',
      'docs/',
      'tools/',
    ],
  },
  js.configs.recommended,
  prettier,
  {
    languageOptions: { ecmaVersion: 2024, sourceType: 'module' },
    rules: {
      // braces on every block, even a one-line one (after eslint-config-prettier, which switches this rule off)
      curly: ['error', 'all'],
      // === and !==, except "x == null", which asks for null or undefined in one go
      eqeqeq: ['error', 'always', { null: 'ignore' }],
      // { name } rather than { name: name }, in what is taken apart as well
      'no-useless-rename': 'error',
      'no-var': 'error',
      'object-shorthand': ['error', 'always'],
      // one declaration a statement
      'one-var': ['error', 'never'],
      'prefer-const': 'error',
    },
  },
  { files: ['src/**/*.js'], languageOptions: { globals: globals.browser } },
  {
    // the checks run in Node; the browser tests run in Node and hand functions to the page
    files: ['checks/**/*.mjs', 'tests/**/*.mjs', '*.js', '*.mjs'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
