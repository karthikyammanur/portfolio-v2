import { expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export function emDashFields(value: unknown, path: string, record?: string): string[] {
  if (typeof value === 'string') {
    return value.includes('\u2014') ? [`${path}${record ? ` (${record})` : ''}`] : [];
  }
  if (Array.isArray(value)) return value.flatMap((entry, i) => emDashFields(entry, `${path}[${i}]`, record));
  if (value !== null && typeof value === 'object') {
    const object = value as Record<string, unknown>;
    const slug = typeof object['slug'] === 'string' ? object['slug'] : record;
    return Object.entries(object).flatMap(([key, entry]) => emDashFields(entry, `${path}.${key}`, slug));
  }
  return [];
}

it('rejects an em dash in any published content string', () => {
  const failures = readdirSync('content').filter((file) => file.endsWith('.json')).sort().flatMap((file) =>
    emDashFields(JSON.parse(readFileSync(join('content', file), 'utf8')), `content/${file}`),
  );
  if (failures.length > 0) throw new Error(`Em dash in ${failures.length} published field(s):\n${failures.join('\n')}`);
});

it('finds literal and JSON-escaped em dashes in nested strings', () => {
  expect(emDashFields(JSON.parse('{"lines":["\\u2014"]}'), 'fixture')).toEqual(['fixture.lines[0]']);
  expect(emDashFields({ lines: ['No dash', '\u2014'] }, 'fixture')).toEqual(['fixture.lines[1]']);
});
