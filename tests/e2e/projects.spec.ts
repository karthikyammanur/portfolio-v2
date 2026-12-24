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

const featured = projects.projects.filter((project) => project.work_featured !== null)
  .sort((a, b) => a.work_featured! - b.work_featured!);
const groupIds = ['agents', 'ml', 'web', 'systems'] as const;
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
  test(`/projects ${theme}: featured set, groups, CLS, axe, screenshot`, async ({ page }, info) => {
    await prepare(page, '/projects', theme);
    await expect(page.locator('h1')).toHaveText(site.work.title);
    const features = page.locator('.feature');
    await expect(features).toHaveCount(featured.length);
    for (const [index, project] of featured.entries()) {
      const entry = features.nth(index);
      await expect(entry.getByRole('link', { name: project.name, exact: true })).toHaveAttribute('href', `/projects/${project.slug}`);
      await expect(entry).toContainText(project.award ?? (project.status === 'in-progress' ? project.status : project.tagline));
      await expect(entry).toContainText(project.date_start!.slice(0, 4));
    }
    // The opening fills the first viewport, so no picture here may load ahead of the title.
    await expect(page.locator('main img:not([loading="lazy"])')).toHaveCount(0);
    await expect(features.first().locator('img')).toHaveCSS('animation-duration', '0.3s');
    for (const id of groupIds) {
      const group = page.locator(`[data-group="${id}"]`);
      const members = projects.projects.filter((project) => project.work_group === id);
      await expect(group.getByRole('heading', { level: 3 })).toHaveText(site.work.groups[id].label);
      await expect(group.locator('li')).toHaveCount(members.length);
      for (const project of members) {
        const row = group.locator(`[data-project="${project.slug}"]`);
        await expect(row.getByRole('link')).toHaveAttribute('href', `/projects/${project.slug}`);
        if (project.award) await expect(row.locator('.accent')).toHaveText(project.award);
      }
    }
    // Every project is on the page once.
    await expect(page.locator('main [data-project]')).toHaveCount(projects.projects.length);
    for (const image of await page.locator('main img').all()) {
      await image.scrollIntoViewIfNeeded();
      await image.evaluate((element: HTMLImageElement) => element.decode());
    }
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

test('a late web font does not move the header navigation', async ({ page }) => {
  let release = () => {};
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route(/\.woff2/, async (route) => { await held; await route.continue(); });
  await page.goto('/projects/', { waitUntil: 'domcontentloaded' });
  const lefts = () => page.locator('header nav a').evaluateAll((links) => links.map((link) => link.getBoundingClientRect().left));
  const before = await lefts();
  release();
  await page.evaluate(() => document.fonts.ready);
  const after = await lefts();
  expect(after).toHaveLength(before.length);
  // Chrome does not count a move under 3px as a layout shift.
  for (const [index, left] of after.entries()) expect(Math.abs(left - before[index]!)).toBeLessThan(1);
});

test('/projects filters by keyboard and pointer, with no script', async ({ browser, baseURL }, info) => {
  const context = await browser.newContext({ baseURL, viewport: info.project.use.viewport, javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/projects/');
  const visible = () => page.locator('[data-group]:visible').evaluateAll((nodes) => nodes.map((node) => node.getAttribute('data-group')));
  const controls = page.getByRole('group', { name: site.work.filter_label });
  const radio = (name: string) => controls.getByRole('radio', { name, exact: true });
  await expect(radio(site.work.filter_all)).toBeChecked();
  expect(await visible()).toEqual([...groupIds]);
  await radio(site.work.filter_all).focus();
  for (const id of groupIds) {
    await page.keyboard.press('ArrowRight');
    await expect(radio(site.work.groups[id].filter)).toBeChecked();
    expect(await visible()).toEqual([id]);
    await expect(controls.locator('input:focus-visible + .meta')).toHaveCSS('outline-style', 'solid');
  }
  for (const label of await controls.locator('label').all()) {
    const box = (await label.boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
  }
  await radio(site.work.filter_all).click();
  expect(await visible()).toEqual([...groupIds]);
  await context.close();
});

test('/projects entries are one target and color only the active image', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/projects/');
  const entry = page.locator('[data-project="pondr"]');
  const image = entry.locator('img');
  const other = page.locator('[data-project="guardian"] img');
  await entry.scrollIntoViewIfNeeded();
  // Pictures are held for their first 300ms.
  await expect(image).toBeVisible();
  await expect(image).toHaveCSS('filter', /grayscale\(1\)/);
  await image.hover({ force: true });
  await expect(image).toHaveCSS('filter', /grayscale\(0\)/);
  await expect(other).toHaveCSS('filter', /grayscale\(1\)/);
  const box = (await image.boundingBox())!;
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await expect(page).toHaveURL(/\/projects\/pondr\/?$/);
});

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
