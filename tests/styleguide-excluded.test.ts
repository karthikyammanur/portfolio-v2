/*
 * Gate -- the styleguide never reaches dist/.
 *
 * The styleguide renders every primitive at every size, so it is the largest
 * page in the repository and the only one that is not part of the site. If it
 * were built, two things would silently absorb it: scripts/budget.ts globs
 * every .html under dist/ and would charge its client JS against the site
 * total, and lighthouserc.json audits staticDistDir and would score a page no
 * visitor can reach. Both failures look like a regression in the real site.
 *
 * The real guarantee is structural, not this test. src/pages-dev/ is outside
 * Astro's file router, and the `styleguide-dev-only` integration in
 * astro.config.mjs injects the route only when the command is `dev` -- so on a
 * build there is no route to emit, and no cleanup step that can fail. This
 * gate is the belt to that mechanism's braces: it fails loudly if someone moves
 * the page back into src/pages/, drops the command guard, or renames things
 * such that the injection starts applying to builds.
 *
 * `pnpm verify` builds BEFORE testing, so this gate inspects fresh output in
 * both local and CI runs. A standalone `pnpm test` may have no dist/ locally;
 * that case warns instead of pretending it inspected a rendered artifact.
 */
import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, sep } from 'node:path';

const ROOT = resolve(process.cwd());
const DIST = join(ROOT, 'dist');

/**
 * The page renders this marker as a data attribute. It must never appear in a
 * build artifact.
 *
 * A data attribute rather than a <meta>: Base.astro has one unnamed slot inside
 * <body> and no head slot, so a slot="head" element is dropped without warning
 * and this half of the gate would then assert the absence of something that was
 * never emitted in the first place.
 */
const MARKER = 'x-styleguide';

const SOURCE = join('src', 'pages-dev', 'styleguide.astro');
const ROUTED = join('src', 'pages', 'styleguide.astro');

/** True in CI, where `pnpm build` has always run before the assertions. */
const inCI = process.env['CI'] !== undefined && process.env['CI'] !== '';

function walk(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...walk(full));
    else out.push(full);
  }
  return out;
}

describe('the styleguide is absent from the production build', () => {
  /*
   * Guard the guard. Without these two, the whole file passes trivially the
   * moment someone deletes the styleguide -- and, worse, it would keep passing
   * while someone moved the page back into the router, because a routed page
   * that has not been built yet also leaves dist/ clean.
   */
  it('keeps the page source outside the file router', () => {
    expect(
      existsSync(join(ROOT, SOURCE)),
      `${SOURCE} is missing. If the styleguide was intentionally removed, delete this gate ` +
        'with it rather than leaving an assertion that proves nothing.',
    ).toBe(true);

    expect(
      existsSync(join(ROOT, ROUTED)),
      `${ROUTED} exists. Anything under src/pages/ is routed by Astro and WILL be emitted into ` +
        `dist/ on the next build. The styleguide belongs in ${SOURCE}, reached through the ` +
        'injectRoute call in astro.config.mjs that is guarded on the dev command.',
    ).toBe(false);
  });

  it('injects the route only under the dev command', () => {
    // Cheap textual check on the guard itself, so that deleting the condition
    // fails here rather than silently at the next release build.
    const config = readFileSync(join(ROOT, 'astro.config.mjs'), 'utf8');
    expect(config).toContain('src/pages-dev/styleguide.astro');
    expect(
      config,
      'The injectRoute call in astro.config.mjs must stay guarded on the command. Without ' +
        "`if (command !== 'dev') return;` the styleguide is emitted into every build.",
    ).toMatch(/command\s*!==\s*'dev'/);
  });

  /*
   * The shell fixtures are the same mechanism as the styleguide: src/pages-dev/
   * is outside the file router, and astro.shell.config.mjs injects the routes
   * that do not yet have production pages only for the shell build. This assertion used to live in
   * tests/e2e-shell/shell.spec.ts, which reads .astro/shell-dist and has no
   * business reading dist/ -- it passed there only because `pnpm verify` happens
   * to build first. It belongs in the gate that already owns dist/.
   */
  it('emits no shell fixture route into dist/', () => {
    if (!existsSync(DIST)) {
      if (inCI) {
        throw new Error(
          'dist/ not found in CI. This gate is meaningless without a build -- run `pnpm build` ' +
            'before `pnpm test`, or this assertion proves nothing.',
        );
      }
      console.warn(
        'styleguide-excluded: dist/ not found, skipping. Run `pnpm build` first for a real check.',
      );
      return;
    }

    const leaked = walk(DIST).filter((file) => file.endsWith('.html'))
      .filter((file) => readFileSync(file, 'utf8').includes('data-shell-fixture'))
      .map((file) => relative(DIST, file).split(sep).join('/'));
    expect(
      leaked,
      'A shell fixture marker was emitted into dist/. src/pages-dev/shell.astro is a ' +
        'development instrument: it must be built only by astro.shell.config.mjs, never ' +
        'into the production output.',
    ).toEqual([]);
  });
  it('emits no styleguide route into dist/', () => {
    if (!existsSync(DIST)) {
      if (inCI) {
        throw new Error(
          'dist/ not found in CI. This gate is meaningless without a build -- run `pnpm build` ' +
            'before `pnpm test`, or this assertion proves nothing.',
        );
      }
      // A standalone local test run may precede the first build.
      // Say so out loud instead of reporting a pass.
      console.warn(
        'styleguide-excluded: dist/ not found, skipping. Run `pnpm build` first for a real check.',
      );
      return;
    }

    const files = walk(DIST);

    const routed = files
      .filter((file) => file.endsWith('.html'))
      .filter((file) => relative(DIST, file).split(sep).some((part) => /styleguide/i.test(part)));

    expect(
      routed.map((file) => relative(ROOT, file)),
      'A styleguide route was emitted into dist/. It is a development instrument and must not ' +
        'be built: scripts/budget.ts would charge its client JS against the site budget and ' +
        'Lighthouse would audit a page nobody can reach.',
    ).toEqual([]);

    /*
     * Content check, because the path check alone is defeated by a rename. If
     * the page is emitted under any pattern at all, its marker travels with it.
     */
    const marked = files.filter((file) => {
      if (!/\.(?:html|js|json|txt|xml)$/i.test(file)) return false;
      return readFileSync(file, 'utf8').includes(MARKER);
    });

    expect(
      marked.map((file) => relative(ROOT, file)),
      `The styleguide marker "${MARKER}" appears in a build artifact, so the page was built ` +
        'under some route even though no path segment names it. Check the injectRoute guard in ' +
        'astro.config.mjs.',
    ).toEqual([]);
  });
});
