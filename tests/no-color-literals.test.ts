/**
 * Gate 3, companion half -- no color literals outside src/styles/tokens.css.
 *
 * Stylelint covers .css. It does not see colors inside .astro files: inline
 * style attributes, <style> blocks in components, and Tailwind arbitrary
 * values like bg-[#f2f2f0] are all invisible to it. This catches those, plus
 * anything in .ts.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';

const ROOT = resolve(process.cwd());
const EXEMPT = join('src', 'styles', 'tokens.css');
const SKIP_DIRS = new Set(['node_modules', 'dist', '.git', '.astro', '.vercel', 'coverage',
  '.lighthouseci', 'test-results', 'playwright-report']);

/**
 * Claude Design handoff. Vendored reference output, never shipped. Skipped by
 * path, not by directory name, so a future component directory called
 * "mockup" is still gated.
 */
const SKIP_PATHS = [join('docs', 'reference', 'mockup')];
const EXTENSIONS = ['.astro', '.ts', '.tsx', '.mts', '.cts', '.js', '.mjs', '.svg'];

/**
 * CSS named colors. `transparent`, `currentColor`, `inherit`, and the
 * system/forced-colors keywords are not colors in the sense this gate cares
 * about -- they carry no value of their own -- so they are not listed.
 */
const NAMED_COLORS = [
  'aliceblue', 'antiquewhite', 'aqua', 'aquamarine', 'azure', 'beige', 'bisque', 'black',
  'blanchedalmond', 'blue', 'blueviolet', 'brown', 'burlywood', 'cadetblue', 'chartreuse',
  'chocolate', 'coral', 'cornflowerblue', 'cornsilk', 'crimson', 'cyan', 'darkblue', 'darkcyan',
  'darkgoldenrod', 'darkgray', 'darkgreen', 'darkgrey', 'darkkhaki', 'darkmagenta',
  'darkolivegreen', 'darkorange', 'darkorchid', 'darkred', 'darksalmon', 'darkseagreen',
  'darkslateblue', 'darkslategray', 'darkslategrey', 'darkturquoise', 'darkviolet', 'deeppink',
  'deepskyblue', 'dimgray', 'dimgrey', 'dodgerblue', 'firebrick', 'floralwhite', 'forestgreen',
  'fuchsia', 'gainsboro', 'ghostwhite', 'gold', 'goldenrod', 'gray', 'green', 'greenyellow',
  'grey', 'honeydew', 'hotpink', 'indianred', 'indigo', 'ivory', 'khaki', 'lavender',
  'lavenderblush', 'lawngreen', 'lemonchiffon', 'lightblue', 'lightcoral', 'lightcyan',
  'lightgoldenrodyellow', 'lightgray', 'lightgreen', 'lightgrey', 'lightpink', 'lightsalmon',
  'lightseagreen', 'lightskyblue', 'lightslategray', 'lightslategrey', 'lightsteelblue',
  'lightyellow', 'lime', 'limegreen', 'linen', 'magenta', 'maroon', 'mediumaquamarine',
  'mediumblue', 'mediumorchid', 'mediumpurple', 'mediumseagreen', 'mediumslateblue',
  'mediumspringgreen', 'mediumturquoise', 'mediumvioletred', 'midnightblue', 'mintcream',
  'mistyrose', 'moccasin', 'navajowhite', 'navy', 'oldlace', 'olive', 'olivedrab', 'orange',
  'orangered', 'orchid', 'palegoldenrod', 'palegreen', 'paleturquoise', 'palevioletred',
  'papayawhip', 'peachpuff', 'peru', 'pink', 'plum', 'powderblue', 'purple', 'rebeccapurple',
  'red', 'rosybrown', 'royalblue', 'saddlebrown', 'salmon', 'sandybrown', 'seagreen', 'seashell',
  'sienna', 'silver', 'skyblue', 'slateblue', 'slategray', 'slategrey', 'snow', 'springgreen',
  'steelblue', 'tan', 'teal', 'thistle', 'tomato', 'turquoise', 'violet', 'wheat', 'white',
  'whitesmoke', 'yellow', 'yellowgreen',
];

interface Rule {
  readonly label: string;
  readonly pattern: RegExp;
}

const RULES: readonly Rule[] = [
  { label: 'hex color', pattern: /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/g },
  { label: 'rgb()/rgba()', pattern: /\brgba?\s*\(/gi },
  { label: 'hsl()/hsla()', pattern: /\bhsla?\s*\(/gi },
  {
    label: 'CSS named color',
    // Only where a color can actually appear: a CSS value, a Tailwind color
    // utility, or an arbitrary value. A bare word like "white" in prose is not
    // a color literal.
    pattern: new RegExp(
      String.raw`(?:` +
        String.raw`(?:color|background|background-color|border-color|fill|stroke|outline-color|` +
        String.raw`text-decoration-color|caret-color|accent-color|box-shadow|text-shadow)\s*:\s*[^;{}"']*?` +
        String.raw`|(?:bg|text|border|fill|stroke|ring|shadow|outline|decoration|caret|accent|from|via|to)-` +
        String.raw`|\[` +
      String.raw`)\b(${NAMED_COLORS.join('|')})\b`,
      'gi',
    ),
  },
];

function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    if (SKIP_DIRS.has(entry)) continue;
    const full = join(dir, entry);
    if (SKIP_PATHS.some((skip) => relative(ROOT, full) === skip)) continue;
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (EXTENSIONS.some((ext) => entry.endsWith(ext))) out.push(full);
  }
  return out;
}

/**
 * This test file necessarily contains the names of every color it bans, and
 * the deliberate-failure fixtures are not source. Exclude both by path.
 */
function isSelfOrFixture(rel: string): boolean {
  const parts = rel.split(sep);
  return rel === join('tests', 'no-color-literals.test.ts') || parts.includes('fixtures');
}

describe('no color literals outside src/styles/tokens.css', () => {
  it('finds no hex, rgb(), hsl(), or named color in .astro or .ts sources', () => {
    const violations: string[] = [];

    for (const file of sourceFiles(ROOT)) {
      const rel = relative(ROOT, file);
      // Approved static icon source; its palette is checked against tokens separately.
      if (rel === EXEMPT || rel === join('public', 'favicon.svg') || isSelfOrFixture(rel)) continue;

      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        for (const rule of RULES) {
          rule.pattern.lastIndex = 0;
          const match = rule.pattern.exec(line);
          if (match !== null) {
            violations.push(
              `${rel}:${i + 1}  ${rule.label}: ${match[0].trim()}\n      ${line.trim()}`,
            );
          }
        }
      });
    }

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Color literal(s) found outside src/styles/tokens.css:\n\n${violations.join('\n')}\n\n` +
            'src/styles/tokens.css is the only file permitted to contain a color. Everything ' +
            'else consumes color through a custom property defined there. This includes ' +
            'Tailwind arbitrary values -- write bg-[--color-paper], never bg-[#f2f2f0].',
    ).toEqual([]);
  });
});
