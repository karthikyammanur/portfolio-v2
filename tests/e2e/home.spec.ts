import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import profile from '../../content/profile.json' with { type: 'json' };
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
    await expect(page.locator('header .wordmark')).toHaveAttribute('href', '/');
    await expect(page.locator('[data-hero-title][data-hover-aberration]')).toHaveCount(1);
    await expect(hero.locator('[data-text]')).toHaveAttribute('data-text', site.hero.join('\n'));
    const title = await hero.boundingBox();
    expect(title!.y).toBeGreaterThanOrEqual((await page.locator('header').boundingBox())!.height);
    const box = (await page.locator('.interests').boundingBox())!;
    const viewport = page.viewportSize()!;
    expect(title!.y + title!.height).toBeLessThan(box.y);
    expect(box.x).toBeGreaterThan(title!.x);
    expect(viewport.width - box.x - box.width).toBeCloseTo(title!.x, 0);
    await expect(page.locator('.interests')).toHaveText(site.hero_subline);
    for (const label of await page.locator('main .section-label').all()) {
      await expect(label).toHaveCSS('font-size', '17px');
    }
    await expect(page.locator('[data-editorial-serif]')).toHaveCount(2);
    await expect(page.locator('.interests [data-editorial-serif]')).toHaveText(site.hero_subline);
    await expect(page.locator('main section')).toHaveCount(4);
    await expect(page.locator('main h2')).toHaveText([
      site.index_labels.statement, site.index_labels.selected_work, site.home.journey_title, site.home.postcards_title,
    ]);
    await expect(page.locator('article h3')).toHaveText([...selected.slice(1), selected[0]!].map((project) => project.name));
    await expect(page.getByRole('link', { name: site.home.view_all })).toHaveAttribute('href', '/projects/');
    const feature = page.locator('.feature');
    await expect(feature).toContainText(site.home.research);
    await expect(feature.locator('p')).toHaveCount(2);
    await expect(feature.locator('strong')).toHaveText(['The problem.', 'The idea.']);
    await expect(feature.getByRole('link')).toHaveAttribute('href', '/projects/' + selected[0]!.slug);
    await expect(feature.locator('ol')).toHaveCount(0);
    const ground = await page.locator('.plate .marker').evaluate((el) => getComputedStyle(el).backgroundColor);
    await expect(page.locator('.hero')).toHaveCSS('background-color', ground);
    const pageGround = await page.locator(theme === 'light' ? '.paper .marker' : '.plate .marker')
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    await expect(page.locator('body')).toHaveCSS('background-color', pageGround);
    await expect(page.locator('.interests')).toHaveCSS('background-color', pageGround);
    await expect(page.locator('.interests p')).toHaveCSS('color',
      await page.locator('body').evaluate((el) => getComputedStyle(el).color));
    await expect(page.locator('.feature svg')).toHaveCount(0);
    for (const [index, project] of selected.slice(1).entries()) {
      const product = page.locator('.product').nth(index);
      await expect(product).toContainText(project.lead);
      await expect(product.getByRole('link')).toHaveAttribute('href', '/projects/' + project.slug);
    }
    await expect(page.locator('.journey h3')).toHaveText(profile.display_journey.map((stop) => stop.place));
    await expect(page.locator('.journey img')).toHaveCount(Object.values(site.journey_photos).filter(Boolean).length);
    for (const [index, photo] of [site.journey_photos['Denver, Colorado'], site.journey_photos.India].entries()) {
      const local = page.locator('.journey li').nth(index).locator('img');
      await expect(local).toHaveAttribute('alt', photo.alt);
      await expect(local).toHaveAttribute('src', new RegExp(photo.local));
    }
    await expect(page.locator('.strip figcaption')).toHaveText(site.postcards.map((card) => card.caption));
    const image = page.locator('.hero img');
    await expect(image).toHaveAttribute('fetchpriority', 'high');
    await expect(image).toHaveAttribute('loading', 'eager');
    const source = gallery.images.find((item) => item.public_id === site.index_plate.public_id)!;
    await expect(image).toHaveAttribute('width', String(source.width));
    await expect(image).toHaveAttribute('height', String(source.height));
    await page.evaluate(() => window.scrollTo(0, 0));
    await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    // Dimensions can arrive before async decoding finishes. Do not certify a
    // screenshot that contains only the blur background beneath the image.
    await image.evaluate((element) => (element as HTMLImageElement).decode());
    const bounds = await image.boundingBox();
    expect(bounds!.width).toBe(page.viewportSize()!.width);
    expect(bounds!.y).toBe(0);
    expect(bounds!.height).toBe(page.viewportSize()!.height);
    await expect(image).toHaveCSS('object-fit', 'cover');
    const restingFilter = await image.evaluate((el) => getComputedStyle(el).filter);
    await image.hover({ position: { x: 8, y: Math.floor(bounds!.height * 0.8) } });
    await expect(image).toHaveCSS('filter', restingFilter);
    await expect(image).toHaveCSS('transition-duration', '0s');
    await page.mouse.move(0, 0);
    await expect(image).toHaveCSS('opacity', '1');
    await expect(image).toHaveCSS('filter', 'grayscale(1) brightness(0.62) contrast(1.08)');
    await expect(page.locator('.strip')).toHaveCSS('scrollbar-width', 'none');
    expect(await page.locator('.hero').evaluate((el) =>
      getComputedStyle(el, '::before').backgroundImage)).toBe('none');
    expect(await hero.evaluate((el) => parseFloat(getComputedStyle(el).fontSize))).toBeGreaterThanOrEqual(32);
    await page.mouse.move(0, 0);
    await expect(page.locator('.sticky-intro img, .sticky-intro figcaption')).toHaveCount(0);
    for (const img of await page.locator('main img').all()) {
      await expect(img).toHaveCSS('filter', /grayscale\(1\)/);
    }
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect(await page.evaluate(() => Reflect.get(window, '__layoutShift'))).toBe(0);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    const path = join(process.cwd(), 'docs/reference/home');
    mkdirSync(path, { recursive: true });
    await page.screenshot({ path: join(path, `${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`), fullPage: true });
  });
}

