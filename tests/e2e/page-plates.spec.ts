import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import beyond from '../../content/beyond.json' with { type: 'json' };
import gallery from '../../content/gallery.json' with { type: 'json' };
import site from '../../content/site.json' with { type: 'json' };

for (const theme of ['light', 'dark'] as const) {
  test(`page title photographs in ${theme}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: theme });
    const output = join(process.cwd(), 'docs/reference/page-plates');
    mkdirSync(output, { recursive: true });
    const viewport = page.viewportSize()!;
    for (const [route, pick] of Object.entries(site.page_plates)) {
      await page.goto('/' + route + '/');
      const band = page.locator('.page-title-band');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      const scenery = page.locator('[data-page-scenery]');
      const image = scenery.locator('img');
      await expect(image).toHaveAttribute('alt', pick.alt);
      await expect(image).toHaveAttribute('loading', 'lazy');
      await expect(image).toHaveAttribute('fetchpriority', 'low');
      // Held out of layout for 300ms so its request starts after the title paints.
      await expect(image).toBeVisible();
      await image.evaluate((el) => (el as HTMLImageElement).decode());
      const order = await page.evaluate(() => new Promise<{ lcp: number; backdrop: number }>((resolve) => {
        new PerformanceObserver((list) => {
          const lcp = list.getEntries().at(-1)!.startTime;
          const src = document.querySelector<HTMLImageElement>('[data-page-scenery] img')!.currentSrc;
          const backdrop = performance.getEntriesByName(src)[0]?.startTime ?? -1;
          resolve({ lcp, backdrop });
        }).observe({ type: 'largest-contentful-paint', buffered: true });
      }));
      expect(order.backdrop).toBeGreaterThan(order.lcp);
      await expect(band.getByRole('heading', { level: 1 })).toBeVisible();
      await expect(image).toHaveCSS('filter', theme === 'light'
        ? 'grayscale(1) brightness(1.12) contrast(0.92)'
        : 'grayscale(1) brightness(0.62) contrast(1.08)');
      await page.evaluate(() => document.fonts.ready);
      const header = await page.getByRole('banner').boundingBox();
      const title = await band.boundingBox();
      const backdrop = await image.boundingBox();
      expect(backdrop!.y).toBe(header!.y);
      expect(backdrop!.y + backdrop!.height).toBeCloseTo(title!.y + title!.height);
      expect(backdrop!.width).toBe(header!.width);
      const content = await page.locator('.page-title-band + div').boundingBox();
      expect(content!.y).toBeCloseTo(backdrop!.y + backdrop!.height);
      expect(content!.y).toBeGreaterThanOrEqual(viewport.height);
      // Only /beyond opens with prose (brief 9.4), and only its intro.
      await expect(band.locator('p')).toHaveText(route === 'beyond' ? [beyond.intro] : []);
      const source = gallery.images.find(({ public_id }) => public_id === pick.public_id)!;
      const url = await image.evaluate((element: HTMLImageElement) => element.currentSrc);
      const crop = url.split('/upload/')[1]?.match(/^w_([0-9]+),h_([0-9]+),c_fill,g_auto,/);
      expect(crop).toBeTruthy();
      const lifted = 'lift_shadows' in pick;
      expect(url).toContain(lifted ? ',q_auto:best,' : ',q_auto,');
      expect(url.includes(',e_gamma:60/')).toBe(lifted);
      const cropWidth = Number(crop![1]);
      const cropHeight = Number(crop![2]);
      expect(cropWidth).toBeLessThanOrEqual(source.width);
      expect(cropHeight).toBeLessThanOrEqual(source.height);
      const ratio = cropWidth / cropHeight;
      expect(cropWidth).toBeGreaterThanOrEqual(Math.floor(Math.min(
        Math.max(backdrop!.width, backdrop!.height * ratio), source.width, source.height * ratio,
      )));
      const { width } = viewport;
      if (info.project.name !== 'tablet') {
        await scenery.screenshot({ path: join(output, `${route}-${width}-${theme === 'light' ? 'paper' : 'plate'}.png`) });
      }
    }
  });
}
