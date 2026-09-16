/**
 * Gate 1 -- client JavaScript budget.
 *
 * Walks the built dist/ directory, resolves the JS each page actually loads
 * (including the transitive module graph reachable from that page's entry
 * scripts), and gzips the real bytes off disk. Nothing here trusts a
 * build-reported size.
 *
 * Per page: 15 KB gzipped. Whole site: 40 KB gzipped across unique assets.
 */
import { gzipSync } from 'node:zlib';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve, dirname, posix, sep } from 'node:path';

const PER_PAGE_LIMIT = 15 * 1024;
const SITE_LIMIT = 40 * 1024;
const LIGHTBOX_LIMIT = 2 * 1024;
const CONTACT_LIMIT = 2 * 1024;

/*
 * Adding a server endpoint (src/pages/api/contact.ts) puts the adapter in
 * hybrid mode, and the static pages move from dist/ to dist/client/. This gate
 * must follow them: pointed at the wrong root it still finds the HTML, resolves
 * none of the assets those pages reference, and reports a comfortable "0
 * asset(s)" for every page. A budget that passes while measuring nothing is
 * worse than one that fails.
 */
const ROOT = resolve(process.cwd(), 'dist');
const DIST = existsSync(join(ROOT, 'client')) ? join(ROOT, 'client') : ROOT;

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

