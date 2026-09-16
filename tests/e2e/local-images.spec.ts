import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import projects from '../../content/projects.json' with { type: 'json' };
import experiences from '../../content/experiences.json' with { type: 'json' };
import { expectJsonCopy } from './content-copy.ts';
import { loadLocalImages } from './local-images.ts';

const illustrated = readdirSync('src/assets/projects').map((file) => basename(file, extname(file)));
const employers = readdirSync('src/assets/experiences').map((file) => basename(file, extname(file)));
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
        await expect(img).toHaveCSS('filter', theme === 'light'
          ? 'grayscale(1) contrast(1.25) brightness(1.08)' : 'grayscale(1) contrast(1.15) brightness(0.82)');
        expect(await img.evaluate((element: HTMLImageElement) => element.currentSrc)).toMatch(/\/_astro\/.*\.avif$/);
      }
      if (captures.includes(project.slug)) {
        await expectJsonCopy(page);
        expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
        await page.screenshot({ path: join(output, `${project.slug}-${info.project.name}-${register}.png`), fullPage: true });
        const control = figure.locator('summary');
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
        await control.press('Enter');
        await expect(figure.locator('details')).toHaveAttribute('open', '');
        await control.press('Tab');
        await expect(img).toHaveCSS('filter', color);
        expect(await page.evaluate(() => Reflect.get(window, '__imageCLS'))).toBe(0);
      }
    }
    writeFileSync(join(output, `cls-${info.project.name}-${register}.json`), `${JSON.stringify(measured, null, 2)}\n`);

    await page.goto('/experience/');
    await loadLocalImages(page);
    for (const entry of experiences.experiences) {
      const figure = page.locator(`[data-experience="${entry.slug}"] [data-local-image]`);
      await expect(figure).toHaveCount(employers.includes(entry.slug) ? 1 : 0);
      if (employers.includes(entry.slug)) {
        expect((await figure.boundingBox())!.width).toBeLessThanOrEqual(128);
        await expect(figure.locator('img')).toHaveCSS('filter', theme === 'light'
          ? 'grayscale(1) contrast(1.25) brightness(1.08)' : 'grayscale(1) contrast(1.15) brightness(0.82)');
      }
    }
    expect(await page.evaluate(() => Reflect.get(window, '__imageCLS'))).toBe(0);
  });
}

test.describe('touch color control', () => {
  test.use({ hasTouch: true });
  test('tap persists color without a script and a second tap restores grayscale', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto('/projects/pondr/');
    const control = page.locator('[data-local-image] summary');
    const img = control.locator('img');
    await control.tap();
    await expect(img).toHaveCSS('filter', 'grayscale(0) contrast(1.25) brightness(1.08)');
    await control.tap();
    await expect(img).toHaveCSS('filter', 'grayscale(1) contrast(1.25) brightness(1.08)');
    await control.tap();
    await page.reload();
    await expect(img).toHaveCSS('filter', 'grayscale(1) contrast(1.25) brightness(1.08)');
  });
});
