/*
 * Gate -- a Container inside a Container spans its parent, and does not
 * collapse into one column of it.
 *
 * THE FAILURE THIS EXISTS TO PREVENT. Without the nesting rule, an inner
 * container becomes a grid ITEM in the outer grid: it lands in column 1 of 12,
 * then re-divides that ~110px sliver into twelve more columns. Every row inside
 * renders roughly 13px wide, as a vertical stack of one character per line.
 *
 * Nothing throws. Nothing logs. The page builds, the tests pass, and the damage
 * looks like a bug in whichever component is inside -- so the search starts in
 * the wrong file. It cost a debugging pass in Phase 1 on the styleguide's index
 * list, and the shape that triggered it is exactly what Phase 2 wants on /work
 * and /hackathons: a <Container as="ol"> of IndexRow, where every row already
 * renders its own Container.
 *
 * Rather than forbid the nesting, Container makes it correct. A caller writing
 * a full-width list of full-width rows gets exactly that. This test pins the
 * two declarations that produce it.
 *
 * A note on why this is a source assertion rather than a rendered measurement:
 * the layout consequence only exists in a browser, and the browser-side proof
 * lives in tests/e2e-styleguide/styleguide.spec.ts, which measures the real
 * nested list on the styleguide and asserts the rows are full width. This file
 * is the cheap half -- it fails in milliseconds if the CSS is deleted, without
 * needing a dev server, and it names the reason.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const CONTAINER = join(process.cwd(), 'src', 'components', 'primitives', 'Container.astro');
const source = readFileSync(CONTAINER, 'utf8');

describe('Container survives being nested', () => {
  it('marks every container with the attribute the nesting rule keys on', () => {
    expect(
      source,
      'Container must render data-container. The nesting rule selects on it rather than on ' +
        '.container so a caller passing their own class named "container" cannot accidentally ' +
        'trigger or suppress it.',
    ).toMatch(/<Tag[^>]*data-container/);
  });

  it('gives a nested container full width and the full column span', () => {
    /*
     * Both declarations are load-bearing and they fix different halves:
     *
     *   grid-column: 1 / -1  stops the inner container occupying a single
     *                        column of the outer grid. This is the 13px bug.
     *   width: 100%          drops the outer min(100% - --space-6, 1440px)
     *                        inset, which would otherwise apply a second time
     *                        and inset the inner list from an already-inset
     *                        parent.
     */
    const rule = /:global\(\[data-container\]\)\s+\.container\s*\{([^}]*)\}/.exec(source);

    expect(
      rule,
      'The nested-container rule is missing from Container.astro. Without it, a Container ' +
        'inside a Container collapses to roughly 13px and every row inside renders as a ' +
        'vertical stack of single characters -- silently, with no error anywhere.',
    ).not.toBeNull();

    const body = rule?.[1] ?? '';
    expect(body, 'a nested container must span every column of its parent').toMatch(
      /grid-column:\s*1\s*\/\s*-1/,
    );
    expect(body, 'a nested container must not re-apply the outer width inset').toMatch(
      /width:\s*100%/,
    );
  });

  it('scopes the rule globally, because the two containers are separate instances', () => {
    /*
     * Astro scopes a component's styles to the elements that component renders.
     * The outer and inner containers are two separate instances of Container,
     * so a plain descendant selector never matches across them -- the rule
     * would compile, ship, and do nothing at all. :global is what makes it
     * apply. Deleting the keyword is the silent way to reintroduce the bug.
     */
    expect(source).toContain(':global([data-container]) .container');
  });
});
