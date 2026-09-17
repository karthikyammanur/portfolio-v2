import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import projectData from '../../content/projects.json' with { type: 'json' };

/**
 * The styleguide harness: six captures, an axe pass, and the interaction states
 * that a static page cannot show.
 *
 * WHY THE STATES ARE ASSERTED HERE RATHER THAN DRAWN ON THE PAGE. Hover and
 * active cannot be forced in static HTML. The tempting fix -- a .force-hover
 * class on the styleguide that restates Control's own CSS -- produces a page
 * that can drift from the component and then confidently document a state the
 * component no longer has. So the page documents the contract in words, and
 * this file drives the real elements and reads the computed values back. A
 * verified state beats a picture of one.
 *
 * Runs against `pnpm dev`, not `pnpm preview`: the route exists only in dev by
 * design. See playwright.styleguide.config.ts.
 */

type Register = 'light' | 'dark';

/** Paper and Plate are the design's names for the two registers. */
const REGISTER_LABEL: Record<Register, string> = { light: 'paper', dark: 'plate' };

const SHOTS = join(process.cwd(), 'docs', 'reference', 'styleguide');

/**
 * Load /styleguide already painted in the requested register.
 *
 * The theme is written to localStorage BEFORE navigation, so the blocking
 * bootstrap in Base.astro reads it on the first paint. Setting it afterwards
 * would capture a page that already painted the other register and then
 * flipped, which is exactly the flash the bootstrap exists to prevent.
 *
 * reducedMotion kills the 120ms transitions and the rule signature, which makes
 * the captures deterministic and guarantees no chromatic artifact is in frame.
 * design-system.md section 17: cyan or red in a screenshot with nothing hovered
 * is a bug, so the captures must not be able to produce one by accident.
 */
async function openStyleguide(page: Page, register: Register): Promise<void> {
  await page.emulateMedia({ colorScheme: register, reducedMotion: 'reduce' });
  await page.addInitScript((theme: Register) => {
    localStorage.setItem('theme', theme);
  }, register);

  await page.goto('/styleguide');
  await expect(page.locator('html')).toHaveAttribute('data-theme', register);

  // Archivo is font-display: swap and metric-matched to Arial. Without this the
  // capture can land on the fallback face -- and because the fallback is metric
  // matched, the result looks subtly wrong rather than obviously wrong.
  await page.evaluate(async () => {
    await document.fonts.ready;
  });
}

test.describe('captures', () => {
  for (const register of ['light', 'dark'] as const) {
    test(`renders the ${REGISTER_LABEL[register]} register`, async ({ page }, testInfo) => {
      mkdirSync(SHOTS, { recursive: true });
      await openStyleguide(page, register);

      /*
       * Scroll the whole page before capturing. The image plates are
       * loading="lazy" and sit near the bottom, so a fullPage screenshot taken
       * without scrolling records their blur placeholders -- a grey gradient
       * where a photograph should be. fullPage stitches the page without
       * triggering the lazy loads on its own.
       */
      await page.evaluate(async () => {
        const step = window.innerHeight;
        for (let y = 0; y < document.body.scrollHeight; y += step) {
          window.scrollTo(0, y);
          await new Promise((resolve) => requestAnimationFrame(resolve));
        }
        window.scrollTo(0, 0);
      });
      await page.waitForLoadState('networkidle');
      await page.waitForFunction(
        () => [...document.querySelectorAll('.plate img')].every((img) =>
          (img as HTMLImageElement).complete && (img as HTMLImageElement).naturalWidth > 0),
        undefined,
        { timeout: 30_000 },
      );
      await page.locator('.plate img').evaluateAll((images) => Promise.all(images.map((image) =>
        (image as HTMLImageElement).decode())));

      await page.screenshot({
        path: join(SHOTS, `${testInfo.project.name}-${REGISTER_LABEL[register]}.png`),
        fullPage: true,
      });
    });
  }
});

test.describe('accessibility', () => {
  for (const register of ['light', 'dark'] as const) {
    test(`has no axe violations in the ${REGISTER_LABEL[register]} register`, async ({ page }) => {
      await openStyleguide(page, register);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze();

      /*
       * EVERY violation, with no exceptions and no filtering.
       *
       * There is deliberately no allowance for the metadata contrast that used
       * to fail here. --gray-500 was darkened to pass AA instead, because the
       * colophon publishes this site's real Lighthouse accessibility score and
       * a suppressed rule would make that number a lie. If a contrast
       * violation ever appears again, the token changes -- not this file.
       *
       * The message reports the rule and the offending selector rather than a
       * count: an axe failure reading "expected 3 to be 0" costs a debugging
       * session that this costs nothing.
       */
      const summary = results.violations.map(
        (violation) =>
          `${violation.id} (${violation.impact ?? 'unknown'}): ${violation.help}\n` +
          violation.nodes.map((node) => `      ${node.target.join(' ')}`).join('\n'),
      );

      expect(summary, summary.join('\n\n')).toEqual([]);
    });
  }
});

