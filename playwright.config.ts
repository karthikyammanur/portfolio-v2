import { defineConfig, devices } from '@playwright/test';

/**
 * Screenshot and end-to-end harness. Keep one worker: the full-page capture
 * matrix can otherwise overwhelm Astro preview on Windows. A dedicated port
 * and owned server also prevent another worktree's dev process from satisfying
 * Playwright's readiness check with the wrong site.
 */
export default defineConfig({
  testDir: './tests/e2e',
  fullyParallel: true,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] !== undefined ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4323',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'pnpm exec astro preview --port 4323',
    url: 'http://localhost:4323',
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
