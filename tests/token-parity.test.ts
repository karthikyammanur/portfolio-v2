/*
 * Gate 10 -- three-state theme parity for src/styles/tokens.css.
 *
 * The viewer has three theme states, not two:
 *
 *   1. <html data-theme="light">  explicit Paper
 *   2. <html data-theme="dark">   explicit Plate
 *   3. no attribute               prefers-color-scheme decides
 *
 * The failure this test exists to catch: a token whose ONLY definition sits
 * inside a media query or a [data-theme] block. Such a token is undefined in
 * the un-stamped state, so the page renders one register's text on the other
 * register's ground -- an unreadable page that no color-literal lint would
 * notice, because every value involved is a legitimate token.
 *
 * The rule this enforces: bare :root defines EVERY token. The Plate blocks may
 * only redefine names that bare :root already established.
 *
 * Deliberately a text parse rather than a CSS parse. It has no dependency, it
 * cannot be fooled by a value, and the invariant it checks is structural.
 */

import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const TOKENS = join(process.cwd(), 'src', 'styles', 'tokens.css');
const css = readFileSync(TOKENS, 'utf8');

/**
 * Returns the body of the block whose header starts at `from`, by matching
 * braces from the first `{` at or after it. Comments in this file never
 * contain braces, so a plain depth count is sufficient and stays dependency
 * free.
 */
function blockAt(source: string, from: number): string {
  const open = source.indexOf('{', from);
  if (open === -1) throw new Error(`no block opens after index ${from}`);
  let depth = 0;
  for (let i = open; i < source.length; i++) {
    const ch = source[i];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return source.slice(open + 1, i);
    }
  }
  throw new Error(`unbalanced braces starting at index ${open}`);
}

/** Every custom property NAME declared directly in a chunk of CSS. */
function declaredNames(block: string): Set<string> {
  return new Set(Array.from(block.matchAll(/(--[a-z0-9-]+)\s*:/g), (m) => m[1] as string));
}

/**
 * Locate a selector's block. Anchored on a newline so that `:root {` does not
 * accidentally match `:root:not(...)` or `:root[data-theme=...]`.
 */
function findBlock(selector: string): string {
  const at = css.indexOf(`\n${selector}`);
  if (at === -1) throw new Error(`selector not found in tokens.css: ${selector}`);
  return blockAt(css, at);
}

const paper = declaredNames(findBlock(':root {'));

// The media block's body contains the :root:not(...) rule; take the inner one.
const mediaOuter = findBlock('@media (prefers-color-scheme: dark) {');
const plateMedia = declaredNames(blockAt(mediaOuter, mediaOuter.indexOf(':root:not(')));

const plateAttr = declaredNames(findBlock(':root[data-theme="dark"] {'));

describe('tokens.css defines a complete palette in bare :root', () => {
  it('finds all three register blocks', () => {
    expect(paper.size).toBeGreaterThan(0);
    expect(plateMedia.size).toBeGreaterThan(0);
    expect(plateAttr.size).toBeGreaterThan(0);
  });

  it('defines every dark-register token in bare :root too', () => {
    const orphans = [...new Set([...plateMedia, ...plateAttr])]
      .filter((name) => !paper.has(name))
      .sort();

    expect(
      orphans,
      orphans.length === 0
        ? ''
        : `Token(s) defined ONLY in a dark block:\n\n  ${orphans.join('\n  ')}\n\n` +
          'Bare :root must define the complete Paper palette. A token that exists ' +
          'only under a media query or [data-theme] is undefined when no attribute ' +
          'is stamped and the OS is light, which renders one register on the other.',
    ).toEqual([]);
  });

  it('keeps the two dark blocks in step', () => {
    const onlyInMedia = [...plateMedia].filter((n) => !plateAttr.has(n)).sort();
    const onlyInAttr = [...plateAttr].filter((n) => !plateMedia.has(n)).sort();

    expect(
      { onlyInMedia, onlyInAttr },
      'The prefers-color-scheme block and the [data-theme="dark"] block must ' +
        'define the same names, or the toggle and the OS preference produce ' +
        'different Plate registers.',
    ).toEqual({ onlyInMedia: [], onlyInAttr: [] });
  });

  it('does not reintroduce --black', () => {
    // Renamed to --ink: in the Plate register it is the lightest value on the
    // page, and the old name guarantees someone misuses it.
    expect(paper.has('--ink')).toBe(true);
    expect(css).not.toMatch(/--black\s*:/);
  });

  it('keeps the Tailwind bridge on @theme inline', () => {
    // Plain @theme copies values into Tailwind's own :root instead of
    // referencing the live custom property, and utilities stop flipping with
    // the register. Verified against tailwindcss 4.3.3.
    expect(css).toMatch(/@theme\s+inline\s*\{/);
  });
});
