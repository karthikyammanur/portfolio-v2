/** Post-build gate: inspect parsed SSR HTML, without executing page scripts. */
import { chromium } from '@playwright/test';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { resolve, join, relative } from 'node:path';

const target = resolve(process.argv[2] ?? 'dist');
function pages(path: string): string[] {
  if (statSync(path).isFile()) return path.endsWith('.html') ? [path] : [];
  return readdirSync(path).flatMap((entry) => pages(join(path, entry)));
}
const files = pages(target);
if (files.length === 0) throw new Error('Serif gate: no rendered HTML pages found.');
const browser = await chromium.launch();
const page = await browser.newPage();
const failures: string[] = [];
try {
  for (const file of files) {
    const result = await page.evaluate((html) => {
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const uses = [...doc.querySelectorAll('[data-editorial-serif]')];
      const forbidden = uses.filter((element) =>
        !['P', 'SPAN'].includes(element.tagName) ||
        element.closest('h1,h2,h3,h4,h5,h6,button,nav,[role="button"],[role="navigation"]') !== null,
      );
      const heroes = [...doc.querySelectorAll('[data-hero-title]')];
      const aberrations = [...doc.querySelectorAll('[data-hover-aberration]')];
      const invalidHeroes = heroes.filter((hero) => hero.tagName !== 'H1' ||
        hero.querySelector('[data-text][aria-hidden="true"]') === null ||
        !hero.hasAttribute('aria-label') || !hero.hasAttribute('data-hover-aberration'));
      return { count: uses.length, forbidden: forbidden.length, heroes: heroes.length,
        aberrations: aberrations.length, invalidHeroes: invalidHeroes.length,
        strayAberrations: aberrations.filter((element) => !element.hasAttribute('data-hero-title')).length };
    }, readFileSync(file, 'utf8'));
    const name = relative(process.cwd(), file);
    if (result.count > 2) failures.push(`${name}: ${result.count} EditorialSerif uses; maximum is 2.`);
    if (result.forbidden > 0) failures.push(`${name}: ${result.forbidden} forbidden EditorialSerif placement(s).`);
    if (result.heroes > 1) failures.push(`${name}: ${result.heroes} HeroTitle uses; maximum is 1.`);
    if (result.aberrations > 1) failures.push(`${name}: ${result.aberrations} hover-aberrating elements; maximum is 1.`);
    if (result.invalidHeroes > 0) failures.push(`${name}: ${result.invalidHeroes} invalid HeroTitle structure(s).`);
    if (result.strayAberrations > 0) failures.push(`${name}: hover aberration belongs only to HeroTitle.`);
  }
} finally {
  await browser.close();
}
if (failures.length > 0) {
  console.error(failures.map((failure) => `FAIL ${failure}`).join('\n'));
  process.exitCode = 1;
} else {
  console.log(`Serif gate: ${files.length} rendered page(s), at most two uses each, no forbidden placements.`);
  console.log(`Hero gate: ${files.length} rendered page(s), at most one HeroTitle and one hover aberration each.`);
}
