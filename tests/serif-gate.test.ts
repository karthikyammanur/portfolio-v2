import { expect, it } from 'vitest';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';

it.each([
  ['three-serif.html', '3 EditorialSerif uses; maximum is 2.'],
  ['forbidden-serif.html', '2 forbidden EditorialSerif placement(s).'],
  ['two-heroes.html', '2 HeroTitle uses; maximum is 1.'],
  ['two-heroes.html', '2 hover-aberrating elements; maximum is 1.'],
  ['stray-aberration.html', 'hover aberration belongs only to HeroTitle.'],
])('the rendered serif gate rejects %s', (fixture, message) => {
  const result = spawnSync(process.execPath, [resolve('scripts/check-serif.ts'), resolve('tests/fixtures', fixture)], {
    encoding: 'utf8', timeout: 15_000,
  });
  expect(result.status, result.stderr).toBe(1);
  expect(result.stderr).toContain(message);
}, 20_000);
