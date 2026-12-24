import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import hackathons from '../../content/hackathons.json' with { type: 'json' };
import projects from '../../content/projects.json' with { type: 'json' };
import site from '../../content/site.json' with { type: 'json' };
import { expectJsonCopy } from './content-copy.ts';

const ordered = [...hackathons.hackathons].sort((a, b) =>
  (b.dates ?? '').localeCompare(a.dates ?? '') || a.slug.localeCompare(b.slug),
);

for (const theme of ['light', 'dark'] as const) {
  test(`/hackathons ${theme}: event sequence, sourced results, links, CLS, axe, screenshot`, async ({ page }, info) => {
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
    const response = await page.goto('/hackathons');
    expect(response?.status()).toBe(200);
    await page.evaluate(() => document.fonts.ready);
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    await expect(page.locator('h1')).toHaveText(site.hackathons.title);
    await expect(page.locator('header [aria-current="page"]')).toHaveAttribute('href', '/hackathons');
    await expectJsonCopy(page);
    const rows = page.locator('main ol > li');
    await expect(rows).toHaveCount(7);
    // The heading link carries a screen-reader-only new-tab note after the title.
    await expect(rows.locator('h2')).toHaveText([
      'HackUTD 2026', 'HackAI 2026', 'Hacks for Hackers 2026', 'HackUTD 2025',
      'HackRice 2025', 'HackAI 2025', 'HackUTD 2024',
    ].map((title) => new RegExp(`^${title}(?: ${site.shell.new_tab.replace(/[()]/g, '\\$&')})?$`)));
    await expect(page.locator('main .accent')).toHaveText(
      ordered.filter((event) => event.award !== null).map((event) => event.award!),
    );
    await expect(page.locator('main')).not.toContainText(/participat(?:ed|ion)|did not place|unknown|pending/i);

    for (const [index, event] of ordered.entries()) {
      const row = rows.nth(index);
      await expect(row.locator('.container > .meta').first()).toHaveText(String(index + 1).padStart(2, '0'));
      await expect(row.locator('time')).toHaveText(event.dates!);
      await expect(row.locator('time')).toHaveAttribute('datetime', event.dates!);
      const project = projects.projects.find((project) => project.slug === event.slug)!;
      const heading = row.locator('h2 a');
      if (project.devpost === null) {
        await expect(heading).toHaveCount(0);
      } else {
        await expect(heading).toHaveAttribute('href', project.devpost);
        await expect(heading).toHaveAttribute('target', '_blank');
      }
      const link = row.getByRole('link', { name: event.name });
      await expect(link).toHaveAttribute('href', `/projects/${event.slug}`);
      await expect(row.locator('.project .body')).toHaveText(project.tagline);
      if (event.award === null) await expect(row.locator('.accent')).toHaveCount(0);
      if (event.team_size === null) {
        await expect(row.locator('.outcome')).not.toContainText(site.work.team_size);
      } else {
        await expect(row.locator('.outcome .meta.default')).toContainText(`${site.work.team_size} / ${event.team_size}`);
      }
      const box = await link.boundingBox();
      expect(box!.height).toBeGreaterThanOrEqual(44);
    }

    // Resting color is meaningful only for a placement, including non-placed
    // events' metadata. Read the active register's tokens instead of literals.
    expect(await page.locator('main').evaluate((main) => {
      const resolve = (token: string) => {
        const probe = document.createElement('span');
        probe.style.color = `var(${token})`;
        main.append(probe);
        const color = getComputedStyle(probe).color;
        probe.remove();
        return color;
      };
      const accent = resolve('--accent');
      const grey = resolve('--gray-500');
      const ink = resolve('--ink');
      const metadata = [...main.querySelectorAll('.meta.default')];
      return metadata.every((element) => {
        const expected = element.closest('.page-title-band') ? ink : grey;
        return getComputedStyle(element).color === expected;
      }) &&
        [...main.querySelectorAll('.accent')].every((element) => getComputedStyle(element).color === accent) &&
        [...main.querySelectorAll('h2, a')].every((element) => getComputedStyle(element).color !== accent);
    })).toBe(true);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
    expect(await page.evaluate(() => Reflect.get(window, '__layoutShift'))).toBe(0);
    const directory = join(process.cwd(), 'docs/reference/hackathons');
    mkdirSync(directory, { recursive: true });
    await page.screenshot({
      path: join(directory, `${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`), fullPage: true,
    });
    // The new route uses exactly the shell scripts already loaded by /work.
    const scripts = await page.locator('script').evaluateAll((elements) => elements.map((element) =>
      element.getAttribute('src') || element.textContent));

    // Exercise real navigation and keyboard focus for every destination, not
    // just an href string that could point to a missing static page.
    for (const event of ordered) {
      const link = page.locator('main').getByRole('link', { name: event.name });
      await link.focus();
      await expect(link).toBeFocused();
      expect(await link.evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid');
      await link.press('Enter');
      await expect(page).toHaveURL(new RegExp(`/projects/${event.slug}/?$`));
      await expect(page.locator('h1')).toHaveText(event.name);
      await page.goto('/hackathons');
    }
    await page.goto('/projects');
    expect(await page.locator('script').evaluateAll((elements) => elements.map((element) =>
      element.getAttribute('src') || element.textContent))).toEqual(scripts);
  });
}
