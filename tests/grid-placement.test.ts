/**
 * Gate 11 -- grid placement stays a pure, total function.
 *
 * grid.ts is the one piece of the primitive layer with real logic in it, and
 * every component's layout depends on the custom properties it emits. It is
 * pure and has no DOM, so it unit-tests directly.
 */
import { describe, it, expect } from 'vitest';
import { gridStyle, COLUMNS, BREAKPOINTS, type Span } from '../src/components/primitives/grid.ts';

describe('gridStyle', () => {
  it('returns undefined for an absent span, so the attribute is omitted', () => {
    expect(gridStyle(undefined)).toBeUndefined();
  });

  it('emits all three tiers from base alone', () => {
    expect(gridStyle({ base: [1, 5] })).toBe(
      '--cs:1;--ce:5;--cs-md:1;--ce-md:5;--cs-wide:1;--ce-wide:5',
    );
  });

  it('falls wide back to md, not to base', () => {
    expect(gridStyle({ base: [1, 5], md: [2, 6] })).toBe(
      '--cs:1;--ce:5;--cs-md:2;--ce-md:6;--cs-wide:2;--ce-wide:6',
    );
  });

  it('keeps three distinct tiers when all three are given', () => {
    expect(gridStyle({ base: [1, 5], md: [2, 5], wide: [2, 6] })).toBe(
      '--cs:1;--ce:5;--cs-md:2;--ce-md:5;--cs-wide:2;--ce-wide:6',
    );
  });

  it('carries -1 through as the last line', () => {
    expect(gridStyle({ base: [3, -1], wide: [12, -1] })).toBe(
      '--cs:3;--ce:-1;--cs-md:3;--ce-md:-1;--cs-wide:12;--ce-wide:-1',
    );
  });

  /**
   * The IndexRow placements from the plan, at all three widths. If these three
   * strings change, the index layout changed, and that is a design decision
   * rather than a refactor.
   */
  it('produces the IndexRow title placement', () => {
    const title: Span = { base: [1, 4], md: [2, 5], wide: [2, 6] };
    expect(gridStyle(title)).toBe(
      '--cs:1;--ce:4;--cs-md:2;--ce-md:5;--cs-wide:2;--ce-wide:6',
    );
  });

  it.each([
    ['zero start', { base: [0, 4] }],
    ['fractional line', { base: [1, 2.5] }],
    ['end of zero', { base: [1, 0] }],
    ['NaN', { base: [Number.NaN, 4] }],
    ['bad md tier', { base: [1, 4], md: [0, 4] }],
    ['bad wide tier', { base: [1, 4], wide: [1, -2] }],
  ])('throws on %s rather than collapsing the element silently', (_label, span) => {
    expect(() => gridStyle(span as unknown as Span)).toThrow(/must be two integers/);
  });

  it('names the offending tier in the error', () => {
    expect(() => gridStyle({ base: [1, 4], md: [0, 4] } as unknown as Span)).toThrow(/span\.md/);
  });
});

describe('grid constants', () => {
  it('matches design-system.md section 4', () => {
    expect(COLUMNS).toEqual({ base: 4, md: 8, wide: 12 });
    expect(BREAKPOINTS).toEqual({ md: 768, wide: 1200 });
  });
});
