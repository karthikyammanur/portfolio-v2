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
    /*
     * These six images are the visual reference the rest of the build gets
     * compared against, so nothing outside the page may appear in them.
     *
     * Playwright's bundled Chromium already runs a throwaway profile with no
     * extensions, but the browser is pinned explicitly here rather than left to
     * the device descriptor's default: `channel` is one edit away from pointing
     * at the installed Chrome, which loads the real user profile, its
     * extensions, and whatever those inject into the page. A capture that
     * silently gains a toolbar is worse than a failed capture, because it gets
     * reviewed as if it were the design.
     *
     * --disable-extensions and --hide-scrollbars are belt and braces: the
     * first makes the guarantee explicit rather than incidental, the second
     * keeps the scrollbar gutter out of a fullPage stitch of an 8000px page.
     */
    browserName: 'chromium',
    launchOptions: {
      args: ['--disable-extensions', '--hide-scrollbars', '--force-device-scale-factor=1'],
    },
  },
  /*
   * The three captured widths. `browserName` is respread AFTER the device
   * descriptor in each project: a project's `use` overrides the top-level one,
   * and devices['Desktop Chrome'] carries defaultBrowserType, so spreading it
   * last would quietly undo the pin above.
   */
  projects: [
    {
      name: 'mobile',
      use: { ...devices['Desktop Chrome'], browserName: 'chromium', viewport: { width: 375, height: 812 } },
    },
    {
      name: 'tablet',
      use: { ...devices['Desktop Chrome'], browserName: 'chromium', viewport: { width: 768, height: 1024 } },
    },
    {
      name: 'desktop',
      use: { ...devices['Desktop Chrome'], browserName: 'chromium', viewport: { width: 1440, height: 900 } },
    },
  ],
  webServer: {
    command: 'pnpm dev',
    // Astro 7 automatically detaches when it detects a coding agent. This is
    // its child-process flag: keep this test-owned process in the foreground
    // so Playwright can wait for readiness and terminate it after the suite.
    env: { ASTRO_DEV_BACKGROUND: '1' },
    url: 'http://localhost:4321',
    reuseExistingServer: process.env['CI'] === undefined,
    // A cold Astro dev start plus the first compile of the largest page in the
    // repo is slower than Playwright's 60s default on a cold node_modules.
    timeout: 180_000,
  },
});
