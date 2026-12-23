import { expect, test } from '@playwright/test';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// Discover actual built pages, excluding redirect documents without a main.
const root = 'dist/client';
const routes = readdirSync(root, { recursive: true }).map(String)
  .filter((file) => file.endsWith('.html') && readFileSync(join(root, file), 'utf8').includes('<main'))
  .map((file) => `/${file.replaceAll('\\', '/').replace(/index\.html$/, '')}`);

for (const theme of ['light', 'dark'] as const) {
  test(`section rules stay invisible on every page in ${theme}`, async ({ page }) => {
    test.setTimeout(120_000);
    expect(routes.length).toBeGreaterThan(30);
    await page.emulateMedia({ colorScheme: theme, reducedMotion: 'no-preference' });
    await page.addInitScript((value) => localStorage.setItem('theme', value), theme);
    for (const route of routes) {
      await page.goto(route);
      const rules = page.locator('hr.band, hr.registered');
      expect(await rules.count(), route).toBeGreaterThanOrEqual(2);
      for (const rule of await rules.all()) {
        await expect(rule, route).toHaveCSS('opacity', '0');
        await expect(rule, route).toHaveCSS('border-top-width', '1px');
      }
      // Capture the actual activation state, not just its resting endpoints.
      await page.evaluate(() => {
        const signature = document.querySelector('[data-theme-signature]')!;
        Reflect.set(window, '__ruleActivationOpacity', null);
        new MutationObserver(() => {
          if (signature.classList.contains('theme-activating')) {
            Reflect.set(window, '__ruleActivationOpacity', getComputedStyle(signature).opacity);
          }
        }).observe(signature, { attributes: true, attributeFilter: ['class'] });
      });
      await page.getByRole('radio', { name: theme === 'light' ? 'Plate' : 'Paper', exact: true }).check();
      await expect.poll(() => page.evaluate(() => Reflect.get(window, '__ruleActivationOpacity')), { message: route }).toBe('0');

      const separators = page.locator('.divided, .event-entry + .event-entry, main th, main td, textarea[name="message"]');
      for (const separator of await separators.all()) {
        const state = await separator.evaluate((element) => {
          const style = getComputedStyle(element);
          let opacity = 1;
          for (let node: Element | null = element; node; node = node.parentElement) {
            opacity *= Number(getComputedStyle(node).opacity);
          }
          return { opacity, border: [style.borderTopWidth, style.borderBottomWidth].includes('1px') };
        });
        expect(state, route).toEqual({ opacity: 1, border: true });
      }
      // Pages known to render separators, so the loop above is never vacuous there.
      // The homepage left this list in 9.0: it no longer renders an index list.
      if (['/projects/', '/hackathons/', '/contact/'].includes(route)) {
        expect(await separators.count(), route).toBeGreaterThan(0);
      }
    }
  });
}