/** Every src/href a page references, plus anything an inline script imports. */
function referencesIn(html: string): string[] {
  const refs: string[] = [];
  const attr = /<script[^>]*\ssrc=["']([^"']+)["']/gi;
  const modulepreload = /<link[^>]*rel=["'](?:modulepreload|preload)["'][^>]*href=["']([^"']+)["']/gi;
  const hrefFirst = /<link[^>]*href=["']([^"']+)["'][^>]*rel=["'](?:modulepreload|preload)["']/gi;
  const inlineImport = /import\s*\(?\s*["']([^"']+\.js)["']/gi;
  for (const re of [attr, modulepreload, hrefFirst, inlineImport]) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(html)) !== null) {
      const ref = m[1];
      if (ref !== undefined) refs.push(ref);
    }
  }
  return refs;
}

/** Static + dynamic import specifiers inside a built JS module. */
function importsIn(js: string): string[] {
  const out: string[] = [];
  const patterns = [
    /(?:^|[^\w$])(?:import|export)\s*(?:[\s\S]*?)\sfrom\s*["']([^"']+)["']/g,
    /(?:^|[^\w$])import\s*["']([^"']+)["']/g,
    /(?:^|[^\w$])import\s*\(\s*["']([^"']+)["']\s*\)/g,
  ];
  for (const re of patterns) {
    let m: RegExpExecArray | null;
    while ((m = re.exec(js)) !== null) {
      const spec = m[1];
      if (spec !== undefined) out.push(spec);
    }
  }
  return out;
}

/** Resolve a reference to a real file inside dist/, or null if external. */
function toDistFile(ref: string, fromFile: string): string | null {
  if (/^[a-z]+:/i.test(ref) || ref.startsWith('//')) return null;
  const clean = ref.split('?')[0]?.split('#')[0];
  if (clean === undefined || clean === '') return null;
  const path = clean.startsWith('/')
    ? join(DIST, clean)
    : resolve(dirname(fromFile), clean);
  if (!existsSync(path) || !statSync(path).isFile()) return null;
  if (!path.startsWith(DIST)) return null;
  return path;
}

function gzipLen(buf: Buffer): number {
  return gzipSync(buf, { level: 9 }).length;
}

function kb(n: number): string {
  return `${(n / 1024).toFixed(2)} KB`;
}

if (!existsSync(DIST)) {
  console.error('budget: dist/ not found. Run `pnpm build` first.');
  process.exit(1);
}

const allFiles = walk(DIST);
const pages = allFiles.filter((f) => f.endsWith('.html'));
const contactSnapshot = resolve('.astro/server-pages/contact/index.html');
if (existsSync(contactSnapshot)) pages.push(join(DIST, 'contact/index.html'));
else if (existsSync('src/pages/contact.astro')) {
  throw new Error('Contact render missing: run pnpm build before the budget gate.');
}

const siteAssets = new Set<string>();
const siteInline = new Set<string>();
const rows: {
  page: string;
  bytes: number;
  assets: number;
  inline: number;
  assetFiles: Set<string>;
  inlineBodies: string[];
}[] = [];

for (const page of pages) {
  const html = readFileSync(page === join(DIST, 'contact/index.html') && existsSync(contactSnapshot) ? contactSnapshot : page, 'utf8');
  const seen = new Set<string>();
  const queue: { file: string; from: string }[] = referencesIn(html)
    .map((r) => ({ file: r, from: page }));

  while (queue.length > 0) {
    const next = queue.shift();
    if (next === undefined) break;
    const resolved = toDistFile(next.file, next.from);
    if (resolved === null || !resolved.endsWith('.js')) continue;
    if (seen.has(resolved)) continue;
    seen.add(resolved);
    const src = readFileSync(resolved, 'utf8');
    for (const spec of importsIn(src)) queue.push({ file: spec, from: resolved });
  }

  let pageBytes = 0;
  for (const asset of seen) {
    pageBytes += gzipLen(readFileSync(asset));
    siteAssets.add(asset);
  }

  // Inline code contributes to both budgets. Identical bodies shared by
  // several pages count once in the site's unique-code total.
  const inlineBodies = collectInline(html);
  for (const body of inlineBodies) siteInline.add(body);
  const inlineSrc = inlineBodies.join('');
  const inlineGz = inlineSrc.length > 0 ? gzipLen(Buffer.from(inlineSrc, 'utf8')) : 0;
  pageBytes += inlineGz;

  const route = posix.normalize(page.slice(DIST.length).split(sep).join('/'));
  rows.push({ page: route, bytes: pageBytes, assets: seen.size, inline: inlineGz,
    assetFiles: seen, inlineBodies });
}

function collectInline(html: string): string[] {
  const out: string[] = [];
  const re = /<script([^>]*)>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html)) !== null) {
    const attrs = m[1] ?? '';
    const body = m[2] ?? '';
    if (/\ssrc=/i.test(attrs)) continue;
    if (/type=["'](?:application\/(?:ld\+)?json|importmap)["']/i.test(attrs)) continue;
    if (body.trim() !== '') out.push(body);
  }
  return out;
}

let siteBytes = 0;
for (const asset of siteAssets) siteBytes += gzipLen(readFileSync(asset));
if (siteInline.size > 0) siteBytes += gzipLen(Buffer.from([...siteInline].join(''), 'utf8'));

rows.sort((a, b) => b.bytes - a.bytes);

console.log('');
console.log('Client JS budget (gzipped, measured off disk)');
console.log('---------------------------------------------');
for (const row of rows) {
  const flag = row.bytes > PER_PAGE_LIMIT ? 'FAIL' : 'ok  ';
  console.log(
    `  ${flag}  ${kb(row.bytes).padStart(9)}  ${String(row.assets).padStart(2)} asset(s)  ${row.page}`,
  );
}
console.log('---------------------------------------------');
console.log(`  Pages:       ${rows.length}`);
console.log(`  Per page:    ${kb(PER_PAGE_LIMIT)} limit`);
console.log(`  Site total:  ${kb(siteBytes)} / ${kb(SITE_LIMIT)} limit  (${siteAssets.size} unique asset(s) + ${siteInline.size} unique inline script(s))`);
const archiveIndex = rows.find((row) => row.page === '/archive/index.html');
const archiveLocation = rows.find((row) => row.page === '/archive/dallas/index.html');
let lightboxBytes: number | undefined;
if (archiveIndex !== undefined && archiveLocation !== undefined) {
  lightboxBytes = 0;
  for (const asset of archiveLocation.assetFiles) {
    if (!archiveIndex.assetFiles.has(asset)) lightboxBytes += gzipLen(readFileSync(asset));
  }
  const indexInline = new Set(archiveIndex.inlineBodies);
  const locationInline = archiveLocation.inlineBodies.filter((body) => !indexInline.has(body));
  if (locationInline.length > 0) {
    lightboxBytes += gzipLen(Buffer.from(locationInline.join(''), 'utf8'));
  }
  console.log(`  Lightbox:    ${kb(lightboxBytes)} / ${kb(LIGHTBOX_LIMIT)} limit`);
}
const contact = rows.find((row) => row.page === '/contact/index.html');
const baseline = rows.find((row) => row.page === '/projects/index.html');
let contactBytes = 0;
if (contact && baseline) {
  for (const asset of contact.assetFiles) {
    if (!baseline.assetFiles.has(asset)) contactBytes += gzipLen(readFileSync(asset));
  }
  const extra = contact.inlineBodies.filter((body) => !baseline.inlineBodies.includes(body));
  if (extra.length) contactBytes += gzipLen(Buffer.from(extra.join(''), 'utf8'));
  console.log(`  Contact form: ${kb(contactBytes)} / ${kb(CONTACT_LIMIT)} limit`);
}
console.log('');

const overPages = rows.filter((r) => r.bytes > PER_PAGE_LIMIT);
let failed = contactBytes > CONTACT_LIMIT;
if (failed) console.error('budget: contact form exceeds its 2 KB limit.');

for (const row of overPages) {
  console.error(
    `budget: ${row.page} ships ${kb(row.bytes)} of gzipped client JS, over the ${kb(PER_PAGE_LIMIT)} per-page limit by ${kb(row.bytes - PER_PAGE_LIMIT)}.`,
  );
  failed = true;
}

if (siteBytes > SITE_LIMIT) {
  console.error(
    `budget: site total ${kb(siteBytes)} of gzipped client JS, over the ${kb(SITE_LIMIT)} limit by ${kb(siteBytes - SITE_LIMIT)}.`,
  );
  failed = true;
}

if (lightboxBytes !== undefined && lightboxBytes > LIGHTBOX_LIMIT) {
  console.error(
    `budget: archive lightbox ships ${kb(lightboxBytes)} of gzipped client JS, over the ${kb(LIGHTBOX_LIMIT)} limit by ${kb(lightboxBytes - LIGHTBOX_LIMIT)}.`,
  );
  failed = true;
}

process.exit(failed ? 1 : 0);
