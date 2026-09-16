import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import site from '../../content/site.json' with { type: 'json' };
import projects from '../../content/projects.json' with { type: 'json' };
import gallery from '../../content/gallery.json' with { type: 'json' };
import { expectJsonCopy } from './content-copy.ts';

const selected = projects.projects.filter((project) => project.index_order !== null).sort((a, b) => a.index_order! - b.index_order!);
const sentence = site.hero.join(' ');

for (const theme of ['light', 'dark'] as const) {
  test(`homepage ${theme}: composition, accessible name, image, CLS, axe, screenshot`, async ({ page }, info) => {
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'no-preference' });
    await page.addInitScript((value) => {
      localStorage.setItem('theme', value);
      Reflect.set(window, '__layoutShift', 0);
      new PerformanceObserver((list) => {
        for (const entry of list.getEntries()) {
          const shift = entry as PerformanceEntry & { hadRecentInput: boolean; value: number };
          if (!shift.hadRecentInput) Reflect.set(window, '__layoutShift', Reflect.get(window, '__layoutShift') + shift.value);
        }
      }).observe({ type: 'layout-shift', buffered: true });
    }, theme);
    await page.goto('/');
    await page.evaluate(() => document.fonts.ready);
    await expectJsonCopy(page);
    const hero = page.locator('h1');
    await expect(hero).toHaveCount(1);
    await expect(hero).toHaveAccessibleName(sentence);
    expect(await hero.ariaSnapshot()).toBe(`- heading "${sentence}" [level=1]`);
    await expect(hero.locator('[data-text]')).toHaveAttribute('data-text', site.hero.join('\n'));
    const heroGeometry = await hero.evaluate((element) => {
      const css = getComputedStyle(element);
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('2d')!;
      context.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
      context.letterSpacing = css.letterSpacing;
      return { lines: Math.round(element.getBoundingClientRect().height / parseFloat(css.lineHeight)),
        width: element.getBoundingClientRect().width, firstLineWidth: context.measureText(element.querySelector('[data-text]')!.getAttribute('data-text')!.split('\n')[0]!).width,
        fontSize: css.fontSize };
    });
    // One rendered line per authored line: the hero must never wrap into an
    // extra one, which is how a too-long line fails at poster scale.
    expect(heroGeometry.lines, JSON.stringify(heroGeometry)).toBe(site.hero.length);
    await expect(page.locator('[data-hero-title]')).toHaveCount(1);
    await expect(page.locator('[data-hover-aberration]')).toHaveCount(1);
    await expect(page.locator('[data-editorial-serif]')).toHaveCount(2);
    await expect(page.locator('main > section')).toHaveCount(3);
    const rows = page.locator('main .row');
    await expect(rows).toHaveCount(5);
    await expect(page.locator('main .row .details .accent')).toHaveText(
      selected.filter((project) => project.award).map((project) => project.award!),
    );
    for (const [i, project] of selected.entries()) {
      await expect(rows.nth(i).getByRole('link')).toHaveAttribute('href', `/projects/${project.slug}`);
      await expect(rows.nth(i).locator('.details > span').last())
        .toHaveClass(new RegExp(project.award ? '\\baccent\\b' : '\\bdefault\\b'));
      await expect(rows.nth(i).locator('.details > span').first()).toHaveText(project.stack_primary.join(' · '));
      if (page.viewportSize()!.width >= 1200) {
        expect(await rows.nth(i).locator('[data-container] > *').evaluateAll((elements) => elements.map((element) => getComputedStyle(element).gridRowStart))).toEqual(['1', '1', '1', '1', '1']);
      }
    }
    await expect(page.locator('main ol').last()).toHaveAttribute('start', '4');
    const image = page.locator('main figure img');
    const source = gallery.images.find((item) => item.public_id === site.index_plate.public_id)!;
    await expect(image).toHaveAttribute('width', String(source.width));
    await expect(image).toHaveAttribute('height', String(source.height));
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    // Dimensions can arrive before async decoding finishes. Do not certify a
    // screenshot that contains only the blur background beneath the image.
    await image.evaluate((element) => (element as HTMLImageElement).decode());
    const positions = await page.evaluate(() => {
      const rowElements = [...document.querySelectorAll('main .row')];
      const plate = document.querySelector('main figure')!;
      const picture = document.querySelector('main figure img')!;
      return { before: rowElements[2]!.getBoundingClientRect().bottom <= plate.getBoundingClientRect().top,
        after: plate.getBoundingClientRect().bottom <= rowElements[3]!.getBoundingClientRect().top,
        width: plate.getBoundingClientRect().width,
        pictureLeft: Math.round(picture.getBoundingClientRect().left),
        pictureRight: Math.round(picture.getBoundingClientRect().right),
        plateLeft: Math.round(plate.getBoundingClientRect().left) };
    });
    /*
     * The plate sits inside the page measure now rather than bleeding edge to
     * edge: at 4:3 a full-bleed plate was 1080px tall on a 1440px viewport.
     * It still spans the grid, so it matches the Container measure exactly.
     */
    const measure = Math.min(page.viewportSize()!.width - 32, 1440);
    expect(positions.before, 'plate breaks the index after row three').toBe(true);
    expect(positions.after, 'plate breaks the index before row four').toBe(true);
    expect(positions.width, 'figure spans the page measure').toBe(measure);

    /*
     * THE PICTURE SITS ON COLUMN LINES, AND IT IS CENTRED.
     *
     * This assertion was missing while the plate went through three wrong
     * shapes. Capping the height made the picture end wherever its own 4:3
     * ratio put it -- 715px at 1440, on no column line -- which read as
     * misaligned against the index rows even though every left edge matched.
     *
     * The plate spans six columns from 768px up, centred, and the full four
     * below, where a phone has nothing to give away. Both edges are computed
     * from the same grid arithmetic the Container uses rather than hardcoded
     * per width, and the two margins are compared so a drift to one side fails.
     */
    const width = page.viewportSize()!.width;
    const columns = width >= 1200 ? 12 : width >= 768 ? 8 : 4;
    const spanned = width >= 768 ? 6 : 4;
    const gap = 12;
    const columnWidth = (measure - gap * (columns - 1)) / columns;
    const offset = (columns - spanned) / 2;
    const expectedLeft = Math.round(positions.plateLeft + (columnWidth + gap) * offset);
    const expectedRight = Math.round(
      expectedLeft + columnWidth * spanned + gap * (spanned - 1),
    );
    expect(positions.pictureLeft, JSON.stringify(positions)).toBe(expectedLeft);
    expect(positions.pictureRight, JSON.stringify(positions)).toBe(expectedRight);
    // Centred: the gap either side of the picture matches within a pixel.
    const plateRight = positions.plateLeft + measure;
    const leftMargin = positions.pictureLeft - positions.plateLeft;
    const rightMargin = plateRight - positions.pictureRight;
    expect(Math.abs(leftMargin - rightMargin), JSON.stringify({ leftMargin, rightMargin }))
      .toBeLessThanOrEqual(1);
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.mouse.move(0, 0);
    await expect.poll(() => page.evaluate(() => getComputedStyle(document.querySelector('[data-text]')!, '::before').opacity)).toBe('0');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.evaluate(() => Reflect.get(window, '__layoutShift'))).toBe(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    const path = join(process.cwd(), 'docs/reference/index');
    mkdirSync(path, { recursive: true });
    await page.screenshot({ path: join(path, `${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`), fullPage: true });
  });
}

