import { expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import profile from '../content/profile.json';
import { ProfileSchema } from '../scripts/schema.ts';

export function projectionLeaks(value: unknown, path: string): string[] {
  if (typeof value === 'string') {
    return /Karthik Sai Yammanur|\(default\)/i.test(value) ? [`${path}: ${value}`] : [];
  }
  if (Array.isArray(value)) return value.flatMap((entry, i) => projectionLeaks(entry, `${path}[${i}]`));
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, entry]) => projectionLeaks(entry, `${path}.${key}`));
  }
  return [];
}

it('rejects the legal name and internal graduation bookkeeping in all published JSON', () => {
  const failures = readdirSync('content').filter((file) => file.endsWith('.json')).sort().flatMap((file) =>
    projectionLeaks(JSON.parse(readFileSync(join('content', file), 'utf8')), `content/${file}`),
  );
  if (failures.length) throw new Error(`Public projection leaks (${failures.length}):\n${failures.join('\n')}`);
});

it('detects nested, escaped, and case-insensitive regression fixtures', () => {
  expect(projectionLeaks(JSON.parse('{"name":"Karthik Sai Yammanur","nested":["MAY 2028 (DEFAULT)"]}'), 'fixture'))
    .toEqual(['fixture.name: Karthik Sai Yammanur', 'fixture.nested[0]: MAY 2028 (DEFAULT)']);
  expect(projectionLeaks({ name: 'Karthik Yammanur', graduation: 'May 2028' }, 'fixture')).toEqual([]);
});

it('requires explicit public fields, with no fallback to private reference tables', () => {
  expect(ProfileSchema.safeParse(profile).success).toBe(true);
  expect(profile.display_name).toBe('Karthik Yammanur');
  expect(profile.display_graduation).toBe('May 2028');
  expect(profile.display_location).toBe('Richardson, TX');
  expect(profile.display_relocation).toBe('Open to relocation');
  expect(profile.stack_headline).toHaveLength(5);
  for (const key of ['name', 'goes_by', 'school', 'degree', 'expected_graduation', 'location', 'hometown', 'relocation']) {
    expect(profile).not.toHaveProperty(key);
  }
  for (const key of ['display_name', 'display_role', 'display_graduation', 'display_location', 'display_relocation', 'display_journey', 'stack_headline']) {
    expect(ProfileSchema.safeParse({ ...profile, [key]: undefined }).success, key).toBe(false);
  }
});

it('publishes only the five public journey stops alongside the existing projection', () => {
  expect(Object.keys(profile).sort()).toEqual([
    'display_graduation', 'display_journey', 'display_location', 'display_name',
    'display_relocation', 'display_role', 'email', 'links', 'stack_headline',
  ]);
  expect(profile.display_journey.map((stop) => stop.place)).toEqual([
    'Denver, Colorado', 'India', 'Sugar Land, Texas', 'Dallas, Texas', 'Palo Alto, California',
  ]);
  for (const stop of profile.display_journey) expect(Object.keys(stop).sort()).toEqual(['label', 'line', 'place']);
});
