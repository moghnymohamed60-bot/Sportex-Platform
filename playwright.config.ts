import { defineConfig } from '@playwright/test';

const baseURL = process.env.E2E_URL ?? 'http://localhost:3100';

export default defineConfig({
  testDir: 'tests/e2e',
  timeout: 60_000,
  forbidOnly: !!process.env.CI,
  // The tests share one demo database.
  workers: process.env.CI ? 2 : 3,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL,
    // Edge comes with Windows, so nothing is downloaded on a developer's computer.
    channel: process.env.CI || process.platform !== 'win32' ? undefined : 'msedge',
    locale: 'en-GB',
    timezoneId: 'Africa/Cairo',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: 'pnpm start',
    url: `${baseURL}/api/health`,
    env: { ALLOW_DEMO: 'true' },
    reuseExistingServer: !process.env.CI,
    timeout: 60_000,
  },
});
