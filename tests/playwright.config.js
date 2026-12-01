// @ts-check
const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: '.',
  globalSetup: require.resolve('./global-setup.js'),
  outputDir: './test-results',
  fullyParallel: true,
  reporter: 'list',
  use: { browserName: 'chromium' },
  projects: [
    { name: 'phone', testIgnore: /(build|remap)\.spec/, use: { viewport: { width: 390, height: 844 } } },
    { name: 'desktop', use: { viewport: { width: 1280, height: 900 } } },
  ],
});
