import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import beyond from '../../content/beyond.json' with { type: 'json' };
import site from '../../content/site.json' with { type: 'json' };
import { expectJsonCopy } from './content-copy.ts';
import gallery from '../../content/gallery.json' with { type: 'json' };
import { slugify } from '../../scripts/schema.ts';
import { groupGallery } from '../../src/lib/gallery.ts';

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
    await expect(albums).toHaveCount(beyond.music.albums.length);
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
      expect(Math.max(...candidates)).toBeLessThanOrEqual(index === 0 ? 944 : 192);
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
      // Number one is the picture; the rest are thumbnails beside it.
      if (index > 0) expect(dimensions.width).toBe(page.viewportSize()!.width >= 768 ? 96 : 64);
      else expect(dimensions.width).toBeGreaterThan(200);
    }

    // Counts and place links come from the gallery, never from copy.
    const places = groupGallery(gallery.images);
    const photos = page.locator('section[aria-labelledby="photos"]');
    await expect(photos.locator('.beyond-numeral')).toHaveText([String(gallery.images.length), String(places.length)]);
    await expect(photos.locator('.places li a')).toHaveText(places.map(({ label, count }) => `${label} ${count}`));
    expect(await photos.locator('.places li a').evaluateAll((links) => links.map((link) => link.getAttribute('href'))))
      .toEqual(places.map(({ slug }) => `/archive/${slug}`));
    const tiles = photos.locator('figure img');
    await expect(tiles).toHaveCount(site.beyond.photos.mosaic.length);
    for (const tile of await tiles.all()) {
      await tile.scrollIntoViewIfNeeded();
      await tile.evaluate((image: HTMLImageElement) => image.decode());
      await expect(tile).toHaveAttribute('loading', 'lazy');
      await expect(tile).toHaveCSS('filter', /^grayscale\(1\)/);
    }

    // One numeral style for all five ranks.
    expect(new Set(await page.locator('main ol .rank').evaluateAll((ranks) => ranks.map((rank) => {
      const { fontSize, color } = getComputedStyle(rank);
      return `${fontSize} ${color}`;
    }))).size).toBe(1);

    // Upright spines from 768px; on a phone, a flat stack with every book in view.
    const shelf = page.locator('section[aria-labelledby="reading"] ul');
    await expect(shelf.locator('li')).toHaveCount(beyond.reading.books.length);
    const upright = page.viewportSize()!.width >= 768;
    const right = page.viewportSize()!.width - 16;
    const books = await shelf.locator('li').evaluateAll((items) => items.map((item) => {
      const { left, right, top, width, height } = item.getBoundingClientRect();
      return { left, right, top, width, height, mode: getComputedStyle(item).writingMode };
    }));
    for (const [index, book] of books.entries()) {
      expect(book.mode).toBe(upright ? 'vertical-rl' : 'horizontal-tb');
      expect(book.height > book.width).toBe(upright);
      expect(book.left).toBeGreaterThanOrEqual(16);
      expect(book.right).toBeLessThanOrEqual(right);
      if (!upright && index > 0) expect(book.top).toBeGreaterThan(books[index - 1]!.top);
    }
    // A long title must not run into the byline or off its spine.
    expect(await shelf.locator('li').evaluateAll((spines) =>
      spines.filter((spine) =>
        spine.scrollHeight > spine.clientHeight || spine.scrollWidth > spine.clientWidth).map((spine) => spine.textContent))).toEqual([]);
    await page.evaluate(() => scrollTo(0, 0));
    await expect(page.locator('h1')).toHaveText(site.beyond.title);
    await expect(page.locator('header [aria-current="page"]')).toHaveAttribute('href', '/beyond');
    await expect(page.locator('header')).toContainText(site.shell.navigation.beyond);
    await expect(page.locator('main ol')).toHaveCount(1);
    await expect(page.locator('main ol .row-title')).toHaveText(beyond.music.albums.map((album) => album.title));
    await expect(page.locator('main ol .rank')).toHaveText(['01', '02', '03', '04', '05']);
    await expect(page.locator('main ol .meta')).toHaveText(['all-time favorite']);
    await expect(page.locator('body')).not.toContainText(/pineapple|kiwi|leaner|gym|food|TRON|225/i);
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
    const archive = page.getByRole('link', { name: site.beyond.photos.archive });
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

test('/beyond: a late web font does not move the opening', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\.woff2/, async (route) => { await held; await route.continue(); });
  await page.goto('/beyond', { waitUntil: 'domcontentloaded' });
  const geometry = () => page.evaluate(() => ['h1', '.beyond-intro'].map((selector) => {
    const { top, height } = document.querySelector(selector)!.getBoundingClientRect();
    return { top: Math.round(top), height: Math.round(height) };
  }));
  const loaded = () => page.evaluate(() => [...document.fonts].some((face) => face.family === 'Archivo' && face.status === 'loaded'));
  await expect(page.locator('.beyond-intro')).toBeVisible();
  const before = await geometry();
  expect(await loaded()).toBe(false);
  release();
  await expect.poll(loaded).toBe(true);
  await page.evaluate(() => document.fonts.ready);
  expect(await geometry()).toEqual(before);
});
