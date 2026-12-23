import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import projects from '../../content/projects.json' with { type: 'json' };
import { expectJsonCopy } from './content-copy.ts';
import { loadLocalImages } from './local-images.ts';

const illustrated = readdirSync('src/assets/projects').map((file) => basename(file, extname(file)));
const captures = ['pondr', 'celestai'];
const output = 'docs/reference/local-images';

for (const theme of ['light', 'dark'] as const) {
  test(`local images ${theme}: every record CLS, coverage, formats, interaction and screenshots`, async ({ page }, info) => {
    test.setTimeout(120_000);
    const register = theme === 'light' ? 'paper' : 'plate';
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'no-preference' });
    await page.addInitScript((value) => {
      localStorage.setItem('theme', value);
      Reflect.set(window, '__imageCLS', 0);
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
          if (!shift.hadRecentInput) Reflect.set(window, '__imageCLS', Reflect.get(window, '__imageCLS') + shift.value);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    }, theme);
    const measured: Record<string, number> = {};
    mkdirSync(output, { recursive: true });
    for (const project of projects.projects) {
      const response = await page.goto(`/projects/${project.slug}/`);
      expect(response?.status()).toBe(200);
      await loadLocalImages(page);
      const figure = page.locator('[data-local-image]');
      await expect(figure).toHaveCount(illustrated.includes(project.slug) ? 1 : 0);
      measured[project.slug] = await page.evaluate(() => Reflect.get(window, '__imageCLS'));
      expect(measured[project.slug], project.slug).toBe(0);
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), project.slug).toBe(true);
      if (illustrated.includes(project.slug)) {
        const img = figure.locator('img');
        const destination = project.live_url ?? project.demo_video ?? project.repo;
        const link = figure.locator('a');
        await expect(link).toHaveCount(destination ? 1 : 0);
        if (destination) {
          await expect(link).toHaveAttribute('href', destination);
          await expect(link).toHaveAttribute('target', '_blank');
          await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        }
        const viewport = page.viewportSize()!.width;
        // Six columns on the prose column at tablet and desktop; full width on a phone.
        const content = Math.min(viewport - 32, 1440);
        const columns = viewport >= 1200 ? 12 : viewport >= 768 ? 8 : 0;
        expect((await img.boundingBox())!.width, project.slug).toBeCloseTo(
          columns === 0 ? content : (content - (columns - 1) * 12) / columns * 6 + 5 * 12, 1);
        await expect(img).toHaveCSS('filter', theme === 'light'
          ? 'grayscale(1) contrast(1.25) brightness(1.08)' : 'grayscale(1) contrast(1.15) brightness(0.82)');
        expect(await img.evaluate((element: HTMLImageElement) => element.currentSrc)).toMatch(/\/_astro\/.*\.avif$/);
      }
      if (captures.includes(project.slug)) {
        await expectJsonCopy(page);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        await page.screenshot({ path: join(output, `${project.slug}-${info.project.name}-${register}.png`), fullPage: true });
        const control = figure.locator('a');
        const img = figure.locator('img');
        await control.scrollIntoViewIfNeeded();
        const before = await img.boundingBox();
        await control.hover();
        const color = theme === 'light' ? 'grayscale(0) contrast(1.25) brightness(1.08)' : 'grayscale(0) contrast(1.15) brightness(0.82)';
        await expect(img).toHaveCSS('filter', color);
        await expect(img).toHaveCSS('transition-duration', '0.12s');
        await expect(img).toHaveCSS('transition-timing-function', 'linear');
        expect(await img.boundingBox()).toEqual(before);
        await expect(img).toHaveCSS('transform', 'none');
        await expect(img).toHaveCSS('box-shadow', 'none');
        if (project.slug === 'pondr') {
          await figure.screenshot({ path: join(output, `pondr-hover-${info.project.name}-${register}.png`) });
        }
        await page.mouse.move(0, 0);
        await control.focus();
        await expect(img).toHaveCSS('filter', color);
        await expect(control).toHaveCSS('outline-style', 'solid');
        const destination = project.live_url ?? project.demo_video ?? project.repo!;
        await page.context().route(destination, (route) => route.fulfill({ status: 200, body: '<title>Destination</title>' }));
        const opened = page.waitForEvent('popup');
        await control.press('Enter');
        const popup = await opened;
        await popup.waitForLoadState('domcontentloaded');
        expect(popup.url()).toBe(destination);
        await popup.close();
        expect(await page.evaluate(() => Reflect.get(window, '__imageCLS'))).toBe(0);
      }
    }
    writeFileSync(join(output, `cls-${info.project.name}-${register}.json`), `${JSON.stringify(measured, null, 2)}\n`);

    await page.goto('/experience/');
    await loadLocalImages(page);
    await expect(page.locator('main img')).toHaveCount(0);
    await expect(page.locator('[data-page-scenery] img')).toHaveCount(1);
    expect(await page.evaluate(() => Reflect.get(window, '__imageCLS'))).toBe(0);
  });
}

test.describe('touch project destination', () => {
  test.use({ hasTouch: true });
  test('one tap follows the image destination without an intermediate color toggle', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/projects/pondr/');
    const destination = projects.projects.find((project) => project.slug === 'pondr')!.demo_video!;
    await page.context().route(destination, (route) => route.fulfill({ status: 200, body: '<title>Destination</title>' }));
    await expect(page.locator('[data-local-image] details')).toHaveCount(0);
    const opened = page.waitForEvent('popup');
    await page.locator('[data-local-image] a').tap();
    const popup = await opened;
    await popup.waitForLoadState('domcontentloaded');
    expect(popup.url()).toBe(destination);
    await popup.close();
  });
});
