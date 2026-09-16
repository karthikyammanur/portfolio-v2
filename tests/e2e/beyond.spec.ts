import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import beyond from '../../content/beyond.json' with { type: 'json' };
import site from '../../content/site.json' with { type: 'json' };
import { expectJsonCopy } from './content-copy.ts';

for (const theme of ['light', 'dark'] as const) {
  test(`/beyond ${theme}: content, archive, colophon, scripts, CLS, axe and screenshot`, async ({ page }, info) => {
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'no-preference' });
    await page.addInitScript((value) => {
      if (localStorage.getItem('theme') === null) localStorage.setItem('theme', value);
      Reflect.set(window, '__layoutShift', 0);
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
          if (!shift.hadRecentInput) Reflect.set(window, '__layoutShift', Reflect.get(window, '__layoutShift') + shift.value);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    }, theme);
    expect((await page.goto('/beyond'))?.status()).toBe(200);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('h1')).toHaveText(site.beyond.title);
    await expect(page.locator('header [aria-current="page"]')).toHaveAttribute('href', '/beyond');
    await expect(page.locator('header')).toContainText(site.shell.navigation.beyond);
    await expect(page.locator('main ol')).toHaveCount(1);
    await expect(page.locator('main ol .row-title')).toHaveText(beyond.music.albums.map((album) => album.title));
    await expect(page.locator('main ol .meta')).toHaveText(['01', '02', '03']);
    await expect(page.locator('body')).not.toContainText(/pineapple|kiwi|leaner|gym|food|TRON shaped/i);
    await expect(page.getByText(site.colophon_origin, { exact: true })).toHaveCount(1);
    await expect(page.locator('footer')).toContainText(site.colophon_origin);
    await expectJsonCopy(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => Reflect.get(window, '__layoutShift'))).toBe(0);
    const directory = join(process.cwd(), 'docs/reference/beyond');
    mkdirSync(directory, { recursive: true });
    await page.mouse.move(0, 0);
    await page.screenshot({ path: join(directory, `${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`), fullPage: true });
    const scripts = await page.locator('script').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('src') || node.textContent));
    const archive = page.getByRole('link', { name: site.beyond.archive_link });
    await archive.focus();
    expect(await archive.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid');
    expect((await archive.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await archive.press('Enter');
    await expect(page).toHaveURL(/\/archive\/?$/);
    await expect(page.locator('h1')).toHaveText(site.shell.navigation.archive);
    await expect(page.locator('header [aria-current="page"]')).toHaveAttribute('href', '/beyond');
    await page.getByRole('link', { name: site.shell.navigation.beyond, exact: true }).click();
    const otherTheme = theme === 'light' ? 'dark' : 'light';
    await page.getByRole('radio', { name: otherTheme === 'dark' ? site.shell.exposure.plate : site.shell.exposure.paper }).check();
    // The existing root view transition applies the choice asynchronously.
    await expect(page.locator('html')).toHaveAttribute('data-theme', otherTheme);
    await expect.poll(() => page.evaluate(() => localStorage.getItem('theme'))).toBe(otherTheme);
    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', otherTheme);
    await page.goto('/projects');
    expect(await page.locator('script').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('src') || node.textContent))).toEqual(scripts);
    expect(errors).toEqual([]);
  });
}
