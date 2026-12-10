const { devices } = require('@playwright/test');
module.exports = {
  testDir: 'tests',
  workers: 1,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: { baseURL: 'http://localhost:3100', trace: 'on-first-retry', screenshot: 'only-on-failure' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: 'node server.js',
    url: 'http://localhost:3100/api/health',
    env: { PORT: '3100', DB_PATH: ':memory:' },
    reuseExistingServer: !process.env.CI,
  },
};
