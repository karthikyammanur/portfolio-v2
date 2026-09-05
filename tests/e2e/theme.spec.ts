import { expect, test, type Page } from '@playwright/test';

type Theme = 'light' | 'dark';

async function initialThemeFrames(
  page: Page,
  storedTheme: Theme,
  osTheme: Theme,
): Promise<string[]> {
  await page.emulateMedia({ colorScheme: osTheme });
  await page.addInitScript((theme: Theme) => {
    localStorage.setItem('theme', theme);

    const frames: string[] = [];
    Reflect.set(globalThis, '__themeFrames', frames);

    const sample = () => {
      const explicit = document.documentElement.getAttribute('data-theme');
      const resolved =
        explicit === 'light' || explicit === 'dark'
          ? explicit
          : matchMedia('(prefers-color-scheme: dark)').matches
            ? 'dark'
            : 'light';
      frames.push(resolved);
      if (frames.length < 8) requestAnimationFrame(sample);
    };

    requestAnimationFrame(sample);
  }, storedTheme);

  await page.goto('/');
  await page.waitForFunction(() => {
    const frames = Reflect.get(globalThis, '__themeFrames');
    return Array.isArray(frames) && frames.length === 8;
  });

  return page.evaluate(() => {
    const frames = Reflect.get(globalThis, '__themeFrames');
    return Array.isArray(frames) ? frames.filter((value) => typeof value === 'string') : [];
  });
}

test.describe('theme bootstrap paints the stored register first', () => {
  test('stored Plate under a light OS captures zero Paper frames', async ({ page }) => {
    const frames = await initialThemeFrames(page, 'dark', 'light');
    expect(frames.filter((theme) => theme !== 'dark'), `captured frames: ${frames.join(', ')}`).toEqual(
      [],
    );
  });

  test('stored Paper under a dark OS captures zero Plate frames', async ({ page }) => {
    const frames = await initialThemeFrames(page, 'light', 'dark');
    expect(
      frames.filter((theme) => theme !== 'light'),
      `captured frames: ${frames.join(', ')}`,
    ).toEqual([]);
  });
});

