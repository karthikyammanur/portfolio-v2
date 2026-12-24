import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import site from '../../content/site.json' with { type: 'json' };
import experiences from '../../content/experiences.json' with { type: 'json' };
import skills from '../../content/skills.json' with { type: 'json' };
import { expectJsonCopy } from './content-copy.ts';
import { loadLocalImages } from './local-images.ts';

const all = experiences.experiences;
const roles = all.filter((entry) => entry.category === 'research' || entry.category === 'internship');
const community = all.filter((entry) => entry.category === 'leadership' || entry.category === 'volunteer');
const endedResearch = all.filter((entry) => entry.end === '2026-12' && entry.category === 'research');

async function prepare(page: Page, path: string, theme: 'light' | 'dark'): Promise<void> {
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
  await page.goto(path);
  await page.evaluate(() => document.fonts.ready);
  await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
  await expectJsonCopy(page);
  await loadLocalImages(page);
}

async function verifyCommon(page: Page): Promise<void> {
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(await page.evaluate(() => Reflect.get(window, '__layoutShift'))).toBe(0);
  expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([]);
  const html = await page.content();
  expect(html).not.toMatch(/\[(?:missing|unverified)\]/i);
  expect(html).not.toMatch(/LINKBANK/i);
  // The IRVL note's internal reference language, in every form it took.
  expect(html).not.toMatch(/can[_\s]vouch/i);
  expect(html).not.toMatch(/jishnu|padalunkal/i);
  expect(html).not.toMatch(/not a formal(?:ly)? (?:supervisor|appointed)/i);
  expect(html).not.toMatch(/affiliation status|roster entry|read this before writing/i);
}

for (const theme of ['light', 'dark'] as const) {
  test(`/experience ${theme}: nine roles, current markers, skills, CLS, axe, screenshot`, async ({ page }, info) => {
    await prepare(page, '/experience', theme);
    await expect(page.locator('h1')).toHaveText(site.experience.title);

    // Nine roles across the two bands, and no numbering on any of them: these
    // positions overlap in time, so an index would assert an order the content
    // does not have.
    const entries = page.locator('main .entry');
    await expect(entries).toHaveCount(all.length);
    await expect(page.locator('main h3')).toHaveCount(all.length);
    await expect(entries.first().locator('.row')).toHaveCount(0);

    // Both research roles ended in December 2026: an end date, no current marker.
    expect(endedResearch).toHaveLength(2);
    for (const entry of endedResearch) {
      const row = page.locator(`[data-experience="${entry.slug}"]`);
      await expect(row).toContainText(entry.end!);
      await expect(row).not.toContainText(site.experience.current);
    }
    const currentCount = all.filter((entry) => entry.current).length;
    await expect(page.getByText(site.experience.current, { exact: true })).toHaveCount(currentCount);

    // The three bands, and the split between roles and community.
    await expect(page.getByRole('heading', { name: site.experience.roles_label })).toHaveCount(1);
    await expect(page.getByRole('heading', { name: site.experience.community_label })).toHaveCount(1);
    await expect(page.getByRole('heading', { name: site.experience.skills_label })).toHaveCount(1);
    for (const entry of community) {
      await expect(page.locator('main .entry').filter({ hasText: entry.org }).first()).toBeVisible();
    }
    expect(roles).toHaveLength(7);
    expect(community).toHaveLength(2);

    /*
     * The complete skills inventory, every group and every entry.
     *
     * Each group is one ROW now -- label on the left, every entry joined onto a
     * single wrapped line on the right -- so an entry is no longer its own
     * element and cannot be matched with an exact-text lookup. The dd's full
     * text is asserted against the joined source instead, which is strictly
     * stronger: it checks the entries, their order, and the separator.
     */
    await expect(page.locator('main .skill-group')).toHaveCount(skills.categories.length);
    for (const [i, category] of skills.categories.entries()) {
      const group = page.locator('main .skill-group').nth(i);
      await expect(group.locator('dt')).toHaveText(category.name);
      await expect(group.locator('dd')).toHaveText(category.skills.join(' \u00b7 '));
    }

    // The band reads across, not down: the entries start to the right of their
    // label rather than beneath it, and each group occupies a single row.
    if (page.viewportSize()!.width >= 768) {
      const rows = await page.locator('main .skill-group').evaluateAll((groups) =>
        groups.map((group) => {
          const label = group.querySelector('dt')!.getBoundingClientRect();
          const entries = group.querySelector('dd')!.getBoundingClientRect();
          return { beside: entries.left > label.left, sameRow: Math.abs(entries.top - label.top) < 4 };
        }));
      expect(rows.every((row) => row.beside && row.sameRow), JSON.stringify(rows)).toBe(true);
    }

    // The hero and its aberration belong to the index alone.
    await expect(page.locator('[data-hero-title]')).toHaveCount(0);
    await expect(page.locator('[data-hover-aberration]')).toHaveCount(0);

    await verifyCommon(page);
    const path = join(process.cwd(), 'docs/reference/experience');
    mkdirSync(path, { recursive: true });
    await page.screenshot({
      path: join(path, `${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`),
      fullPage: true,
    });
  });
}
