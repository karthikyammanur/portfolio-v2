/**
 * The token table, read from src/styles/tokens.css at BUILD TIME.
 *
 * WHY THIS FILE EXISTS, AND WHY IT PARSES CSS RATHER THAN LISTING VALUES:
 *
 * The styleguide has to print each token's hex and its measured contrast ratio.
 * A hex literal in a .astro or .ts file is a hard failure --
 * tests/no-color-literals.test.ts bans it everywhere but tokens.css, and that
 * gate is the whole reason color stays in one file. So the values are read out
 * of tokens.css instead of transcribed, which means:
 *
 *   1. No hex literal appears in this file. The gate's pattern is
 *      /#(?:[0-9a-fA-F]{3,4}|[0-9a-fA-F]{6}|[0-9a-fA-F]{8})\b/ -- the `#` must
 *      be followed by an actual hex DIGIT. `#` followed by `[` (a regex class)
 *      or by `$` (a template hole) does not match. Both forms appear below and
 *      both are clean. Do not "simplify" either into a literal.
 *   2. The table cannot drift. A hand-maintained copy of the palette is wrong
 *      the first time someone edits tokens.css and forgets the styleguide. A
 *      derived one is wrong never.
 *   3. No client JavaScript. Reading the values with getComputedStyle in the
 *      browser would be a fifth script on a site that has an architectural
 *      position against a fifth script -- and it would be self-defeating, since
 *      a computed value can never disagree with the CSS it came from and so
 *      cannot catch a token that failed to resolve.
 *
 * It lives in src/lib/ rather than scripts/ for the same reason src/lib/image.ts
 * does: it is imported from page frontmatter and runs during the build, so it
 * needs to be inside tsconfig's include and covered by `astro check`. scripts/
 * is for things package.json invokes as standalone binaries.
 *
 * The parse is a text parse, deliberately, matching tests/token-parity.test.ts.
 * No dependency, and the structure it reads (bare :root defines everything, the
 * dark blocks redefine a subset) is already asserted by that gate.
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

/** Paper is the light register, Plate the dark one. */
export type Register = 'paper' | 'plate';

export type Rgb = readonly [number, number, number];

export interface TokenValue {
  /** Six-digit lowercase, reassembled from the channels. Never a literal. */
  readonly hex: string;
  readonly rgb: Rgb;
}

export interface ColorToken {
  /** Bare name, e.g. `gray-500`. */
  readonly name: string;
  /** Custom property name, e.g. `--gray-500`. */
  readonly custom: string;
  readonly paper: TokenValue;
  readonly plate: TokenValue;
  /** False for the artifact colors, which are identical in both registers. */
  readonly registerDependent: boolean;
}

/** A numeric token that is not a color: the spacing scale and the type scale. */
export interface ScaleToken {
  readonly name: string;
  readonly custom: string;
  readonly value: string;
}

const TOKENS_PATH = join(process.cwd(), 'src', 'styles', 'tokens.css');

/**
 * Matches a hex color VALUE in the CSS being read. Note the `#` here is
 * followed by `(`, so this line contains no hex literal and the color gate does
 * not match it. See the header.
 */
const HEX_VALUE = /^#([0-9a-fA-F]{3,8})$/;

function source(): string {
  return readFileSync(TOKENS_PATH, 'utf8');
}

/**
 * The body of the block opening at or after `from`, by brace depth. Lifted from
 * tests/token-parity.test.ts, which documents why a depth count is sufficient
 * here: no comment in tokens.css contains a brace.
 */
function blockAt(css: string, from: number): string {
  const open = css.indexOf('{', from);
  if (open === -1) throw new Error(`tokens.css: no block opens after index ${from}`);
  let depth = 0;
  for (let i = open; i < css.length; i++) {
    const ch = css[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return css.slice(open + 1, i);
    }
  }
  throw new Error(`tokens.css: unbalanced braces starting at index ${open}`);
}

/**
 * Locate a selector's block. Anchored on a newline so `:root {` cannot match
 * `:root:not(...)` or `:root[data-theme=...]`.
 */
function findBlock(css: string, selector: string): string {
  const at = css.indexOf(`\n${selector}`);
  if (at === -1) throw new Error(`tokens.css: selector not found: ${selector}`);
  return blockAt(css, at);
}

/**
 * Every custom property declared directly in a block, as name -> raw value.
 * The value stops at the first semicolon, so multi-line values (the noise data
 * URI, the font stacks) come through whole.
 */
function declarations(block: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const match of block.matchAll(/(--[a-z0-9-]+)\s*:\s*([^;]+);/g)) {
    const name = match[1];
    const value = match[2];
    if (name === undefined || value === undefined) continue;
    out.set(name, value.trim().replace(/\s+/g, ' '));
  }
  return out;
}

/**
 * Expand CSS hex shorthand to six channels and drop any alpha.
 *
 * tokens.css uses six-digit forms throughout today. This handles 3- and 4-digit
 * anyway, because a parser that silently mis-reads a shorthand as black is a
 * landmine that only goes off once someone shortens a value.
 */
