// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // src/vendor is the web's code, copied by scripts/sync-ink.mjs: linted there, never edited here.
    ignores: ['dist/*', '.claude/**', 'design/**', 'src/vendor/**'],
  },
]);
