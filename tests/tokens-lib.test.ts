/*
 * The contrast table, asserted against the numbers the design docs already
 * publish.
 *
 * docs/design-addendum.md section 1 states five measured ratios per register,
 * and CLAUDE.md states a sixth (cobalt on the Plate ground, the AA failure that
 * forced the accent to shift to ember). Those are prose today: a claim nobody
 * has ever executed. This turns them into assertions.
 *
 * That makes this test worth more than the styleguide page it supports. The
 * page PRINTS a contrast table; this proves the table is right. If the hex
 * parse or the luminance curve is wrong, the page still renders -- it just
 * renders confident wrong numbers, which is worse than no numbers. It fails
 * here instead.
 */
import { describe, expect, it } from 'vitest';
import {
  aaVerdict,
  contrast,
  formatRatio,
  readColorTokens,
  readFallbackFontStack,
  readSpacingTokens,
  readTypeTokens,
  type ColorToken,
  type Register,
} from '../src/lib/tokens.ts';

const tokens = readColorTokens();

it('derives the fallback font stack without the webfont', () => {
  expect(readFallbackFontStack()).toMatch(/^"Archivo Fallback", /);
  expect(readFallbackFontStack()).not.toContain('"Archivo",');
});

function token(name: string): ColorToken {
  const found = tokens.find((t) => t.name === name);
  if (found === undefined) throw new Error(`no such token in tokens.css: --${name}`);
  return found;
}

/** A token's ratio against the ground (--paper) of the given register. */
function againstGround(name: string, register: Register): string {
  const subject = token(name)[register];
  const ground = token('paper')[register];
  return formatRatio(contrast(subject.rgb, ground.rgb));
}

