import { expect, test } from '@playwright/test';

test('analytics loads once and queues only the correct pageview on static and runtime routes', async ({ page }) => {
  // Exercise the real SDK without sending test traffic to the analytics service.
  await page.route('**/_vercel/insights/script.js', (route) => route.fulfill({
    contentType: 'application/javascript', body: '/* transport stub: retain the SDK queue */',
  }));
  for (const [path, route] of [
    ['/', '/'], ['/projects/pondr/', '/projects/[slug]/'],
    ['/archive/cozumel-cruise/', '/archive/[location]/'], ['/contact', '/contact'],
  ]) {
    await page.goto(path!);
    await expect(page.locator('vercel-analytics')).toHaveCount(1);
    const script = page.locator('script[src="/_vercel/insights/script.js"]');
    await expect(script).toHaveCount(1);
    await expect(script).toHaveAttribute('defer', '');
    await expect(script).toHaveAttribute('data-sdkn', '@vercel/analytics/astro');
    await expect(script).toHaveAttribute('data-disable-auto-track', '1');
    await expect.poll(() => page.evaluate(() => Reflect.get(window, 'vaq')))
      .toEqual([['pageview', { route, path }]]);
  }
});

test('blocked analytics leaves page content and the exposure control usable', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.route('**/_vercel/insights/script.js', (route) => route.abort());
  await page.goto('/beyond');
  await expect(page.locator('main h1')).toBeVisible();
  await page.getByRole('radio', { name: 'Plate', exact: true }).check();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  expect(errors).toEqual([]);
});
