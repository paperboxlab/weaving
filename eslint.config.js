import js from '@eslint/js';
import globals from 'globals';

export default [
  { ignores: ['dist/**', 'coverage/**', 'playwright-report/**', 'test-results/**'] },
  js.configs.recommended,
  { rules: { 'max-len': ['error', { code: 100 }] } },
  { files: ['tests/**/*.js'], languageOptions: { globals: globals.browser } },
  {
    files: ['src/**/*.js'],
    languageOptions: { globals: globals.browser },
    rules: {
      camelcase: ['error', { properties: 'never', ignoreImports: true }],
    },
  },
];
