import { defineConfig, devices } from '@playwright/test';

/**
 * The styleguide harness. Separate from playwright.config.ts, and it has to be.
 *
 * The base config serves `pnpm preview`, which serves dist/ -- and the
 * styleguide is deliberately absent from dist/. So this config runs `pnpm dev`
 * instead, which is the only place the route exists. A `webServer` is per
 * config, not per project, so one config cannot serve both origins; that is the
 * whole reason there are two files rather than an extra project.
 *
 * testDir is a SEPARATE directory for the same reason. The base config's
 * testDir is ./tests/e2e, so a spec dropped in there would be swept into
 * `pnpm test:e2e` -- and therefore into `pnpm verify` -- and run against
 * preview, where /styleguide is a 404. Keeping the two directories apart is
 * what keeps the gate green.
 *
 * Not wired into `pnpm verify`. Both configs bind port 4321, so running the
 * screenshot pass concurrently with the e2e pass would collide. `pnpm shots` is
 * an authoring command, run deliberately.
 */
export default defineConfig({
  testDir: './tests/e2e-styleguide',
  // Six captures share one output directory, and the dev server compiles the
  // route on first request. Serial keeps both predictable.
  fullyParallel: false,
  workers: 1,
  forbidOnly: Boolean(process.env['CI']),
  retries: process.env['CI'] !== undefined ? 2 : 0,
  reporter: 'list',
  use: {
    baseURL: 'http://localhost:4321',
    trace: 'on-first-retry',
  },
  projects: [
    { name: 'mobile', use: { ...devices['Desktop Chrome'], viewport: { width: 375, height: 812 } } },
    { name: 'tablet', use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 } } },
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
  ],
  webServer: {
    command: 'pnpm dev',
    url: 'http://localhost:4321',
    reuseExistingServer: process.env['CI'] === undefined,
    // A cold Astro dev start plus the first compile of the largest page in the
    // repo is slower than Playwright's 60s default on a cold node_modules.
    timeout: 180_000,
  },
});