function parseHex(raw: string): Rgb | null {
  const match = HEX_VALUE.exec(raw.trim());
  if (match === null) return null;
  const digits = match[1];
  if (digits === undefined) return null;

  let full: string;
  if (digits.length === 3 || digits.length === 4) {
    full = digits
      .slice(0, 3)
      .split('')
      .map((d) => `${d}${d}`)
      .join('');
  } else if (digits.length === 6 || digits.length === 8) {
    full = digits.slice(0, 6);
  } else {
    // Five or seven digits is not a valid CSS hex color.
    return null;
  }

  const channels: number[] = [];
  for (let i = 0; i < 6; i += 2) {
    channels.push(Number.parseInt(full.slice(i, i + 2), 16));
  }
  const [r, g, b] = channels;
  if (r === undefined || g === undefined || b === undefined) return null;
  return [r, g, b];
}

/** Reassemble a display hex from channels. `#` here precedes `$`, not a digit. */
function toHex(rgb: Rgb): string {
  return `#${rgb.map((c) => c.toString(16).padStart(2, '0')).join('')}`;
}

function toValue(rgb: Rgb): TokenValue {
  return { hex: toHex(rgb), rgb };
}

/**
 * Every color token, with both registers resolved.
 *
 * Paper comes from bare `:root`, which token-parity.test.ts already guarantees
 * is the complete palette. Plate overlays `:root[data-theme="dark"]` -- the
 * explicit block rather than the media-query one, because they are asserted
 * identical and the explicit block is the one the screenshot harness drives.
 * A token the dark block does not redefine keeps its Paper value in both.
 */
export function readColorTokens(): readonly ColorToken[] {
  const css = source();
  const paper = declarations(findBlock(css, ':root {'));
  const plate = declarations(findBlock(css, ':root[data-theme="dark"] {'));

  const tokens: ColorToken[] = [];
  for (const [custom, rawPaper] of paper) {
    const paperRgb = parseHex(rawPaper);
    if (paperRgb === null) continue;

    const rawPlate = plate.get(custom);
    const plateRgb = rawPlate === undefined ? null : parseHex(rawPlate);

    tokens.push({
      name: custom.slice(2),
      custom,
      paper: toValue(paperRgb),
      plate: toValue(plateRgb ?? paperRgb),
      registerDependent: plateRgb !== null,
    });
  }
  return tokens;
}

/** The spacing scale, in declaration order. */
export function readSpacingTokens(): readonly ScaleToken[] {
  return readScale(/^--space-\d+$/);
}

/**
 * The type scale: size, leading, and tracking for each step, plus the measure
 * and the two weights.
 */
export function readTypeTokens(): readonly ScaleToken[] {
  return readScale(/^--(?:text|leading|tracking|measure|weight)-[a-z-]+$/);
}

/** --font-grotesque without its webfont: what the page is set in until Archivo loads. */
export function readFallbackFontStack(): string {
  const stack = declarations(findBlock(source(), ':root {')).get('--font-grotesque');
  const [webfont, ...fallbacks] = (stack ?? '').split(',').map((family) => family.trim());
  if (webfont !== '"Archivo"' || fallbacks.length === 0) {
    throw new Error('tokens.css: --font-grotesque must be Archivo followed by its fallbacks.');
  }
  return fallbacks.join(', ');
}

function readScale(pattern: RegExp): readonly ScaleToken[] {
  const paper = declarations(findBlock(source(), ':root {'));
  const out: ScaleToken[] = [];
  for (const [custom, value] of paper) {
    if (!pattern.test(custom)) continue;
    out.push({ name: custom.slice(2), custom, value });
  }
  return out;
}

/**
 * WCAG 2.x relative luminance. The piecewise curve linearizes each sRGB
 * channel before the weighted sum; using the raw channel values instead is the
 * classic wrong implementation and overstates contrast on mid greys.
 */
export function relativeLuminance(rgb: Rgb): number {
  const [r, g, b] = rgb.map((channel) => {
    const srgb = channel / 255;
    return srgb <= 0.04045 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
  }) as unknown as Rgb;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.x contrast ratio, 1 to 21. Order of arguments does not matter. */
export function contrast(a: Rgb, b: Rgb): number {
  const la = relativeLuminance(a);
  const lb = relativeLuminance(b);
  const lighter = Math.max(la, lb);
  const darker = Math.min(la, lb);
  return (lighter + 0.05) / (darker + 0.05);
}

/** Two decimals, the precision docs/design-addendum.md states its ratios to. */
export function formatRatio(ratio: number): string {
  return ratio.toFixed(2);
}

/**
 * AA verdict for a ratio at a given size class.
 *
 * `large` is WCAG's 18.66px-bold / 24px threshold, and NOTHING on this site
 * qualifies except display type -- metadata is 10px. --gray-500 on --paper
 * measures 4.00 and therefore fails AA as normal text. That is a real,
 * documented exception (design-system.md section 2 permits it only for 10-12px
 * uppercase metadata that is paired with a darker element carrying the same
 * meaning), so this reports the failure rather than excusing it.
 */
export function aaVerdict(ratio: number, large = false): 'pass' | 'fail' {
  return ratio >= (large ? 3 : 4.5) ? 'pass' : 'fail';
}
