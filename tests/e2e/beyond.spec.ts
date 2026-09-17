import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import beyond from '../../content/beyond.json' with { type: 'json' };
import site from '../../content/site.json' with { type: 'json' };
import { expectJsonCopy } from './content-copy.ts';
import { slugify } from '../../scripts/schema.ts';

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
    const albums = page.locator('li.album');
    await expect(albums).toHaveCount(3);
    for (const [index, album] of beyond.music.albums.entries()) {
      const row = albums.nth(index);
      await expect(row).toHaveAttribute('data-album', slugify(album.title));
      const cover = row.locator('img');
      await cover.scrollIntoViewIfNeeded();
      await cover.evaluate((image: HTMLImageElement) => image.decode());
      await expect(cover).toHaveAttribute('alt', '');
      await expect(cover).toHaveAttribute('loading', 'lazy');
      // No candidate may exceed twice the widest slot this cover ever paints.
      const srcset = (await cover.getAttribute('srcset')) ?? '';
      const candidates = [...srcset.matchAll(/\s(\d+)w/g)].map((match) => Number(match[1]));
      expect(candidates.length).toBeGreaterThan(0);
      expect(Math.max(...candidates)).toBeLessThanOrEqual(552);
      await expect(cover).toHaveCSS('filter', 'none');
      await expect(row.locator('a, button, dialog')).toHaveCount(0);
      const dimensions = await cover.evaluate((image: HTMLImageElement) => ({
        width: image.getBoundingClientRect().width, height: image.getBoundingClientRect().height,
        originalWidth: image.naturalWidth, originalHeight: image.naturalHeight, src: image.currentSrc,
      }));
      expect(dimensions.src).toContain(slugify(album.title));
      expect(dimensions.src).toMatch(/\.avif$/);
      expect(dimensions.originalWidth).toBeGreaterThan(0);
      expect(dimensions.originalWidth).toBe(dimensions.originalHeight);
      expect(dimensions.width).toBeCloseTo(dimensions.height, 1);
      // Mobile gives the cover a narrower column than tablet and desktop, so the
      // intro paragraph stays the LCP element. See the note in beyond.astro.
      const wide = page.viewportSize()!.width >= 768;
      const gap = wide ? 24 : 16;
      const share = wide ? 2 / 5 : 1 / 3;
      expect(dimensions.width).toBeCloseTo(((await row.boundingBox())!.width - gap) * share, 1);
    }
    await page.evaluate(() => scrollTo(0, 0));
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