test.describe('exposure control', () => {
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
    await page.addInitScript(() => {
      if (localStorage.getItem('theme') === null) localStorage.setItem('theme', 'light');
    });
    await page.goto('/');
  });

  test('uses a labelled native radio group and preserves the choice on reload', async ({ page }) => {
    await expect(page.getByRole('group', { name: 'Exposure' })).toBeVisible();
    const paper = page.getByRole('radio', { name: 'Paper' });
    const plate = page.getByRole('radio', { name: 'Plate' });

    const markerSizes = await page.locator('[data-exposure-control] .marker').evaluateAll((markers) =>
      markers.map((marker) => {
        const rect = marker.getBoundingClientRect();
        return { width: rect.width, height: rect.height };
      }),
    );
    expect(markerSizes).toEqual([
      { width: 6, height: 6 },
      { width: 6, height: 6 },
    ]);

    await expect(paper).toBeChecked();
    await expect(plate).not.toBeChecked();
    await plate.click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(plate).toBeChecked();

    await page.reload();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(plate).toBeChecked();
  });

  test('shows one filled stop even with no data-theme stamped on <html>', async ({ page }) => {
    /*
     * The un-stamped state is real: tokens.css resolves three states, and this
     * is the one that survives when the bootstrap does not run at all. Keying
     * the filled marker to html[data-theme] leaves BOTH stops hollow here --
     * the control claims no active register while the rest of the page still
     * renders correctly from prefers-color-scheme. Driving it from :checked is
     * what makes this pass.
     */
    await page.evaluate(() => document.documentElement.removeAttribute('data-theme'));

    const filled = await page.locator('[data-exposure-control] .marker').evaluateAll((markers) =>
      markers.filter((marker) => {
        /* Read the alpha channel rather than comparing against a colour string:
         * tests/no-color-literals.test.ts inspects this file too, and a literal
         * here would fail the gate for the right reason. A filled stop is
         * whatever is not fully transparent. */
        const [, alpha = '1'] = /^rgba?\([^)]*?(?:,\s*([\d.]+))?\)$/.exec(
          getComputedStyle(marker).backgroundColor,
        ) ?? [];
        return Number(alpha) > 0;
      }),
    );
    expect(filled).toHaveLength(1);
  });

  test('is keyboard operable and exposes the required focus outline', async ({ page }) => {
    const paper = page.getByRole('radio', { name: 'Paper' });
    const plate = page.getByRole('radio', { name: 'Plate' });

    await paper.focus();
    const focus = await paper.locator('..').evaluate((label) => {
      const style = getComputedStyle(label);
      return {
        style: style.outlineStyle,
        width: style.outlineWidth,
        offset: style.outlineOffset,
      };
    });
    expect(focus).toEqual({ style: 'solid', width: '1px', offset: '2px' });

    await paper.press('ArrowRight');
    await expect(plate).toBeChecked();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('uses one root View Transition when the platform supports it', async ({ page }) => {
    const supported = await page.evaluate(() => 'startViewTransition' in document);
    test.skip(!supported, 'View Transitions API is unavailable in this browser');

    await page.evaluate(() => {
      const transitionDocument = document as Document & {
        startViewTransition(update: () => void): unknown;
      };
      const original = transitionDocument.startViewTransition.bind(document);
      Reflect.set(globalThis, '__viewTransitionCount', 0);
      transitionDocument.startViewTransition = (update: () => void) => {
        const count = Reflect.get(globalThis, '__viewTransitionCount');
        Reflect.set(globalThis, '__viewTransitionCount', typeof count === 'number' ? count + 1 : 1);
        return original(update);
      };
    });

    await page.getByRole('radio', { name: 'Plate' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect.poll(() => page.evaluate(() => Reflect.get(globalThis, '__viewTransitionCount'))).toBe(1);

    const duration = await page.evaluate(
      () => getComputedStyle(document.documentElement, '::view-transition-new(root)').animationDuration,
    );
    expect(duration).toBe('0.18s');
  });

  test('falls back to an instant swap without View Transitions', async ({ page }) => {
    await page.evaluate(() => {
      Object.defineProperty(document, 'startViewTransition', {
        configurable: true,
        value: undefined,
      });
    });

    await page.getByRole('radio', { name: 'Plate' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  });

  test('fires the rule signature once per activation and never at rest or hover', async ({ page }) => {
    const rule = page.locator('[data-theme-signature]');
    await page.evaluate(() => {
      const target = document.querySelector('[data-theme-signature]');
      if (target === null) throw new Error('theme signature rule is missing');
      Reflect.set(globalThis, '__signatureCount', 0);
      new MutationObserver((records) => {
        for (const record of records) {
          const wasActive = record.oldValue?.includes('theme-activating') ?? false;
          const isActive = (record.target as Element).classList.contains('theme-activating');
          if (wasActive || !isActive) continue;
          const count = Reflect.get(globalThis, '__signatureCount');
          Reflect.set(globalThis, '__signatureCount', typeof count === 'number' ? count + 1 : 1);
        }
      }).observe(target, { attributes: true, attributeFilter: ['class'], attributeOldValue: true });
    });

    await page.getByRole('radio', { name: 'Plate' }).hover();
    await page.screenshot();
    expect(await page.evaluate(() => Reflect.get(globalThis, '__signatureCount'))).toBe(0);

    const idle = await rule.evaluate((element) => ({
      beforeOpacity: getComputedStyle(element, '::before').opacity,
      afterOpacity: getComputedStyle(element, '::after').opacity,
      beforeAnimation: getComputedStyle(element, '::before').animationName,
      afterAnimation: getComputedStyle(element, '::after').animationName,
    }));
    expect(idle).toEqual({
      beforeOpacity: '0',
      afterOpacity: '0',
      beforeAnimation: 'none',
      afterAnimation: 'none',
    });

    await page.getByRole('radio', { name: 'Plate' }).click();
    await expect.poll(() => page.evaluate(() => Reflect.get(globalThis, '__signatureCount'))).toBe(1);
    await expect(rule).not.toHaveClass(/theme-activating/, { timeout: 1_000 });
  });
});

test.describe('failure and reduced-motion paths', () => {
  test('falls back to the OS preference when the storage read throws', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'dark' });
    await page.addInitScript(() => {
      Object.defineProperty(Storage.prototype, 'getItem', {
        configurable: true,
        value: () => {
          throw new DOMException('site data blocked');
        },
      });
    });

    await page.goto('/');
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radio', { name: 'Plate' })).toBeChecked();
  });

  test('changes this document when the storage write throws', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light' });
    await page.addInitScript(() => {
      Object.defineProperty(Storage.prototype, 'setItem', {
        configurable: true,
        value: () => {
          throw new DOMException('site data blocked');
        },
      });
    });

    await page.goto('/');
    await page.getByRole('radio', { name: 'Plate' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    await expect(page.getByRole('radio', { name: 'Plate' })).toBeChecked();
  });

  test('swaps instantly and does not fire the signature under reduced motion', async ({ page }) => {
    await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'reduce' });
    await page.addInitScript(() => localStorage.setItem('theme', 'light'));
    await page.goto('/');

    await page.evaluate(() => {
      const transitionDocument = document as Document & {
        startViewTransition?: (update: () => void) => unknown;
      };
      const original = transitionDocument.startViewTransition?.bind(document);
      Reflect.set(globalThis, '__reducedTransitionCount', 0);
      if (original !== undefined) {
        transitionDocument.startViewTransition = (update: () => void) => {
          const count = Reflect.get(globalThis, '__reducedTransitionCount');
          Reflect.set(
            globalThis,
            '__reducedTransitionCount',
            typeof count === 'number' ? count + 1 : 1,
          );
          return original(update);
        };
      }
    });

    await page.getByRole('radio', { name: 'Plate' }).click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
    expect(await page.evaluate(() => Reflect.get(globalThis, '__reducedTransitionCount'))).toBe(0);
    await expect(page.locator('[data-theme-signature]')).not.toHaveClass(/theme-activating/);

    const animationNames = await page.locator('[data-theme-signature]').evaluate((element) => [
      getComputedStyle(element, '::before').animationName,
      getComputedStyle(element, '::after').animationName,
    ]);
    expect(animationNames).toEqual(['none', 'none']);
  });
});
