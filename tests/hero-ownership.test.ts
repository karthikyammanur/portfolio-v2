import { expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

it('only HeroTitle owns hover artifacts; Rule owns activation artifacts', () => {
  const files = readdirSync('src', { recursive: true }).map(String).filter((file) => /\.(astro|css)$/.test(file));
  const owners = files.filter((file) => {
    const source = readFileSync(join('src', file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    return /var\(--artifact-[ab]\)/.test(source);
  }).map((file) => file.replaceAll('\\', '/')).sort();
  expect(owners).toEqual(['components/primitives/HeroTitle.astro', 'components/primitives/Rule.astro', 'styles/tokens.css']);
  const rule = readFileSync('src/components/primitives/Rule.astro', 'utf8');
  expect(rule).not.toContain(':hover');
  const hero = readFileSync('src/components/primitives/HeroTitle.astro', 'utf8');
  expect(hero).toContain('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
  expect(hero).not.toMatch(/<script\b/);
});
