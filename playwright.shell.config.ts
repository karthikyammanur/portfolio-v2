import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
  testDir: './tests/e2e-shell',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4322',
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'pnpm build:shell && pnpm exec astro preview --config astro.shell.config.mjs --port 4322',
    url: 'http://localhost:4322/work',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
