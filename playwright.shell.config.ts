import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env['SHELL_PORT'] ?? 4322);

export default defineConfig({
  testDir: './tests/e2e-shell',
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  reporter: 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    browserName: 'chromium',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    /*
     * `astro preview` needs an adapter to SERVE, and this fixture build
     * deliberately has none (see astro.shell.config.mjs). scripts/preview.ts
     * serves the built directory directly, which is all these static fixtures
     * need -- the shell suite never exercises an endpoint.
     */
    command: 'pnpm build:shell && pnpm exec node scripts/preview.ts',
    env: { PORT: String(PORT), PREVIEW_CLIENT: '.astro/shell-dist' },
    url: `http://localhost:${PORT}/projects`,
    reuseExistingServer: false,
    timeout: 120_000,
  },
});
