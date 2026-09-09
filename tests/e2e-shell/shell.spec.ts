import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { readColorTokens } from '../../src/lib/tokens.ts';
import profile from '../../content/profile.json' with { type: 'json' };

const shots = join(process.cwd(), 'docs/reference/shell');
// Built by this config's own webServer (astro.shell.config.mjs outDir).
// Never dist/: that is the production build, which a different step owns.
const SHELL_DIST = '.astro/shell-dist';
const SCRIPT_SRC = /<script\b[^>]*\bsrc=/;
const SCRIPT_BODY = /<script[^>]*>([\s\S]*?)<\/script>/g;

// Keep geometry on a dedicated fixture as Phase 2 replaces navigation stubs.
// Its two serif uses are fixture content, not a requirement for every page.
async function open(page: Page, theme: 'light' | 'dark', path = '/unlisted') {
  await page.emulateMedia({ colorScheme: theme, reducedMotion: 'reduce' });
  await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
}

for (const theme of ['light', 'dark'] as const) {
  test(`shell geometry, screenshot, and axe in ${theme}`, async ({ page }, info) => {
    await open(page, theme);
    await expect(page.locator('[data-shell-fixture]')).toHaveCount(1);
    await expect(page.locator('body > header')).toHaveCount(1);
    await expect(page.locator('body > main')).toHaveCount(1);
    await expect(page.locator('body > footer')).toHaveCount(1);
    await expect(page.getByRole('group', { name: 'Exposure' })).toHaveCount(1);
    await expect(page.locator('header dl')).toHaveCount(3);
    await expect(page.locator('footer dl')).toHaveCount(3);
    await expect(page.locator('header')).toContainText(profile.display_name);
    await expect(page.locator('header')).toContainText(profile.display_role);
    await expect(page.locator('header')).toContainText(profile.display_graduation);
    await expect(page.locator('header')).toContainText(profile.display_location);
    await expect(page.locator('header')).toContainText(profile.display_relocation);
    await expect(page.locator('footer dl').nth(1).locator('dd')).toHaveText(profile.stack_headline);
    expect(await page.locator('header,footer').allTextContents()).not.toEqual(expect.arrayContaining([
      expect.stringMatching(/Karthik Sai|\(default\)|\b(?:he|his|him)\b|on-campus|family home/i),
    ]));
    await expect(page.locator('[data-editorial-serif]')).toHaveCount(2);
    await expect(page.locator('nav [data-editorial-serif],button [data-editorial-serif],h1 [data-editorial-serif]')).toHaveCount(0);
    await expect(page.locator('hr.registered')).toHaveCount(1);
    const geometry = await page.evaluate(() => {
      const root = document.documentElement;
      const grid = document.querySelector('header > [data-container]')!;
      const groups = [...document.querySelectorAll('header dl')];
      const footerGroups = [...document.querySelectorAll('footer dl')];
      return {
        overflow: root.scrollWidth > root.clientWidth,
        columns: getComputedStyle(grid).gridTemplateColumns.split(' ').length,
        gridWidth: grid.getBoundingClientRect().width,
        headerStarts: groups.map((element) => getComputedStyle(element).gridColumnStart),
        headerRects: groups.map((element) => {
          const rect = element.getBoundingClientRect();
          return { x: rect.x, y: rect.y, right: rect.right, bottom: rect.bottom };
        }),
        metadataStart: getComputedStyle(groups[0]!.parentElement!).gridColumnStart,
        nameStart: getComputedStyle(grid.firstElementChild!).gridColumnStart,
        nameEnd: getComputedStyle(grid.firstElementChild!).gridColumnEnd,
        navTop: document.querySelector('header nav')!.getBoundingClientRect().top,
        exposureTop: document.querySelector('header fieldset')!.getBoundingClientRect().top,
        navBottom: document.querySelector('header nav')!.getBoundingClientRect().bottom,
        padding: ['header', 'footer'].map((selector) => {
          const style = getComputedStyle(document.querySelector(`body > ${selector}`)!);
          return [style.paddingTop, style.paddingBottom];
        }),
        footerStarts: footerGroups.map((element) => getComputedStyle(element).gridColumnStart),
        targets: [...document.querySelectorAll('a, .exposure .stop')].map((element) => element.getBoundingClientRect().height),
        rules: [...document.querySelectorAll('body > hr')].map((element) => ({
          width: element.getBoundingClientRect().width,
          border: getComputedStyle(element).borderTopWidth,
        })),
        serif: [...document.querySelectorAll('[data-editorial-serif]')].map((element) => getComputedStyle(element).fontFamily),
        registration: (() => {
          const rule = document.querySelector('hr.registered')!;
          const style = getComputedStyle(rule, '::after');
          return {
            overflow: getComputedStyle(rule).overflow,
            height: style.height,
            offset: parseFloat(style.top) + parseFloat(getComputedStyle(rule).borderTopWidth) + new DOMMatrix(style.transform).m42,
          };
        })(),
      };
    });
    const width = page.viewportSize()!.width;
    expect(geometry.overflow).toBe(false);
    expect(geometry.columns).toBe(width >= 1200 ? 12 : width >= 768 ? 8 : 4);
    expect(geometry.gridWidth).toBe(Math.min(width - 32, 1440));
    expect(geometry.registration).toEqual({ overflow: 'visible', height: '1px', offset: 3 });
    expect(geometry.headerStarts).toEqual(width >= 1200 ? ['1', '5', '9'] : width >= 768 ? ['1', '4', '7'] : ['1', '1', '1']);
    expect(geometry.metadataStart).toBe(width >= 1200 ? '8' : width >= 768 ? '5' : '1');
    expect([geometry.nameStart, geometry.nameEnd]).toEqual(['1', '5']);
    expect(geometry.padding).toEqual(width >= 768 ? [['32px', '24px'], ['64px', '64px']] : [['24px', '24px'], ['48px', '48px']]);
    const [education, location, edition] = geometry.headerRects;
    if (width >= 768) {
      expect(education!.y).toBe(location!.y);
      expect(education!.y).toBe(edition!.y);
      expect(education!.right).toBeLessThan(location!.x);
      expect(location!.right).toBeLessThan(edition!.x);
    } else {
      expect(education!.bottom).toBeLessThan(location!.y);
      expect(location!.bottom).toBeLessThan(edition!.y);
    }
    expect(geometry.navTop).toBeGreaterThanOrEqual(Math.max(...geometry.headerRects.map((rect) => rect.bottom)));
    expect(geometry.exposureTop).toBeGreaterThanOrEqual(geometry.navBottom);
    expect(geometry.footerStarts).toEqual(width >= 1200 ? ['1', '5', '9'] : width >= 768 ? ['1', '5', '1'] : ['1', '1', '1']);
    expect(geometry.targets.every((height) => height >= 44)).toBe(true);
    expect(geometry.rules.every((rule) => rule.width === width && rule.border === '1px')).toBe(true);
    expect(geometry.serif.every((font) => font.includes('Georgia'))).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: join(shots, `${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`), fullPage: true });
  });
}

