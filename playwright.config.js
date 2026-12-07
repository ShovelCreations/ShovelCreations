const { defineConfig, devices } = require('@playwright/test');
const fs = require('fs');
const vars = fs.existsSync('.dev.vars') ? fs.readFileSync('.dev.vars', 'utf8') : '';
process.env.TEST_KEY ||= (vars.match(/^TEST_KEY=(.+)$/m) || [])[1] || '';
const BASE = process.env.BASE_URL || 'http://localhost:8787';
module.exports = defineConfig({
  testDir: 'e2e', timeout: 120000, expect: { timeout: 20000 }, workers: 1, reporter: 'list',
  use: { baseURL: BASE, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 800 } } },
    { name: 'pixel', use: { ...devices['Pixel 7'] } },
  ],
  webServer: process.env.BASE_URL ? undefined : { command: 'npm run db:local && npm run dev', url: BASE + '/app/', reuseExistingServer: true, timeout: 180000 },
});
