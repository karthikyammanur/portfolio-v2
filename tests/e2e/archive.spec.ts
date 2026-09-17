import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import gallery from '../../content/gallery.json' with { type: 'json' };
import site from '../../content/site.json' with { type: 'json' };
import { groupGallery, imageCaption } from '../../src/lib/gallery.ts';
import { expectJsonCopy } from './content-copy.ts';

const locations = groupGallery(gallery.images);
const dallas = locations.find(({ slug }) => slug === 'dallas')!;
const shots = join(process.cwd(), 'docs/reference/archive');

async function setRegister(page: Page, theme: 'light' | 'dark') {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'no-preference' });
  await page.addInitScript((value) => {
    localStorage.setItem('theme', value);
    Reflect.set(window, '__layoutShift', 0);
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
        if (!shift.hadRecentInput) {
          Reflect.set(window, '__layoutShift', Reflect.get(window, '__layoutShift') + shift.value);
        }
      }
    }).observe({ type: 'layout-shift', buffered: true });
  }, theme);
}

async function expectIntrinsicImages(page: Page, count: number) {
  const images = page.locator('[data-archive-grid] img');
  await expect(images).toHaveCount(count);
  for (let index = 0; index < count; index += 1) {
    const image = images.nth(index);
    expect(Number(await image.getAttribute('width'))).toBeGreaterThan(0);
    expect(Number(await image.getAttribute('height'))).toBeGreaterThan(0);
  }
}

async function traverseAndDecode(page: Page, expected: number) {
  let height = await page.evaluate(() => document.documentElement.scrollHeight);
  const step = Math.max(1, Math.floor(page.viewportSize()!.height * 0.75));
  for (let y = 0; y < height; y += step) {
    await page.evaluate((top) => window.scrollTo(0, top), y);
    await page.waitForTimeout(20);
    height = Math.max(height, await page.evaluate(() => document.documentElement.scrollHeight));
  }
  await expect.poll(() => page.locator('[data-archive-grid] img').evaluateAll((images) =>
    images.filter((image) => (image as HTMLImageElement).naturalWidth > 0).length), { timeout: 120_000 })
    .toBe(expected);
  await page.locator('[data-archive-grid] img').evaluateAll(async (images) => {
    await Promise.all(images.map(async (image) => {
      try { await (image as HTMLImageElement).decode(); } catch { /* naturalWidth is asserted above */ }
    }));
  });
}

for (const theme of ['light', 'dark'] as const) {
  test(`Cozumel Cruise ${theme}: archive link, photos, axe and CLS`, async ({ page }, info) => {
    test.setTimeout(180_000);
    const cozumel = locations.find(({ slug }) => slug === 'cozumel-cruise');
    expect(cozumel?.count).toBe(17);
    await setRegister(page, theme);
    await page.goto('/archive');
    await page.locator('[data-archive-grid] a[href="/archive/cozumel-cruise"]').click();
    await expect(page).toHaveURL(/\/archive\/cozumel-cruise\/?$/);
    await expect(page.getByRole('heading', { level: 1, name: 'Cozumel Cruise' })).toBeVisible();
    await expectIntrinsicImages(page, cozumel!.count);
    await traverseAndDecode(page, cozumel!.count);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.evaluate(() => Reflect.get(window, '__layoutShift'))).toBe(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.mouse.move(0, 0);
    mkdirSync(shots, { recursive: true });
    await page.locator('main').screenshot({
      path: join(shots, `cozumel-cruise-${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`),
    });
  });

  test(`archive ${theme}: index and Dallas composition, colour states, axe, screenshot`, async ({ page }, info) => {
    await setRegister(page, theme);
    await page.goto('/archive');
    await page.evaluate(() => document.fonts.ready);
    await expectJsonCopy(page);
    await expect(page.getByRole('heading', { level: 1, name: site.shell.navigation.archive })).toHaveCount(1);
    await expectIntrinsicImages(page, locations.length);
    await expect(page.locator('[data-archive-grid] a')).toHaveCount(locations.length);
    expect(await page.locator('[data-archive-grid]').evaluate((grid) =>
      getComputedStyle(grid).gridTemplateColumns.split(' ').length))
      .toBe(info.project.name === 'desktop' ? 12 : info.project.name === 'tablet' ? 8 : 4);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.locator('[data-archive-grid] img').evaluateAll((images) =>
      images.every((image) => getComputedStyle(image).filter.includes('grayscale(1)')))).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    await traverseAndDecode(page, locations.length);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.mouse.move(0, 0);
    mkdirSync(shots, { recursive: true });
    await page.locator('main').screenshot({
      path: join(shots, `${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`),
    });

    await page.goto('/archive/dallas');
    await page.evaluate(() => document.fonts.ready);
    await expectJsonCopy(page);
    await expect(page.getByRole('heading', { level: 1, name: dallas.label })).toHaveCount(1);
    await expectIntrinsicImages(page, dallas.images.length);
    await expect(page.getByRole('navigation', { name: site.archive.location_navigation })
      .getByRole('link', { name: dallas.label })).toHaveAttribute('aria-current', 'page');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);

    const first = page.locator('[data-archive-tile]').first();
    const neighbor = page.locator('[data-archive-tile]').nth(1);
    const trigger = first.getByRole('button');
    const before = await first.evaluate((tile) => {
      const trigger = tile.querySelector('button')!;
      const image = tile.querySelector('img')!;
      const box = tile.getBoundingClientRect();
      const control = getComputedStyle(trigger);
      return {
        x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height,
        transform: control.transform, shadow: control.boxShadow,
        borderWidth: control.borderWidth, borderStyle: control.borderStyle,
        filter: getComputedStyle(image).filter,
      };
    });
    expect(before.filter).toContain('grayscale(1)');
    await trigger.hover();
    await expect.poll(() => first.locator('img').evaluate((image) => getComputedStyle(image).filter))
      .toContain('grayscale(0)');
    expect(await neighbor.locator('img').evaluate((image) => getComputedStyle(image).filter))
      .toContain('grayscale(1)');
    const hovered = await first.evaluate((tile) => {
      const trigger = tile.querySelector('button')!;
      const box = tile.getBoundingClientRect();
      const control = getComputedStyle(trigger);
      return { x: box.x + scrollX, y: box.y + scrollY, width: box.width, height: box.height,
        transform: control.transform, shadow: control.boxShadow,
        borderWidth: control.borderWidth, borderStyle: control.borderStyle };
    });
    expect(hovered).toEqual({
      x: before.x,
      y: before.y,
      width: before.width,
      height: before.height,
      transform: before.transform,
      shadow: before.shadow,
      borderWidth: before.borderWidth,
      borderStyle: before.borderStyle,
    });
    await page.mouse.move(0, 0);
    await page.locator('.archive-location-nav a').last().focus();
    await page.keyboard.press('Tab');
    await expect(trigger).toBeFocused();
    await expect.poll(() => first.locator('img').evaluate((image) => getComputedStyle(image).filter))
      .toContain('grayscale(0)');
    expect(await trigger.evaluate((control) => getComputedStyle(control).outlineStyle)).toBe('solid');
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  });
}