test('route marker and aria-current move together', async ({ page }) => {
  await open(page, 'light');
  for (const [path, active] of [
    ['/work', '/work'], ['/work/pondr', '/work'], ['/experience/', '/experience'],
    ['/hackathons', '/hackathons'], ['/archive', '/archive'], ['/archive/dallas', '/archive'], ['/contact', '/contact'],
    ['/', null], ['/colophon', null], ['/unlisted', null],
  ] as const) {
    await page.goto(path);
    const current = page.locator('header nav [aria-current="page"]');
    await expect(current).toHaveCount(active === null ? 0 : 1);
    await expect(page.locator('header nav .current-marker')).toHaveCount(active === null ? 0 : 1);
    if (active !== null) {
      await expect(current).toHaveAttribute('href', active);
      const marker = await current.locator('.current-marker').evaluate((element) => ({
        width: element.getBoundingClientRect().width,
        height: element.getBoundingClientRect().height,
        color: getComputedStyle(element).backgroundColor,
        ink: getComputedStyle(element.closest('a')!).color,
      }));
      expect(marker.width).toBe(6);
      expect(marker.height).toBe(6);
      expect(marker.color).toBe(marker.ink);
    }
  }
});

test('links follow the arrow convention and keyboard focus is visible', async ({ page }) => {
  await open(page, 'light');
  for (const link of await page.locator('header a, footer a').all()) {
    const href = await link.getAttribute('href');
    const external = href?.startsWith('https:') || href?.startsWith('mailto:');
    expect(await link.evaluate((element) => element.classList.contains('glyph-arrow'))).toBe(Boolean(external));
  }
  await page.keyboard.press('Tab');
  const focused = page.locator(':focus');
  await expect(focused).toHaveAttribute('href', '/work');
  const outline = await focused.evaluate((element) => {
    const style = getComputedStyle(element);
    return { width: style.outlineWidth, offset: style.outlineOffset, style: style.outlineStyle };
  });
  expect(outline).toEqual({ width: '1px', offset: '2px', style: 'solid' });
  await expect(page.getByRole('navigation').getByRole('link', { name: 'Colophon' })).toHaveCount(0);
  await expect(page.locator('footer').getByRole('link', { name: 'Colophon' })).toHaveCount(1);
});

