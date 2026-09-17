import { expect, test, type Page } from '@playwright/test';
import gallery from '../../content/gallery.json' with { type: 'json' };

async function traverseAndDecode(page: Page) {
  let height = await page.evaluate(() => document.documentElement.scrollHeight);
  const step = Math.max(1, Math.floor(page.viewportSize()!.height * 0.75));
  for (let y = 0; y < height; y += step) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(12);
    height = Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight));
  }
  await expect.poll(() => page.locator('[data-archive-grid] img').evaluateAll((images) =>
    images.filter((image) => (image as HTMLImageElement).naturalWidth > 0).length), { timeout: 120_000 })
    .toBe(gallery.images.length);
  await page.locator('[data-archive-grid] img').evaluateAll(async (images) => {
    await Promise.all(images.map(async (image) => {
      try { await (image as HTMLImageElement).decode(); } catch { /* surfaced by naturalWidth */ }
    }));
  });
}

test('the complete archive stress fixture decodes at CLS 0.000', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'The mobile fixture is the longest and most shift-sensitive layout.');
  await page.addInitScript(() => {
    Reflect.set(window, '__layoutShift', 0);
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
        if (!shift.hadRecentInput) {
          Reflect.set(window, '__layoutShift', Reflect.get(window, '__layoutShift') + shift.value);
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });
  });
  await page.goto('/archive-stress');
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('[data-archive-stress] [data-archive-tile]')).toHaveCount(gallery.images.length);
  await traverseAndDecode(page);
  const cls = await page.evaluate(() => Reflect.get(window, '__layoutShift'));
  expect(cls).toBe(0);
  await info.attach('stress-cls.json', {
    body: JSON.stringify({ images: gallery.images.length, decoded: gallery.images.length, cls }),
    contentType: 'application/json',
  });
});
