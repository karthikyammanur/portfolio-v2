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
  test(`/projects ${theme}: continuous list, CLS, axe, screenshot`, async ({ page }, info) => {
    await prepare(page, '/projects', theme);
    await expect(page.locator('h1')).toHaveText(site.work.title);
    const rows = page.locator('main .row');
    await expect(rows).toHaveCount(19);
    await expect(page.locator('main .row .details .accent')).toHaveCount(3);
    await expect(page.locator('main .row .details .accent')).toHaveText(
      ordered.filter((project) => project.award).map((project) => project.award!),
    );
    for (const [index, project] of ordered.entries()) {
      await expect(rows.nth(index).getByRole('link')).toHaveAttribute('href', `/projects/${project.slug}`);
      await expect(rows.nth(index)).toContainText(String(index + 1).padStart(2, '0'));
    }
    await expect(page.locator('main ol')).toHaveCount(1);
    await expect(page.locator('main ol > li')).toHaveCount(ordered.length);
    await expect(page.locator('main figure')).toHaveCount(0);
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
      await expect(page.locator('main svg.diagram-svg:visible')).toHaveCount(diagrams.length);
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

/*
 * Every diagram, whole and readable at every width: inside its column, no
 * horizontal scroll, left edge on the text's, labels no smaller than the
 * smallest type on the site. 1024 is covered here because it has no project.
 */
test('project diagrams fit their column at every width', async ({ page }, info) => {
  test.setTimeout(120_000);
  const withDiagrams = projects.projects.filter((project) =>
    project.sections.some((section) => section.blocks.some((block) => block.kind === 'diagram')));
  expect(withDiagrams).toHaveLength(12);
  const output = join(process.cwd(), 'docs/reference/projects/diagrams');
  mkdirSync(output, { recursive: true });
  await page.emulateMedia({ colorScheme: 'light' });
  const base = page.viewportSize()!;
  for (const project of withDiagrams) {
    await page.goto(`/projects/${project.slug}/`);
    await page.evaluate(() => document.fonts.ready);
    for (const width of base.width === 768 ? [768, 1024] : [base.width]) {
      await page.setViewportSize({ width, height: base.height });
      const label = `${project.slug} at ${width}`;
      const measured = await page.evaluate(() => {
        const figure = document.querySelector('figure.diagram')!;
        const svg = [...figure.querySelectorAll('svg.diagram-svg')].filter((entry) => entry.getClientRects().length > 0);
        const box = svg[0]!.getBoundingClientRect();
        const column = document.querySelector('.record-article')!.getBoundingClientRect();
        const root = getComputedStyle(document.documentElement);
        return {
          drawings: svg.length,
          left: box.left - column.left,
          overflow: box.right - column.right,
          label: parseFloat(getComputedStyle(svg[0]!.querySelector('text')!).fontSize) *
            box.width / (svg[0] as SVGSVGElement).viewBox.baseVal.width,
          smallest: parseFloat(root.getPropertyValue('--text-meta')),
          scrolls: [document.documentElement, figure, ...figure.querySelectorAll('div')]
            .some((entry) => entry.scrollWidth > entry.clientWidth + 1),
        };
      });
      expect(measured.drawings, label).toBe(1);
      expect(Math.abs(measured.left), label).toBeLessThan(1);
      expect(measured.overflow, label).toBeLessThan(1);
      expect(measured.label, label).toBeGreaterThanOrEqual(measured.smallest);
      expect(measured.scrolls, label).toBe(false);
    }
    await page.setViewportSize(base);
    if (base.width !== 768) {
      await page.locator('figure.diagram').screenshot({ path: join(output, `${project.slug}-${info.project.name}.png`) });
    }
  }
});

test('the project image sits beside the name, or below it on a phone', async ({ page }) => {
  await page.goto('/projects/guardian/');
  const box = async (selector: string) => (await page.locator(selector).boundingBox())!;
  const name = await box('h1');
  const tagline = await box('.record-heading p');
  const image = await box('[data-local-image] img');
  expect(tagline.y).toBeGreaterThanOrEqual(name.y + name.height);
  if (page.viewportSize()!.width >= 768) {
    expect(Math.abs(image.y - name.y)).toBeLessThan(1);
    expect(image.x).toBeGreaterThan(name.x + name.width);
  } else {
    expect(image.y).toBeGreaterThan(tagline.y + tagline.height);
  }
  await expect(page.locator('[data-local-image] img')).toHaveAttribute('fetchpriority', 'high');
  await expect(page.locator('[data-local-image] img')).toHaveAttribute('loading', 'eager');
});
