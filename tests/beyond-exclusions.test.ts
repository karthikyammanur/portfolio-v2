import { expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

function files(directory: string): string[] {
  return readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const path = join(directory, entry.name);
    return entry.isDirectory() ? files(path) : [path];
  });
}

it('excludes pineapple, kiwi, and leaner from every generated JSON and built page', () => {
  expect(existsSync('dist/client/index.html'), 'Build before running the output privacy gate').toBe(true);
  const outputs = [
    ...readdirSync('content').filter((file) => file.endsWith('.json')).map((file) => join('content', file)),
    ...files('dist').filter((file) => file.endsWith('.html')),
    ...files('.astro/server-pages').filter((file) => file.endsWith('.html')),
  ];
  const leaks = outputs.flatMap((file) => {
    // Decode JSON escapes before testing; otherwise a Unicode escape could bypass the gate.
    const raw = readFileSync(file, 'utf8');
    const text = file.endsWith('.json') ? JSON.stringify(JSON.parse(raw)) : raw;
    return [...text.matchAll(/pineapple|kiwi|leaner/gi)].map((match) => `${file}: ${match[0]}`);
  });
  expect(leaks, 'Private Beyond content reached a published artifact').toEqual([]);
});
