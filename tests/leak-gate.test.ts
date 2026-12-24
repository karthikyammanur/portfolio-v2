import { describe, expect, it } from 'vitest';
import projects from '../content/projects.json';
import beyond from '../content/beyond.json';

/**
 * Leak gate: every string a project publishes, scanned for the phrasing of the
 * vault's private reference prose. The "## On the site" sections are written
 * for visitors; anything here that reads like a note to self, a resume aid, or
 * a provenance annotation means the section needs editing in the vault.
 *
 * Diagram SVG is skipped: its text is exactly the Mermaid source and the label,
 * which are scanned, and its markup would only produce noise.
 */
const RULES: readonly { readonly name: string; readonly pattern: RegExp }[] = [
  { name: 'third-person pronoun', pattern: /\b(?:he|his|him)\b/i },
  { name: 'Karthik', pattern: /Karthik/ },
  { name: 'vault', pattern: /\bvault/i },
  { name: 'tailoring', pattern: /tailoring/i },
  { name: 'recording annotation', pattern: /\brecorded\s+(?:19|20)\d\d/i },
  { name: 'by his account', pattern: /by his account/i },
  { name: 'confidence tag', pattern: /\[(?:verified|unverified|missing|estimated)\b[^\]]*\]/i },
  { name: 'resume', pattern: /\br[eé]sum[eé]/i },
  { name: 'interview', pattern: /interview/i },
  { name: 'mother', pattern: /mother/i },
  { name: 'em dash', pattern: /\u2014/ },
  { name: 'en dash', pattern: /\u2013/ },
  { name: 'blockquote line', pattern: /^\s*>/m },
];

/** Every string under a value, with a dotted path, skipping rendered SVG. */
function strings(value: unknown, path: string): [string, string][] {
  if (typeof value === 'string') return [[path, value]];
  if (Array.isArray(value)) return value.flatMap((item, index) => strings(item, `${path}.${index}`));
  if (value !== null && typeof value === 'object') {
    return Object.entries(value).flatMap(([key, item]) =>
      key === 'svg' ? [] : strings(item, `${path}.${key}`));
  }
  return [];
}

export function leaks(records: readonly { readonly slug: string }[]): string[] {
  const found: string[] = [];
  for (const record of records) {
    for (const [path, text] of strings(record, record.slug)) {
      for (const rule of RULES) {
        const match = rule.pattern.exec(text);
        if (match !== null) found.push(`${path}: ${rule.name} "${match[0]}" in "${text.slice(0, 100)}"`);
      }
    }
  }
  return found;
}

describe('project leak gate', () => {
  it('finds no private phrasing in any published project string', () => {
    const found = leaks(projects.projects);
    expect(found, `Edit these "## On the site" sections in the vault:\n${found.join('\n')}`).toEqual([]);
  });

  it('holds the Beyond page to the same rules', () => {
    const found = leaks([{ slug: 'beyond', ...beyond }]);
    expect(found, `Edit "04 Beyond Work.md" in the vault:\n${found.join('\n')}`).toEqual([]);
  });

  it('catches each rule', () => {
    const probe = (text: string) => leaks([{ slug: 'probe', lead: text } as { slug: string }]);
    for (const text of [
      'He built it', 'his notes', 'for him', 'Karthik wrote', 'from the vault', 'resume tailoring',
      'Recorded 2024', 'by his account', '[verified]', '[unverified: x]', '[missing]', '[estimated]',
      'Resume line', 'the interview', 'my mother', 'a \u2014 b', '1\u20132', 'x\n> quote',
    ]) expect(probe(text), text).not.toEqual([]);
  });

  it('allows legitimate wording', () => {
    const probe = (text: string) => leaks([{ slug: 'probe', lead: text } as { slug: string }]);
    for (const text of [
      'a study companion for recorded lectures', 'the karthik.dev domain is lowercase', 'there, then, the hero',
      'score > 0.5', 'theme', 'helper',
    ]) expect(probe(text), text).toEqual([]);
  });
});
