import { defineConfig, devices } from '@playwright/test';

// The port is overridable because this repo is worked on in several worktrees at
// once, and a preview server from another one answering on the shared port is
// exactly the wrong-site readiness check the note below warns about.
const PORT = Number(process.env['PREVIEW_PORT'] ?? 4323);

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
    baseURL: `http://localhost:${PORT}`,
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'pnpm exec node --import ./tests/contact-provider.ts scripts/preview.ts',
    env: {
      PORT: String(PORT), CONTACT_FORM_SECRET: 'contact-test-secret',
      GMAIL_USER: 'form@gmail.com', GMAIL_APP_PASSWORD: 'test-app-password',
      CONTACT_TO: 'inbox@example.com', TURNSTILE_SECRET_KEY: 'test-secret',
      PUBLIC_TURNSTILE_SITE_KEY: 'test-site-key',
    },
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