describe('the token parse', () => {
  it('finds every color token and no non-color token', () => {
    const names = tokens.map((t) => t.name).sort();
    expect(names).toEqual([
      'accent',
      'artifact-a',
      'artifact-b',
      'gray-100',
      'gray-300',
      'gray-500',
      'gray-700',
      'ink',
      'paper',
      'white',
    ]);
  });

  it('separates register-dependent tokens from invariant ones', () => {
    const invariant = tokens
      .filter((t) => !t.registerDependent)
      .map((t) => t.name)
      .sort();
    // The chromatic aberration pair is identical in both registers by design:
    // it is an interaction artifact, not part of either palette.
    expect(invariant).toEqual(['artifact-a', 'artifact-b']);
  });

  it('reassembles six-digit lowercase hex for every value', () => {
    for (const t of tokens) {
      for (const value of [t.paper, t.plate]) {
        expect(value.hex, `--${t.name}`).toMatch(/^#[0-9a-f]{6}$/);
        expect(value.rgb).toHaveLength(3);
        for (const channel of value.rgb) {
          expect(Number.isInteger(channel)).toBe(true);
          expect(channel).toBeGreaterThanOrEqual(0);
          expect(channel).toBeLessThanOrEqual(255);
        }
      }
    }
  });

  it('reads the ten-step spacing scale and the type scale', () => {
    expect(readSpacingTokens().map((t) => t.name)).toEqual([
      'space-1',
      'space-2',
      'space-3',
      'space-4',
      'space-5',
      'space-6',
      'space-7',
      'space-8',
      'space-9',
      'space-10',
    ]);

    const type = readTypeTokens().map((t) => t.name);
    for (const step of ['hero', 'section-title', 'row-title', 'body', 'meta']) {
      expect(type, `type scale is missing a size for ${step}`).toContain(`text-${step}`);
      expect(type, `type scale is missing leading for ${step}`).toContain(`leading-${step}`);
      expect(type, `type scale is missing tracking for ${step}`).toContain(`tracking-${step}`);
    }
    expect(type).toContain('measure-body');
    expect(type).toContain('weight-display');
    expect(type).toContain('weight-body');
  });
});

describe('the contrast math reproduces the published ratios', () => {
  /*
   * docs/design-addendum.md section 1, "Verified contrast, both registers".
   * Every number here is quoted from that table, not computed and then written
   * down -- that is what makes this a check and not a tautology.
   */
  const published: readonly { role: string; token: string; paper: string; plate: string }[] = [
    { role: 'Body copy on ground', token: 'gray-700', paper: '10.16', plate: '11.41' },
    { role: 'Headings on ground', token: 'ink', paper: '18.18', plate: '16.08' },
    { role: 'Metadata on ground', token: 'gray-500', paper: '4.76', plate: '5.41' },
    { role: 'Accent on ground', token: 'accent', paper: '4.56', plate: '6.99' },
    /*
     * 1.77 on Paper, not the 1.70 the addendum printed before Phase 1 review --
     * that was the Plate value duplicated into the Paper column. The doc now
     * agrees. The conclusion is unchanged either way: the rule color fails as
     * text in both registers, correctly and intentionally.
     */
    { role: 'Rule color on ground', token: 'gray-300', paper: '1.77', plate: '1.70' },
  ];

  for (const row of published) {
    it(`${row.role} (--${row.token})`, () => {
      expect(againstGround(row.token, 'paper'), 'Paper').toBe(row.paper);
      expect(againstGround(row.token, 'plate'), 'Plate').toBe(row.plate);
    });
  }

  it('reproduces the 3.87 that forced cobalt off the Plate register', () => {
    /*
     * CLAUDE.md: "Cobalt fails AA on the dark ground (measures 3.87). The dark
     * accent is ember (6.99). Load-bearing, not stylistic."
     *
     * This is the one cross-register measurement in the suite: the LIGHT
     * register's accent against the DARK register's ground. Nothing renders
     * that combination -- it is the counterfactual the decision rests on, and
     * it is the reason this project has two accents instead of one.
     */
    const cobalt = token('accent').paper;
    const plateGround = token('paper').plate;
    expect(formatRatio(contrast(cobalt.rgb, plateGround.rgb))).toBe('3.87');
  });

  it('is symmetric and bounded', () => {
    const ink = token('ink').paper.rgb;
    const paper = token('paper').paper.rgb;
    expect(contrast(ink, paper)).toBeCloseTo(contrast(paper, ink), 10);
    expect(contrast(ink, ink)).toBeCloseTo(1, 10);
    expect(contrast(ink, paper)).toBeLessThanOrEqual(21);
  });
});

describe('the AA verdicts the styleguide will print', () => {
  it('passes --gray-500 on Paper as normal text', () => {
    /*
     * THIS ASSERTION IS THE REASON THE METADATA TOKEN WAS DARKENED.
     *
     * The original value measured 4.00 and failed. The colophon publishes
     * this site's real Lighthouse accessibility score, so suppressing the axe
     * rule to reach 100 would have made a published number a lie. The token was
     * darkened instead. If this ever goes red again, the fix is a darker token
     * -- never an exception in the axe run.
     *
     * Asserted at normal-text strictness (4.5) on purpose, even though Meta
     * renders at 10px. Leaning on the large-text allowance is how the 4.00 got
     * justified for as long as it did.
     */
    const ratio = contrast(token('gray-500').paper.rgb, token('paper').paper.rgb);
    expect(formatRatio(ratio)).toBe('4.76');
    expect(aaVerdict(ratio)).toBe('pass');
  });

  it('fails --gray-300 as text in both registers', () => {
    // 1.70. It is a rule color, and the docs forbid it as a text color. The
    // prohibition now has a number behind it.
    for (const register of ['paper', 'plate'] as const) {
      const ratio = contrast(token('gray-300')[register].rgb, token('paper')[register].rgb);
      expect(aaVerdict(ratio), register).toBe('fail');
      expect(aaVerdict(ratio, true), register).toBe('fail');
    }
  });

  it('passes body copy, headings, and both accents', () => {
    for (const name of ['gray-500', 'gray-700', 'ink', 'accent']) {
      for (const register of ['paper', 'plate'] as const) {
        const ratio = contrast(token(name)[register].rgb, token('paper')[register].rgb);
        expect(aaVerdict(ratio), `--${name} on ${register}`).toBe('pass');
      }
    }
  });
});