test('hero hover is decorative, bounded, and absent under reduced motion', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const hero = page.locator('h1');
  await hero.hover();
  await expect.poll(() => hero.locator('[data-text]').evaluate((element) => getComputedStyle(element, '::before').opacity)).toBe('1');
  const offsets = await hero.locator('[data-text]').evaluate((element) => ['::before', '::after'].map((pseudo) => new DOMMatrix(getComputedStyle(element, pseudo).transform).m41));
  expect(offsets).toEqual([-1, 1]);
  await expect(hero).toHaveAccessibleName(sentence);
  expect(await hero.ariaSnapshot()).toBe(`- heading "${sentence}" [level=1]`);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect.poll(() => hero.locator('[data-text]').evaluate((element) => getComputedStyle(element, '::before').opacity)).toBe('0');
});

test('touch has no hover aberration', async ({ browser, baseURL }) => {
  const context = await browser.newContext({ baseURL, hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });
  try {
    const page = await context.newPage();
    await page.goto('/');
    await page.locator('h1').tap();
    expect(await page.locator('[data-text]').evaluate((element) => getComputedStyle(element, '::before').opacity)).toBe('0');
  } finally { await context.close(); }
});

test('keyboard traversal reaches every link and both exposure choices with visible focus', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.addInitScript(() => localStorage.setItem('theme', 'light'));
  await page.goto('/');
  const count = await page.locator('a').count();
  /*
   * Distinct ELEMENTS, not distinct hrefs. The header wordmark and the footer's
   * "Personal site" entry are two separate links that both point at /, so a set
   * of hrefs silently reports one fewer than the page contains -- which is the
   * opposite of what this test is for. Each anchor is tagged on arrival and the
   * tags are counted.
   */
  const reached = new Set<string>();
  let radioReached = false;
  for (let i = 0; i < count + 3; i++) {
    await page.keyboard.press('Tab');
    const focused = page.locator(':focus');
    if (await focused.count() === 0) continue;
    const tag = await focused.evaluate((element) => element.tagName);
    if (tag !== 'A' && tag !== 'INPUT') continue;
    const style = await focused.evaluate((element) => {
      const target = element.tagName === 'INPUT' ? element.closest('label')! : element;
      const css = getComputedStyle(target);
      return { width: css.outlineWidth, offset: css.outlineOffset, style: css.outlineStyle };
    });
    expect(style).toEqual({ width: '1px', offset: '2px', style: 'solid' });
    if (tag === 'A') {
      reached.add(await focused.evaluate((element) => {
        const seen = element.getAttribute('data-reached') ??
          String(document.querySelectorAll('[data-reached]').length);
        element.setAttribute('data-reached', seen);
        return seen;
      }));
    }
    if (tag === 'INPUT') {
      radioReached = true;
      await page.keyboard.press('ArrowRight');
      await expect(page.getByLabel('Plate', { exact: true })).toBeChecked();
      // Native checked state updates before the asynchronous View Transition
      // commits. Wait for the real document state before reversing direction.
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
      await page.keyboard.press('ArrowLeft');
      await expect(page.getByLabel('Paper', { exact: true })).toBeChecked();
      await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
    }
  }
  expect(reached.size).toBe(count);
  expect(radioReached).toBe(true);
});
