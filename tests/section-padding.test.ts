/**
 * Gate 12 -- section vertical padding lives in exactly one file.
 *
 * This is the most important structural test in the primitive layer.
 *
 * docs/design-addendum.md section 3: "Every band gets its vertical padding from
 * a single shared component, never from a per-page class. There is exactly one
 * place in the codebase where --space-9 and --space-10 are applied as section
 * padding." Its rejection checklist adds: "Section padding is set anywhere other
 * than the single shared band component."
 *
 * Section rhythm breaking is the named failure mode of this design. It does not
 * fail loudly -- a page picks up its own padding, looks fine in isolation, and
 * the rhythm drifts band by band until the site reads as several sites. A grep
 * is the only thing that catches it, because the visual difference at any one
 * call site is too small to notice in review.
 *
 * DETECTION STRATEGY: match the APPLICATION of --space-9/--space-10 as padding,
 * never their DEFINITION. That distinction is what lets this test scan
 * src/styles/tokens.css -- which defines both tokens and maps them into the
 * Tailwind theme -- without a path exclusion. An exclusion is a thing someone
 * can delete later; a regex that cannot match a definition in the first place
 * is not.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative } from 'node:path';

const ROOT = resolve(process.cwd());
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.astro', '.vercel', 'coverage',
  '.lighthouseci', 'test-results', 'playwright-report']);
const EXTENSIONS = ['.astro', '.css', '.ts', '.tsx', '.mts', '.cts', '.js', '.mjs'];

/** The one file permitted to apply section padding. */
const ALLOWED = join('src', 'components', 'primitives', 'Band.astro');

/**
 * Padding properties, longhand and logical. `padding-inline*` is deliberately
 * absent: this gate is about VERTICAL rhythm. A horizontal inset built from a
 * large token is a different decision and not this test's business.
 */
const PADDING_PROPS = [
  'padding',
  'padding-block',
  'padding-block-start',
  'padding-block-end',
  'padding-top',
  'padding-bottom',
].join('|');

const RULES: readonly { readonly label: string; readonly pattern: RegExp }[] = [
  {
    // CSS: a padding property whose value reaches for --space-9 or --space-10.
    // Requires the property, the colon, and the token together, so
    // `--space-9: 96px` (a definition) and `gap: var(--space-9)` (not padding)
    // both fall through.
    label: 'CSS section padding',
    pattern: new RegExp(String.raw`(?:${PADDING_PROPS})\s*:[^;{}]*var\(\s*--space-(?:9|10)\s*\)`, 'gi'),
  },
  {
    // Tailwind: py-9, pt-10, md:pb-9, min-[1200px]:py-10.
    // The trailing (?![\d.]) anchors the token so py-90 and py-10.5 do not match.
    // The leading boundary stops gap-9 and grid-cols-9 matching.
    label: 'Tailwind section padding utility',
    pattern: /(?:^|[\s"'`:])(?:[a-z-]+:|min-\[\d+px\]:)*p(?:y|t|b|bs|be)?-(?:9|10)(?![\d.])/g,
  },
];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (EXTENSIONS.some((ext) => entry.endsWith(ext))) out.push(full);
  }
  return out;
}

interface Hit {
  readonly file: string;
  readonly line: number;
  readonly label: string;
  readonly text: string;
  readonly source: string;
}

function findSectionPadding(): Hit[] {
  const hits: Hit[] = [];
  // Scan src/ only. tests/ necessarily contains these patterns as fixtures and
  // as the strings in this very file.
  for (const file of sourceFiles(join(ROOT, 'src'))) {
    const rel = relative(ROOT, file);
    const lines = readFileSync(file, 'utf8').split(/\r?\n/);
    lines.forEach((line, i) => {
      for (const rule of RULES) {
        rule.pattern.lastIndex = 0;
        const match = rule.pattern.exec(line);
        if (match !== null) {
          hits.push({
            file: rel,
            line: i + 1,
            label: rule.label,
            text: match[0].trim(),
            source: line.trim(),
          });
        }
      }
    });
  }
  return hits;
}

describe('section padding lives in exactly one component', () => {
  it('is applied nowhere but Band.astro', () => {
    const offenders = findSectionPadding().filter((hit) => hit.file !== ALLOWED);

    expect(
      offenders.map((h) => `${h.file}:${h.line}  ${h.label}: ${h.text}\n      ${h.source}`),
      offenders.length === 0
        ? ''
        : 'Section padding (--space-9 / --space-10) applied outside ' +
            `${ALLOWED}:\n\n` +
            offenders
              .map((h) => `${h.file}:${h.line}  ${h.label}: ${h.text}\n      ${h.source}`)
              .join('\n') +
            '\n\ndocs/design-addendum.md section 3: every band takes its vertical padding from ' +
            'the one shared Band component, never from a per-page class. Section rhythm ' +
            'breaking is the named failure mode of this design. Compose <Band> instead, and ' +
            'add a rhythm variant there if the case is genuinely new.',
    ).toEqual([]);
  });

  /**
   * The other half of the gate. Without this, deleting the padding from
   * Band.astro turns the assertion above green -- the test would then be
   * satisfied by a codebase that has no section rhythm at all.
   */
  it('is still actually applied in Band.astro', () => {
    const inBand = findSectionPadding().filter((hit) => hit.file === ALLOWED);
    const appliedTokens = new Set(
      inBand.flatMap((hit) => [...hit.source.matchAll(/--space-(?:9|10)/g)].map((match) => match[0])),
    );

    expect(
      [...appliedTokens].sort(),
      `${ALLOWED} must apply both --space-9 and --space-10 as padding. It is the single ` +
        'source of section rhythm for the whole site; deleting either rhythm must fail this gate.',
    ).toEqual(['--space-10', '--space-9']);
  });
});
