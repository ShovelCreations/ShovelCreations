const js = require('@eslint/js');
const globals = require('globals');
module.exports = [
  { ignores: ['node_modules/', '.build/', '.wrangler/', 'editor/', 'test-results/', 'playwright-report/', 'logos.js', 'index.html'] },
  js.configs.recommended,
  { files: ['**/*.js'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.browser, ...globals.serviceworker } } },
  { files: ['tests/**', 'e2e/**', 'eslint.config.js', 'playwright.config.js', 'niche-core.js', 'config.js', 'scripts/**'], languageOptions: { sourceType: 'commonjs', globals: { ...globals.node } } },
  { files: ['niche-core.js', 'config.js'], languageOptions: { globals: { ...globals.browser, ...globals.node } } },
  { files: ['scripts/audit.cjs'], languageOptions: { globals: { ...globals.browser, ...globals.node } } }, // CHECK runs in the page
  { files: ['**/*.mjs'], languageOptions: { ecmaVersion: 2024, sourceType: 'module', globals: { ...globals.node } } }
];