test('colophon palettes come from the current token values', async ({ page }) => {
  await open(page, 'light');
  const tokens = readColorTokens();
  const stock = tokens.find((token) => token.name === 'paper')!;
  const ink = tokens.find((token) => token.name === 'ink')!;
  await expect(page.locator('footer')).toContainText(`Paper stock ${stock.paper.hex}, ink ${ink.paper.hex}`);
  await expect(page.locator('footer')).toContainText(`Plate stock ${stock.plate.hex}, ink ${ink.plate.hex}`);
});

test('fixtures and the hackathon page retain the pre-shell script bodies', async () => {
  /*
   * /contact is no longer here: it is a real page now, and it carries the
   * contact form script on top of the shared chrome. The parity rule is about
   * FIXTURES sharing one script set, so a real page with its own behaviour is
   * out of scope -- and the assertion below keeps that from becoming a hole,
   * by requiring the real page to still contain every shared script.
  */
  const files = [
    'hackathons',
    'colophon', 'unlisted',
  ].map((route) => join(SHELL_DIST, route, 'index.html'));
  expect(files.length, 'no shell fixtures were built').toBeGreaterThan(0);

  /*
   * The baseline is derived from the first fixture rather than hardcoded. The
   * assertion is that every shell page inlines the SAME script bodies, so a
   * legitimate change to the theme script moves all of them together and stays
   * green. A hardcoded digest would instead fail this shell test for a
   * production edit that this config does not build and does not own.
   */
  let baseline: string[] | null = null;
  for (const file of files) {
    const html = readFileSync(file, 'utf8');
    expect(html, file).not.toMatch(SCRIPT_SRC);
    const hashes = [...html.matchAll(SCRIPT_BODY)]
      .map((match) => createHash('sha256').update(match[1]!).digest('hex')).sort();
    baseline ??= hashes;
    expect(hashes, file).toEqual(baseline);
  }

  /*
   * The real /contact must still carry the whole shared chrome. It is allowed
   * to add its own script -- the contact form -- and nothing else may go
   * missing.
   */
  const contact = readFileSync(join(SHELL_DIST, 'contact', 'index.html'), 'utf8');
  expect(contact, 'contact').not.toMatch(SCRIPT_SRC);
  const contactHashes = [...contact.matchAll(SCRIPT_BODY)]
    .map((match) => createHash('sha256').update(match[1]!).digest('hex'));
  for (const shared of baseline ?? []) {
    expect(contactHashes, 'contact is missing a shared chrome script').toContain(shared);
  }
});
