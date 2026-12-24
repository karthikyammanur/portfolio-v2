/**
 * Gate -- the experience records, and the internal reference language that must
 * never reach them.
 *
 * The IRVL note is the reason this file exists. Its frontmatter carries
 * `manager: Jishnu Jaykumar Padalunkal (PhD student, not a formal supervisor)`
 * and `can_vouch: true`. Neither is public copy: can_vouch is a private note
 * about references, and the parenthetical is a hedge about reporting structure.
 * Both are excluded by the output allowlist in scripts/extract-vault.ts.
 *
 * The frontmatter was never the hard part. The note's "## Role" section opened
 * with an authoring instruction -- "read this before writing any bullet" --
 * that named the same PhD student and restated the same hedge in prose, and
 * THAT reached content/experiences.json and would have reached the page,
 * because the extractor sanitized project overviews and not experience ones.
 *
 * So this checks the generated JSON and the built HTML for the language itself,
 * not for a field name. A field can be renamed; the sentence is the leak.
 */
import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import experiences from '../content/experiences.json';
import counts from '../content/counts.json';
import { ExperienceSchema } from '../scripts/schema.ts';
import type { Experience } from '../scripts/schema.ts';

const records = experiences.experiences as Experience[];

/**
 * The manager's name is included deliberately. He is a private individual who
 * appears in the vault only as a reference contact, and no page or MCP tool
 * response has any reason to name him.
 */
const FORBIDDEN: readonly { label: string; pattern: RegExp }[] = [
  { label: 'reference bookkeeping', pattern: /can[_\s]vouch/i },
  { label: "manager's name", pattern: /jishnu|padalunkal/i },
  { label: 'supervisor hedge', pattern: /not a formal(?:ly)? (?:supervisor|appointed)/i },
  { label: 'affiliation disclaimer', pattern: /affiliation status|roster entry|no course credit/i },
  { label: 'authoring instruction', pattern: /read this before writing/i },
];

describe('experience content boundary', () => {
  it('publishes nine typed experience records', () => {
    expect(records).toHaveLength(counts.experiences);
    for (const record of records) {
      expect(ExperienceSchema.safeParse(record).success, record.slug).toBe(true);
    }
  });

  it('ends both research roles in December 2026 and leaves only the volunteering current', () => {
    const research = records.filter((record) => record.category === 'research' && record.end === '2026-12');
    expect(research.map((record) => record.slug).sort())
      .toEqual(['ganglia-guardian-lab-ml-research', 'irvl-robotics-research']);
    expect(records.filter((record) => record.current).map((record) => record.slug)).toEqual(['community-involvement']);
    const community = records.find((record) => record.slug === 'community-involvement')!;
    expect(community.current).toBe(true);
    expect(community.category).toBe('volunteer');
  });

  it('emits no private field from any experience note', () => {
    for (const record of records) {
      for (const field of ['team', 'manager', 'can_vouch', 'nda', 'client']) {
        expect(record, `${record.slug}.${field}`).not.toHaveProperty(field);
      }
    }
  });

  it('keeps internal reference language out of generated JSON and built pages', () => {
    const files = readdirSync('content').filter((file) => file.endsWith('.json'))
      .map((file) => join('content', file));
    expect(existsSync('dist'), 'Run the static build before this gate').toBe(true);
    const pages = readdirSync('dist', { recursive: true }).map(String)
      .filter((file) => file.endsWith('.html')).map((file) => join('dist', file));
    expect(pages.length).toBeGreaterThan(0);

    const violations: string[] = [];
    for (const file of [...files, ...pages]) {
      const body = readFileSync(file, 'utf8');
      for (const rule of FORBIDDEN) {
        if (rule.pattern.test(body)) violations.push(`${file}: ${rule.label}`);
      }
    }
    expect(violations, violations.join('\n')).toEqual([]);
  });
});
