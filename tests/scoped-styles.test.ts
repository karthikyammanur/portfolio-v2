/**
 * Gate 13 -- a scoped rule must target an element its own component rendered.
 *
 * WHY THIS EXISTS. IndexRow originally rendered its row as
 * `<Container as="li" class="row">` and styled `.row { position: relative }` in
 * its own <style> block. Astro scopes that selector to IndexRow's id, but the
 * <li> was rendered by Container and carried CONTAINER's id, so the compiled
 * selector matched nothing.
 *
 * The failure was invisible in every screenshot. `position: relative` silently
 * did not apply, so each row's full-row `.link::after` overlay resolved against
 * the viewport instead of its own row, all five overlays stacked at inset 0,
 * and the LAST row swallowed the clicks for every row above it -- clicking
 * "Pondr" navigated to NEWT. The same mistake was live on four more classes
 * (.index, .title, .description, .year), where it silently dropped the explicit
 * grid-row assignments. Caught by probing hit targets in a real browser, not by
 * reading the CSS.
 *
 * The general rule this encodes: if a component passes a class across a
 * component boundary, it cannot also style that class in its own scoped block.
 * Render the element yourself, or style it from the child.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';

const PRIMITIVES = resolve(process.cwd(), 'src', 'components', 'primitives');

/**
 * Class names a component hands to a CHILD COMPONENT via class or class:list.
 *
 * A capitalised tag bound to a local variable (`const Tag = 'div'`, used as
 * `<Tag>`) renders a plain HTML element, which carries this component's own
 * scope -- styling that is correct and common. Only an IMPORTED component
 * introduces a foreign scope, so a tag must match an import to count here.
 */
function classesPassedToComponents(source: string): Set<string> {
  const out = new Set<string>();

  const imported = new Set(
    [...source.matchAll(/^\s*import\s+([A-Z]\w*)\s+from\s+['"]/gm)].map((m) => m[1] ?? ''),
  );

  for (const [, tag, attrs] of source.matchAll(/<([A-Z]\w*)\b([^>]*)>/g)) {
    if (!imported.has(tag ?? '')) continue;

    for (const [, literal] of (attrs ?? '').matchAll(/\bclass=["']([^"']+)["']/g)) {
      for (const name of (literal ?? '').split(/\s+/).filter(Boolean)) out.add(name);
    }
    for (const [, list] of (attrs ?? '').matchAll(/\bclass:list=\{([\s\S]*?)\}/g)) {
      for (const [, name] of (list ?? '').matchAll(/['"]([a-zA-Z][\w-]*)['"]/g)) {
        if (name !== undefined) out.add(name);
      }
    }
  }

  return out;
}

/** Class names the component's own <style> block targets, ignoring :global(...). */
function classesStyled(source: string): Set<string> {
  const out = new Set<string>();

  for (const [, block] of source.matchAll(/<style>([\s\S]*?)<\/style>/g)) {
    const withoutGlobal = (block ?? '').replace(/:global\([^)]*\)/g, '');
    for (const [, name] of withoutGlobal.matchAll(/\.([a-zA-Z][\w-]*)/g)) out.add(name ?? '');
  }

  return out;
}

describe('scoped styles target elements the component itself renders', () => {
  const files = readdirSync(PRIMITIVES).filter((f) => f.endsWith('.astro'));

  /**
   * Guards the detector itself. A regex that silently stopped matching would
   * turn every case below green, which is the failure mode this whole file
   * exists to prevent.
   */
  it('detects the original IndexRow bug in a fixture', () => {
    const broken = [
      "import Container from './Container.astro';",
      '<Container as="li" class="row"><slot /></Container>',
      '<style>.row { position: relative; }</style>',
    ].join('\n');

    expect(classesPassedToComponents(broken).has('row')).toBe(true);
    expect(classesStyled(broken).has('row')).toBe(true);
  });

  it('does not flag a class on a dynamic <Tag> element', () => {
    const fine = [
      "const Tag = 'div';",
      '<Tag class:list={[\'container\']}><slot /></Tag>',
      '<style>.container { display: grid; }</style>',
    ].join('\n');

    expect(classesPassedToComponents(fine).has('container')).toBe(false);
  });

  it('ignores a class inside :global()', () => {
    expect(classesStyled('<style>.a :global(.b) { display: block; }</style>').has('b')).toBe(false);
  });

  it.each(files)('%s does not style a class it only hands to a child component', (file) => {
    const source = readFileSync(join(PRIMITIVES, file), 'utf8');

    const passed = classesPassedToComponents(source);
    const styled = classesStyled(source);
    const conflicts = [...passed].filter((name) => styled.has(name));

    expect(
      conflicts,
      conflicts.length === 0
        ? ''
        : `${file} styles ${conflicts.map((c) => `.${c}`).join(', ')} in its own <style> block, ` +
            'but hands that class to a child component. Astro scopes the rule to this ' +
            "component's id while the element carries the CHILD's id, so the rule compiles to a " +
            'selector that matches nothing and the styling silently does not apply.\n\n' +
            'Render the element in this component instead of delegating it, or style it from ' +
            'the child. This is the bug that made every index row link navigate to the last ' +
            'project in the list.',
    ).toEqual([]);
  });
});
