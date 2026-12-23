import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { readColorTokens } from '../../src/lib/tokens.ts';
import site from '../../content/site.json' with { type: 'json' };
import profile from '../../content/profile.json' with { type: 'json' };

/*
 * The two halves of display_role, derived the same way src/lib/site.ts derives
 * them. Duplicated rather than imported: that module imports JSON without an
 * import attribute, which Astro's bundler resolves and Playwright's loader does
 * not. One split on a two-part string is cheaper than a shim.
 */
const roleParts = profile.display_role.split(',').map((part) => part.trim());
const school = roleParts.at(-1)!;
const major = roleParts.slice(0, -1).join(', ');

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
    // One masthead list, four printed lines. The three side-by-side groups were
    // replaced by a compact stack whose labels are announced but not printed.
    await expect(page.locator('header dl')).toHaveCount(1);
    await expect(page.locator('header dl dd')).toHaveCount(4);
    await expect(page.locator('footer dl')).toHaveCount(3);
    await expect(page.locator('header')).toContainText(profile.display_name);
    await expect(page.locator('header')).toContainText(profile.display_graduation);
    await expect(page.locator('header')).toContainText(profile.display_location);
    await expect(page.locator('header')).not.toContainText(profile.display_relocation);
    await expect(page.locator('header')).not.toContainText(site.edition_date);
    /*
     * Both halves of display_role are printed, on their own lines rather than as
     * the single combined string: one fact per line is what keeps the stack
     * compact, and the location line already owns the joined-values shape.
     */
    await expect(page.locator('header')).not.toContainText(profile.display_role);
    await expect(page.locator('header')).toContainText(major);
    await expect(page.locator('header')).toContainText(school);
    // The wordmark is a real link to the index, on every route including /.
    const wordmark = page.locator('header a').first();
    await expect(wordmark).toHaveAttribute('href', '/');
    await expect(wordmark).toHaveText(profile.display_name);
    await expect(page.locator('footer dl').nth(1).locator('dd')).toHaveText(profile.stack_headline);
    expect(await page.locator('header,footer').allTextContents()).not.toEqual(expect.arrayContaining([
      expect.stringMatching(/Karthik Sai|\(default\)|\b(?:he|his|him)\b|on-campus|family home/i),
    ]));
    await expect(page.locator('[data-editorial-serif]')).toHaveCount(2);
    await expect(page.locator('nav [data-editorial-serif],button [data-editorial-serif],h1 [data-editorial-serif]')).toHaveCount(0);
    await expect(page.locator('hr.registered')).toHaveCount(1);
    const geometry = await page.evaluate(() => {
      const root = document.documentElement;
      // The band's grid. SiteHeader wraps it in a display: contents element so
      // its own scoped rules have something of its own to target, so this is a
      // descendant rather than a direct child.
      const grid = document.querySelector('header [data-container]')!;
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
        navLeft: document.querySelector('header nav')!.getBoundingClientRect().left,
        navBottom: document.querySelector('header nav')!.getBoundingClientRect().bottom,
        nameTop: grid.firstElementChild!.getBoundingClientRect().top,
        nameRight: grid.firstElementChild!.getBoundingClientRect().right,
        nameBottom: grid.firstElementChild!.getBoundingClientRect().bottom,
        metadataTop: groups[0]!.getBoundingClientRect().top,
        metadataRight: groups[0]!.getBoundingClientRect().right,
        metadataBottom: groups[0]!.getBoundingClientRect().bottom,
        exposureTop: document.querySelector('header fieldset')!.getBoundingClientRect().top,
        exposureLeft: document.querySelector('header fieldset')!.getBoundingClientRect().left,
        headerBottom: document.querySelector('body > header')!.getBoundingClientRect().bottom,
        ruleTop: document.querySelector('body > header')!.nextElementSibling!.getBoundingClientRect().top,
        padding: ['header', 'footer'].map((selector) => {
          const style = getComputedStyle(document.querySelector(`body > ${selector}`)!);
          return [style.paddingTop, style.paddingBottom];
        }),
        footerStarts: footerGroups.map((element) => getComputedStyle(element).gridColumnStart),
        footerRects: footerGroups.map((element) => {
          const rect = element.getBoundingClientRect();
          return { left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom };
        }),
        colophonTextAlignment: [...footerGroups[2]!.children]
          .map((element) => getComputedStyle(element).textAlign),
        linksSpan: (() => {
          const style = getComputedStyle(document.querySelector('footer .links')!);
          return [style.gridColumnStart, style.gridColumnEnd];
        })(),
        linkRows: new Set([...document.querySelectorAll('footer .links dd')]
          .map((element) => Math.round(element.getBoundingClientRect().top))).size,
        linkCount: document.querySelectorAll('footer .links dd').length,
        targets: [...document.querySelectorAll('a, .exposure .stop')].map((element) => element.getBoundingClientRect().height),
        rules: [...document.querySelectorAll('body > hr')].map((element) => ({
          width: element.getBoundingClientRect().width,
          border: getComputedStyle(element).borderTopWidth,
          opacity: getComputedStyle(element).opacity,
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
    expect(geometry.headerStarts).toEqual(['1']);
    expect(geometry.metadataStart).toBe('1');
    expect([geometry.nameStart, geometry.nameEnd]).toEqual(width >= 1200 ? ['1', '6'] : width >= 768 ? ['1', '4'] : ['1', '5']);
    expect(geometry.padding).toEqual(width >= 768 ? [['24px', '16px'], ['48px', '48px']] : [['16px', '16px'], ['32px', '32px']]);

    /*
     * The restructured header. The nav shares the name's row at 768px and up,
     * the metadata sits under the name, and the exposure control under the nav.
     * Below 768px the four-column grid has no room for two columns, so the
     * whole band stacks and each piece simply follows the one above it.
     */
    if (width >= 768) {
      expect(geometry.navTop).toBe(geometry.nameTop);
      expect(geometry.navLeft).toBeGreaterThan(geometry.nameRight);
      expect(geometry.metadataTop).toBeGreaterThanOrEqual(geometry.nameBottom);
      expect(geometry.exposureTop).toBeGreaterThanOrEqual(geometry.navBottom);
      expect(geometry.exposureLeft).toBeGreaterThan(geometry.metadataRight);
    } else {
      expect(geometry.navTop).toBeGreaterThanOrEqual(geometry.nameBottom);
      expect(geometry.exposureTop).toBeGreaterThanOrEqual(geometry.metadataBottom);
      // Brief 9.1: the nav starts at the wordmark's left edge, not the right.
      expect(geometry.navLeft).toBe(geometry.exposureLeft);
    }
    // The rule closes the band immediately beneath it.
    expect(geometry.ruleTop - geometry.headerBottom).toBe(0);
    /*
     * Contact and links span the full width as one row; the two reference
     * groups share the row beneath it, with only the colophon right-aligned.
     *
     * The links dl is not itself a grid item -- the .links wrapper is, and
     * carries the placement -- so its own grid-column-start is auto. The two
     * reference groups are placed directly, as before.
     */
    expect(geometry.footerStarts).toEqual(width >= 1200 ? ['auto', '1', '6'] : width >= 768 ? ['auto', '1', '5'] : ['auto', '1', '1']);
    expect(geometry.footerRects[2]!.right).toBe(geometry.footerRects[0]!.right);
    expect(geometry.footerRects[2]!.right - geometry.footerRects[2]!.left).toBeGreaterThan(geometry.gridWidth * 0.45);
    expect(geometry.footerRects[1]!.left).toBe(geometry.footerRects[0]!.left);
    expect(geometry.colophonTextAlignment.length).toBeGreaterThan(0);
    // Brief 9.1: stacked on a phone, the colophon starts on the left edge.
    expect(geometry.colophonTextAlignment.every((alignment) => alignment === (width >= 768 ? 'right' : 'start'))).toBe(true);
    expect(geometry.linksSpan).toEqual(['1', '-1']);
    /*
     * Reads ACROSS, not down. Seven entries on one line at 1440; at 768 the row
     * wraps to two, which is the point of a wrapping row rather than a fixed
     * one. What must never come back is the stack -- one entry per line, seven
     * rows deep -- so the assertion is that entries share lines, not that there
     * is exactly one.
     */
    if (width >= 1200) expect(geometry.linkRows).toBe(1);
    else if (width >= 768) expect(geometry.linkRows).toBeLessThanOrEqual(2);
    // Phones: the address on its own line, then the short links three to a row.
    else expect(geometry.linkRows).toBe(1 + Math.ceil((geometry.linkCount - 1) / 3));
    expect(geometry.linkRows).toBeLessThan(geometry.linkCount);
    expect(geometry.targets.every((height) => height >= 44)).toBe(true);
    expect(geometry.rules.every((rule) => rule.width === width && rule.border === '1px')).toBe(true);
    expect(geometry.rules.every((rule) => rule.opacity === '0')).toBe(true);
    expect(geometry.serif.every((font) => font.includes('Georgia'))).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    mkdirSync(shots, { recursive: true });
    await page.screenshot({ path: join(shots, `${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`), fullPage: true });
  });
}

test('route marker and aria-current move together', async ({ page }) => {
  await open(page, 'light');
  for (const [path, active] of [
    ['/projects', '/projects'], ['/projects/pondr', '/projects'], ['/experience/', '/experience'],
    ['/hackathons', '/hackathons'], ['/beyond', '/beyond'], ['/archive', '/beyond'], ['/archive/dallas', '/beyond'], ['/contact', '/contact'],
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

test('links carry no arrow glyph, external links open a new tab, and keyboard focus is visible', async ({ page }) => {
  await open(page, 'light');
  for (const link of await page.locator('header a, footer a').all()) {
    const href = await link.getAttribute('href');
    expect(await link.evaluate((element) => getComputedStyle(element.querySelector('.label') ?? element, '::after').content)).not.toContain('\u2192');
    if (href?.startsWith('https:')) await expect(link).toHaveAttribute('target', '_blank');
  }
  // The wordmark is the first focusable thing on every page: it is a real link
  // to the index and it precedes the navigation in the document.
  await page.keyboard.press('Tab');
  const wordmark = page.locator(':focus');
  await expect(wordmark).toHaveAttribute('href', '/');
  // Polled for the same reason as the second link below: a single read can
  // land a frame early and see the user-agent ring (3px, offset 0), which
  // failed a CI run with the focus style in fact correct.
  await expect.poll(() => wordmark.evaluate((element) => {
    const style = getComputedStyle(element);
    return { width: style.outlineWidth, offset: style.outlineOffset, style: style.outlineStyle };
  })).toEqual({ width: '1px', offset: '2px', style: 'solid' });
  await page.keyboard.press('Tab');
  const focused = page.locator(':focus');
  await expect(focused).toHaveAttribute('href', '/projects');
  /*
   * Poll rather than read once. The ring is painted a frame after the element
   * takes focus, so a single read taken immediately after the second Tab can
   * still see the user-agent default (3px, offset 0) on a control whose focus
   * state is in fact correct -- which is what it reported here.
   */
  await expect.poll(() => focused.evaluate((element) => {
    const style = getComputedStyle(element);
    return `${style.outlineWidth} ${style.outlineOffset} ${style.outlineStyle}`;
  })).toBe('1px 2px solid');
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

test('fixtures and production pages retain the shared shell script bodies', async () => {
  /*
   * /contact is no longer here: it is a real page now, and it carries the
   * contact form script on top of the shared chrome. The parity rule is about
   * FIXTURES sharing one script set, so a real page with its own behaviour is
   * out of scope -- and the assertion below keeps that from becoming a hole,
   * by requiring the real page to still contain every shared script.
  */
  const files = [
    'hackathons', 'colophon', 'unlisted',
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
