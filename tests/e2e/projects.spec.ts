import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import site from '../../content/site.json' with { type: 'json' };
import projects from '../../content/projects.json' with { type: 'json' };
import { expectJsonCopy } from './content-copy.ts';
import { loadLocalImages } from './local-images.ts';

// Full-page captures are memory-heavy on the 9,000px longest record. Keep the
// work matrix serial inside each viewport project so eight Chromium pages do
// not contend for the preview server and produce transient empty responses.
test.describe.configure({ mode: 'serial' });

const ordered = [...projects.projects].sort((a, b) =>
  (b.date_start ?? '').localeCompare(a.date_start ?? '') || a.slug.localeCompare(b.slug),
);
// ICD-10 and Matcha carry diagrams; Portfolio Site withholds its repo link;
// Pocket Secretary has no image.
const records = ['icd-10-coding-assistant', 'matcha', 'portfolio-site', 'pocket-secretary']
  .map((slug) => projects.projects.find((project) => project.slug === slug)!);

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
}

for (const theme of ['light', 'dark'] as const) {
  test(`/projects ${theme}: enumeration, plate, CLS, axe, screenshot`, async ({ page }, info) => {
    await prepare(page, '/projects', theme);
    await expect(page.locator('h1')).toHaveText(site.work.title);
    const rows = page.locator('main .row');
    await expect(rows).toHaveCount(18);
    await expect(page.locator('main .row .details .accent')).toHaveCount(3);
    await expect(page.locator('main .row .details .accent')).toHaveText(
      ordered.filter((project) => project.award).map((project) => project.award!),
    );
    for (const [index, project] of ordered.entries()) {
      await expect(rows.nth(index).getByRole('link')).toHaveAttribute('href', `/projects/${project.slug}`);
      await expect(rows.nth(index)).toContainText(String(index + 1).padStart(2, '0'));
    }
    await expect(page.locator('main ol').last()).toHaveAttribute('start', '10');
    const image = page.locator('main figure img');
    await image.scrollIntoViewIfNeeded();
    await expect.poll(() => image.evaluate((element) => (element as HTMLImageElement).naturalWidth)).toBeGreaterThan(0);
    await image.evaluate((element) => (element as HTMLImageElement).decode());
    const placement = await page.evaluate(() => {
      const rows = [...document.querySelectorAll('main .row')];
      const plate = document.querySelector('main figure')!;
      return rows[8]!.getBoundingClientRect().bottom <= plate.getBoundingClientRect().top &&
        plate.getBoundingClientRect().bottom <= rows[9]!.getBoundingClientRect().top;
    });
    expect(placement).toBe(true);
    await page.evaluate(() => window.scrollTo(0, 0));
    await verifyCommon(page);
    const path = join(process.cwd(), 'docs/reference/projects');
    mkdirSync(path, { recursive: true });
    await page.screenshot({
      path: join(path, `index-${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`),
      fullPage: true,
    });
  });

  for (const record of records) {
    test(`${record.slug} ${theme}: record contract, CLS, axe, screenshot`, async ({ page }, info) => {
      await prepare(page, `/projects/${record.slug}`, theme);
      await expect(page.locator('h1')).toHaveText(record.name);
      await expect(page.getByRole('heading', { name: site.work.overview })).toHaveCount(1);
      await expect(page.getByRole('heading', { name: site.work.stack })).toHaveCount(1);
      await expect(page.getByText(record.stack.join(' · '), { exact: true })).toHaveCount(1);
      await expect(page.locator('table')).toHaveCount(0);
      await expect(page.locator('main h3')).toHaveText(record.sections.map((section) => section.heading));
      const diagrams = record.sections.flatMap((section) => section.blocks.filter((block) => block.kind === 'diagram'));
      await expect(page.locator('main svg.diagram-svg')).toHaveCount(diagrams.length);
      const links = [record.repo, record.live_url, record.demo_video, record.devpost].filter(Boolean);
      expect(await page.locator('#record-links').count()).toBe(links.length > 0 ? 1 : 0);
      if (links.length > 0) {
        // The links sit above the body, not after it.
        const order = await page.evaluate(() => document.querySelector('#record-links')!
          .compareDocumentPosition(document.querySelector('#record-overview')!) & Node.DOCUMENT_POSITION_FOLLOWING);
        expect(order).toBeTruthy();
      }
      for (const href of links) {
        const matching = page.locator(`a[href="${href}"]`);
        expect(await matching.count()).toBeGreaterThan(0);
        for (const link of await matching.all()) await expect(link).toHaveAttribute('target', '_blank');
      }
      await expect(page.locator('[data-hero-title]')).toHaveCount(0);
      await expect(page.locator('[data-hover-aberration]')).toHaveCount(0);
      await verifyCommon(page);
      const path = join(process.cwd(), 'docs/reference/projects');
      mkdirSync(path, { recursive: true });
      await page.screenshot({
        path: join(path, `${record.slug}-${info.project.name}-${theme === 'light' ? 'paper' : 'plate'}.png`),
        fullPage: true,
      });
    });
  }
}
