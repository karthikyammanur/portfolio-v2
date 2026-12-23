import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import site from '../../content/site.json' with { type: 'json' };

for (const theme of ['light', 'dark'] as const) {
  test(`page title photographs in ${theme}`, async ({ page }, info) => {
    test.setTimeout(120_000);
    await page.emulateMedia({ colorScheme: theme });
    const output = join(process.cwd(), 'docs/reference/page-plates');
    mkdirSync(output, { recursive: true });
    for (const [route, pick] of Object.entries(site.page_plates)) {
      await page.goto('/' + route + '/');
      const band = page.locator('.page-title-band');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(band).toHaveClass(/\bfixed-plate\b/);
      const image = band.getByRole('img', { name: pick.alt });
      await expect(image).toHaveAttribute('fetchpriority', 'high');
      await image.evaluate((el) => (el as HTMLImageElement).decode());
      await expect(band.getByRole('heading', { level: 1 })).toBeVisible();
      expect(await image.evaluate((el) => getComputedStyle(el).filter)).toBe('grayscale(1) brightness(0.62) contrast(1.08)');
      await page.evaluate(() => document.fonts.ready);
      const width = page.viewportSize()!.width;
      if (info.project.name !== 'tablet') {
        await band.screenshot({ path: join(output, `${route}-${width}-${theme === 'light' ? 'paper' : 'plate'}.png`) });
      }
    }
  });
}