test('homepage color follows the hovered image and resets on exit', async ({ page }) => {
  await page.goto('/');
  for (const selector of ['.journey', '.product', '.strip']) {
    const image = page.locator(selector + ' img').first();
    // Scroll first: page scroll drives the postcard strip sideways, so a hover
    // that scrolls on its own would aim at where the image was.
    await image.scrollIntoViewIfNeeded();
    await image.hover({ position: { x: 8, y: 8 } });
    await expect(image).toHaveCSS('filter', /grayscale\(0\)/);
    await page.mouse.move(0, 0);
    await expect(image).toHaveCSS('filter', /grayscale\(1\)/);
  }
});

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

test('page scrolling carries the postcards across and releases the section', async ({ page }) => {
  test.skip(page.viewportSize()!.width < 768, 'Phones swipe the strip natively; covered below.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const track = page.locator('.postcard-track');
  await expect(track).toHaveClass(/tracking/);
  const strip = page.locator('.strip');
  const travel = await strip.evaluate((el) => el.scrollWidth - el.clientWidth);
  // At the sticky boundary both axes are still moving.
  await track.evaluate((el) => {
    const panel = el.firstElementChild!;
    window.scrollBy(0, el.getBoundingClientRect().top - parseFloat(getComputedStyle(panel).top));
  });
  await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeGreaterThan(0);
  expect(await strip.evaluate((el) => el.scrollLeft)).toBeLessThan(travel / 10);
  await track.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeCloseTo(travel / 2, -1);
  await page.evaluate((delta) => window.scrollBy(0, delta), travel);
  await expect.poll(() => strip.evaluate((el) => el.scrollLeft)).toBeCloseTo(travel, -1);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await expect(track).not.toHaveClass(/tracking/);
  await expect(strip).toHaveCSS('scroll-snap-type', 'x mandatory');
});

test('phones swipe the postcards natively and snap each card to the left edge', async ({ page }) => {
  test.skip(page.viewportSize()!.width >= 768, 'Phone layout only.');
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const track = page.locator('.postcard-track');
  const strip = page.locator('.strip');
  await strip.scrollIntoViewIfNeeded();
  await expect(track).not.toHaveClass(/tracking/);
  await expect(strip).toHaveCSS('scroll-snap-type', 'x mandatory');
  // No empty track: the band ends where its panel ends.
  const heights = await track.evaluate((el) => [el.getBoundingClientRect().height, el.firstElementChild!.getBoundingClientRect().height]);
  expect(heights[0]).toBe(heights[1]);
  const cards = await strip.locator('figure').evaluateAll((figures) => figures.map((figure) => figure.getBoundingClientRect().width));
  expect(new Set(cards.map(Math.round)).size).toBe(1);
  await page.getByRole('button', { name: site.home.next }).click();
  await expect.poll(() => strip.evaluate((el) => {
    const second = el.querySelectorAll('figure')[1]!;
    // Cards are 85% of the strip, a fractional width: allow subpixel rounding.
    return Math.abs(second.getBoundingClientRect().left - el.getBoundingClientRect().left);
  })).toBeLessThanOrEqual(1);
});

test('postcard controls move in both directions and the strip supports the keyboard', async ({ page }) => {
  await page.goto('/');
  const strip = page.locator('.strip');
  const position = () => strip.evaluate((el) => el.scrollLeft);
  await page.getByRole('button', { name: site.home.next }).click();
  await expect.poll(position).toBeGreaterThan(0);
  await page.getByRole('button', { name: site.home.previous }).click();
  await expect.poll(position).toBe(0);
  await strip.focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(position).toBeGreaterThan(0);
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
  for (let i = 0; i < count + 6; i++) {
    await page.keyboard.press('Tab');
    const focused = page.locator(':focus');
    if (await focused.count() === 0) continue;
    const tag = await focused.evaluate((element) => element.tagName);
    if (!['A', 'INPUT', 'BUTTON', 'DIV'].includes(tag)) continue;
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