for (const theme of ['light', 'dark'] as const) {
test(`Dallas lightbox ${theme} is native, circular, keyboard-operable, and restores focus`, async ({ page }, info) => {
  await setRegister(page, theme);
  await page.goto('/archive/dallas');
  const triggers = page.locator('[data-archive-tile] button');
  const first = triggers.first();
  const firstCaption = imageCaption(site.archive.image_caption, dallas.images[0]!, site.archive.date_unknown);
  const lastCaption = imageCaption(site.archive.image_caption, dallas.images.at(-1)!, site.archive.date_unknown);
  await first.click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('img')).toHaveAttribute('alt', firstCaption);
  expect(await dialog.locator('img').evaluate((image) => getComputedStyle(image).filter)).toBe('none');

  await page.keyboard.press('ArrowLeft');
  await expect(dialog.locator('img')).toHaveAttribute('alt', lastCaption);
  await page.keyboard.press('ArrowRight');
  await expect(dialog.locator('img')).toHaveAttribute('alt', firstCaption);
  await dialog.getByRole('button', { name: site.archive.next }).click();
  await expect(dialog.locator('img')).toHaveAttribute('alt',
    imageCaption(site.archive.image_caption, dallas.images[1]!, site.archive.date_unknown));
  await expect(dialog.locator('.archive-lightbox-caption')).toHaveClass(/meta/);
  const imageBox = await dialog.locator('img').boundingBox();
  const captionBox = await dialog.locator('.archive-lightbox-caption').boundingBox();
  expect(Math.abs(imageBox!.x - captionBox!.x)).toBeLessThan(1);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  await dialog.locator('img').evaluate((image) => (image as HTMLImageElement).decode());
  await page.mouse.move(0, 0);
  await dialog.screenshot({ path: join(shots, `lightbox-${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`) });

  expect(await dialog.evaluate((element) => element.matches(':modal'))).toBe(true);
  const tabStops: string[] = [];
  for (let index = 0; index < 3; index += 1) {
    await page.keyboard.press('Tab');
    tabStops.push(await page.evaluate(() => {
      const active = document.activeElement;
      if (active?.closest('dialog')) return 'dialog';
      return active?.tagName ?? 'none';
    }));
  }
  expect(tabStops.every((stop) => stop === 'dialog' || stop === 'BODY'), tabStops.join(', ')).toBe(true);
  expect(tabStops).not.toContain('A');
  await page.keyboard.press('Escape');
  await expect(page.locator('dialog')).not.toHaveAttribute('open', '');
  await expect(first).toBeFocused();
});
}

test('lightbox retains image width and caption alignment when an image cannot load', async ({ page }) => {
  // Exercise the unavailable-image state separately; the normal lightbox tests
  // above still require every selected image to download and decode.
  await page.route('https://res.cloudinary.com/**', (route) => route.abort());
  await page.goto('/archive/dallas');
  await page.locator('[data-archive-tile] button').first().click();
  const dialog = page.locator('dialog[open]');
  await expect(dialog).toBeVisible();
  const image = await dialog.locator('img').boundingBox();
  const caption = await dialog.locator('.archive-lightbox-caption').boundingBox();
  expect(image!.width).toBeGreaterThan(0);
  expect(Math.abs(image!.x - caption!.x)).toBeLessThan(1);
});

test('production archive index and Dallas remain CLS 0.000 after every lazy image decodes', async ({ page }, info) => {
  test.skip(info.project.name !== 'mobile', 'The mobile documents have the longest, most shift-sensitive grids.');
  test.setTimeout(180_000);
  await setRegister(page, 'light');
  await page.goto('/archive');
  await traverseAndDecode(page, locations.length);
  const archiveShift = await page.evaluate(() => Reflect.get(window, '__layoutShift'));
  await page.goto('/archive/dallas');
  await traverseAndDecode(page, dallas.images.length);
  const dallasShift = await page.evaluate(() => Reflect.get(window, '__layoutShift'));
  expect({ archive: archiveShift, dallas: dallasShift }).toEqual({ archive: 0, dallas: 0 });
  await info.attach('production-cls.json', {
    body: JSON.stringify({ archive: { images: locations.length, cls: archiveShift }, dallas: { images: dallas.images.length, cls: dallasShift } }),
    contentType: 'application/json',
  });
});
