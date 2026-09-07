import { expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { parseForESLint } from 'astro-eslint-parser';
import tseslint from 'typescript-eslint';

/** Check template copy, not CSS, scripts, comments, or routing identifiers. */
function literalCopy(source: string): string[] {
  const template = source.replace(/^---[\s\S]*?---/, '')
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/g, '');
  const { ast } = parseForESLint(template, { parser: tseslint.parser });
  const found: string[] = [];
  function walk(value: unknown): void {
    if (value === null || typeof value !== 'object') return;
    const node = value as Record<string, unknown>;
    if (node.type === 'JSXText' && typeof node.value === 'string' && /[a-z]/i.test(node.value)) {
      found.push(node.value.trim());
    }
    if (node.type === 'JSXAttribute') {
      const name = node.name as { name?: string };
      const attr = node.value as { type?: string; value?: unknown } | null;
      if (['label', 'ariaLabel', 'aria-label', 'title', 'alt', 'text', 'caption'].includes(name.name ?? '') &&
          attr?.type === 'Literal' && typeof attr.value === 'string' && /[a-z]/i.test(attr.value)) {
        found.push(attr.value);
      }
    }
    if (node.type === 'JSXExpressionContainer') {
      const expression = node.expression as { type?: string; value?: unknown };
      if (expression.type === 'Literal' && typeof expression.value === 'string' && /[a-z]/i.test(expression.value)) {
        found.push(expression.value);
      }
    }
    for (const [key, child] of Object.entries(node)) {
      if (!['parent', 'tokens', 'comments', 'loc', 'range'].includes(key)) {
        if (Array.isArray(child)) child.forEach(walk);
        else walk(child);
      }
    }
  }
  walk(ast);
  return found;
}

it('rejects hardcoded visible and accessible copy, including expression literals', () => {
  expect(literalCopy('<Meta label="Education">Hardcoded</Meta><p>{"Hidden copy"}</p>').sort())
    .toEqual(['Education', 'Hardcoded', 'Hidden copy']);
  expect(literalCopy('<Meta label={site.shell.education}>{profile.display_role} / </Meta>')).toEqual([]);
});

const components = readdirSync('src/components', { recursive: true })
  .filter((file) => String(file).endsWith('.astro')).map((file) => join('src/components', String(file)));
const pages = readdirSync('src/pages', { recursive: true })
  .filter((file) => String(file).endsWith('.astro')).map((file) => join('src/pages', String(file)));
it.each([...pages, 'src/layouts/Base.astro', ...components])('%s contains no literal published template copy', (file) => {
  expect(literalCopy(readFileSync(file, 'utf8')), file).toEqual([]);
});