test.describe('interaction states the page cannot draw', () => {
  test('takes the accent on hover', async ({ page }) => {
    await openStyleguide(page, 'light');

    /*
     * Resolve the token through the browser into whatever form getComputedStyle
     * reports, rather than writing that form out here. This file is scanned by
     * tests/no-color-literals.test.ts like any other, and a literal would fail
     * it for exactly the right reason -- the accent differs between registers,
     * so a hard-coded value would also be wrong in one of them.
     */
    const accentComputed = await page.evaluate(() => {
      const value = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim();
      const probe = document.createElement('span');
      probe.style.color = value;
      document.body.append(probe);
      const resolved = getComputedStyle(probe).color;
      probe.remove();
      return resolved;
    });
    expect(accentComputed).not.toBe('');

    const control = page.getByRole('link', { name: 'Read the colophon' }).first();

    const atRest = await control.evaluate((el) => getComputedStyle(el).color);
    expect(atRest).not.toBe(accentComputed);

    await control.hover();
    await expect
      .poll(async () => control.evaluate((el) => getComputedStyle(el).color))
      .toBe(accentComputed);
  });

  test('shows the accent focus ring on keyboard focus', async ({ page }) => {
    /*
     * design-system.md section 11: a visible 1px accent outline, offset 2px.
     * Removing a focus outline is rejection item 16, a hard failure.
     *
     * Focus has to arrive by KEYBOARD. Control styles :focus-visible rather
     * than :focus, deliberately, so a mouse click does not ring the element --
     * and a scripted element.focus() does not satisfy :focus-visible either.
     * Calling .focus() reads the browser's default ring (3px, no offset) and
     * reports a failure against a component that is behaving correctly.
     *
     * Kept apart from the hover test on purpose. Anything that touches the DOM
     * or moves the pointer first -- appending a probe element, hovering a
     * control -- changes either the tab order or what :focus-visible resolves
     * to, and the assertion then measures something other than what it names.
     */
    await openStyleguide(page, 'light');

    const steps = await page.evaluate(() => {
      const focusable = [
        ...document.querySelectorAll<HTMLElement>(
          'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])',
        ),
      ];
      return focusable.findIndex((element) => element.classList.contains('control'));
    });
    expect(steps).toBeGreaterThanOrEqual(0);

    // One Tab per preceding focusable, plus one more to land on the control.
    for (let i = 0; i <= steps; i++) await page.keyboard.press('Tab');

    /*
     * Let the focus ring settle before measuring. Chromium can report the UA
     * default outline (3px, no offset) for a frame or two after focus moves,
     * before the author rule for :focus-visible is reflected in the computed
     * style -- reproducibly so under emulated reduced motion. Measuring on the
     * first frame reads that transient and reports a missing focus ring on a
     * component that has one, which is the worst possible false positive here:
     * a removed focus outline is rejection item 16, so this assertion has to be
     * trustworthy in both directions.
     */
    await page.evaluate(
      () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))),
    );

    const focus = await page.evaluate(() => {
      const active = document.activeElement;
      if (active === null) return null;
      const style = getComputedStyle(active);
      return {
        isControl: active.classList.contains('control'),
        matchesFocusVisible: active.matches(':focus-visible'),
        style: style.outlineStyle,
        width: style.outlineWidth,
        offset: style.outlineOffset,
      };
    });

    expect(focus).toEqual({
      isControl: true,
      matchesFocusVisible: true,
      style: 'solid',
      width: '1px',
      offset: '2px',
    });
  });

  test('shows no chromatic artifact with nothing hovered', async ({ page }) => {
    /*
     * design-system.md section 17: "Cyan or red appears in a screenshot with no
     * hover active" is a rejection item. The signature rule carries both
     * artifact colors on pseudo-elements held at zero opacity until a register
     * change fires them.
     *
     * MOTION MUST BE ALLOWED FOR THIS ASSERTION TO MEAN ANYTHING. Rule.astro
     * declares the entire signature block inside
     * `prefers-reduced-motion: no-preference`, so under `reduce` the
     * pseudo-elements have no content and no opacity rule -- and
     * getComputedStyle then reports the initial value, 1, for a box that is not
     * painted at all. Asserting 0 under `reduce` fails against a component that
     * is behaving exactly as specified. The captures elsewhere in this file run
     * with `reduce`, where the artifacts cannot exist by construction; this
     * test covers the harder case, where they exist and must still be invisible
     * until activation.
     */
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
    await page.addInitScript(() => localStorage.setItem('theme', 'light'));
    await page.goto('/styleguide');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');

    const signatures = page.locator('[data-theme-signature]');
    await expect(signatures.first()).toBeAttached();

    const resting = await signatures.evaluateAll((elements) =>
      elements.map((element) => ({
        before: getComputedStyle(element, '::before').opacity,
        after: getComputedStyle(element, '::after').opacity,
        beforeAnimation: getComputedStyle(element, '::before').animationName,
        afterAnimation: getComputedStyle(element, '::after').animationName,
      })),
    );

    for (const state of resting) {
      expect(state.before).toBe('0');
      expect(state.after).toBe('0');
      expect(state.beforeAnimation).toBe('none');
      expect(state.afterAnimation).toBe('none');
    }
    for (const rule of await page.locator('hr.band, hr.registered').all()) {
      await expect(rule).toHaveCSS('opacity', '0');
    }
    const within = page.locator('hr.within');
    expect(await within.count()).toBeGreaterThan(0);
    for (const rule of await within.all()) {
      await expect(rule).toHaveCSS('opacity', '1');
      await expect(rule).toHaveCSS('border-top-width', '1px');
    }
  });

  test('renders a nested Container at full width, not collapsed to one column', async ({
    page,
  }) => {
    /*
     * The browser half of tests/container-nesting.test.ts.
     *
     * The styleguide's index list is <Container as="ol"> wrapping IndexRows
     * that each render their own Container -- the exact nesting that used to
     * collapse every row to roughly 13px, and the shape Phase 2 needs on /work
     * and /hackathons. Measuring it here is what proves the CSS rule actually
     * lands in a real page rather than just existing in the source.
     *
     * Asserted as a fraction of the outer container rather than in pixels, so
     * this means the same thing at all three captured widths.
     */
    await openStyleguide(page, 'light');

    const measured = await page.evaluate(() => {
      const list = document.querySelector('ol.index-list');
      const row = document.querySelector('.row');
      const rowGrid = row?.querySelector('[data-container]');
      const width = (element: Element | null | undefined) =>
        element === null || element === undefined
          ? 0
          : Math.round(element.getBoundingClientRect().width);
      return { list: width(list), row: width(row), rowGrid: width(rowGrid) };
    });

    /*
     * Each row is measured against THE LIST, not against the viewport or a
     * grandparent -- the list is what supplies the page measure, and it is
     * already inset by the container width rule, so comparing to anything
     * further out just re-measures that inset.
     *
     * The bug produced rows auto-placed one per column: at 1440 the list was
     * 1280 and each row 178, a ratio of 0.14. Correct is 1.0 exactly. The
     * threshold is 0.99 rather than an equality so a sub-pixel rounding
     * difference at some viewport cannot make this flaky.
     */
    expect(measured.list).toBeGreaterThan(0);
    expect(measured.row / measured.list).toBeGreaterThan(0.99);
    expect(measured.rowGrid / measured.list).toBeGreaterThan(0.99);
    // Guards against everything collapsing together at some tiny width.
    expect(measured.row).toBeGreaterThan(300);
  });

  test('renders only primary stack entries and keeps the plain specimen free of notes', async ({ page }) => {
    await openStyleguide(page, 'light');
    const rows = page.locator('ol.index-list .row');
    expect(await rows.count()).toBeGreaterThan(0);
    for (const row of await rows.all()) {
      const title = (await row.locator('h3').innerText()).replace(/\s*\(opens in a new tab\)/, '').trim();
      const project = projectData.projects.find((entry) => entry.name === title);
      expect(project, title).toBeDefined();
      const primary = project?.stack_primary ?? [];
      expect(primary.length).toBeLessThanOrEqual(4);
      await expect(row.locator('.details > .meta').first()).toHaveText(primary.join(' · '));
    }
    const plain = rows.filter({ has: page.getByRole('heading', { name: 'Sai Meghna Dance School' }) });
    await expect(plain.locator('.details > .meta')).toHaveCount(1);
  });

  test('gives every disabled control a real disabled semantic', async ({ page }) => {
    await openStyleguide(page, 'light');

    const disabled = page.locator('.control.disabled');
    const count = await disabled.count();
    expect(count).toBeGreaterThan(0);

    for (let i = 0; i < count; i++) {
      const element = disabled.nth(i);
      const state = await element.evaluate((el) => ({
        tag: el.tagName.toLowerCase(),
        ariaDisabled: el.getAttribute('aria-disabled'),
        nativeDisabled: el instanceof HTMLButtonElement ? el.disabled : null,
      }));
      expect(state.ariaDisabled).toBe('true');
      if (state.tag === 'button') expect(state.nativeDisabled).toBe(true);
    }
  });
});
