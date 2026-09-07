/**
 * Gate 9 -- every note with a metrics table emits at least one metric.
 *
 * scripts/extract-vault.ts finds metrics by TABLE SHAPE anywhere in the body
 * rather than under a "## Results and metrics" heading. That looks like an
 * oversight and invites a refactor to heading-matching. It is not: across the
 * vault, 24 of the 25 metrics tables sit under that heading and the
 * twenty-fifth, in experiences/Community Involvement.md, sits under a LOCATION
 * heading, because that note is organized by place rather than by outcome.
 * Heading-matching would silently drop it.
 *
 * This test makes that failure loud. Ground truth is the markdown itself -- it
 * counts "| Item | Value | Tag |" header rows per note -- so it does not care
 * how extraction finds them, only that it does.
 *
 * SKIPPED when there is no vault. content/vault/ is gitignored -- it is the
 * private source -- so CI and any clean clone have the generated JSON and no
 * markdown to compare it against. This check needs both sides, so it runs on
 * the authoring machine.
 *
 * DELIBERATELY NOT AN EXACT ROW COUNT. [unverified] and [missing] rows are
 * dropped at extraction and never reach the JSON, so a note's table row count
 * and its emitted metric count legally differ. Asserting equality would be
 * wrong. So: a source table with at least one publishable row implies a
 * non-empty result, nothing stronger.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve, basename } from 'node:path';
import { slugify } from '../scripts/schema.ts';
import matter from 'gray-matter';

const ROOT = resolve(process.cwd());
const CONTENT = join(ROOT, 'content');
const VAULT = join(CONTENT, 'vault');

interface Note {
  readonly slug: string;
  readonly metrics: readonly unknown[];
}

function load(name: string, key: string): Note[] {
  const path = join(CONTENT, name);
  if (!existsSync(path)) throw new Error(`content/${name} is missing -- run \`pnpm extract\`.`);
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as Record<string, Note[]>;
  return parsed[key] ?? [];
}

/** Header rows of the three-column metrics shape, counted from the markdown. */
function metricsTableCount(body: string): number {
  let count = 0;
  for (const line of body.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) continue;
    const cells = trimmed
      .slice(1, -1)
      .split('|')
      .map((cell) => cell.trim().toLowerCase());
    if (cells.length !== 3) continue;
    if (cells[0] === 'item' && cells[1] === 'value' && cells[2] === 'tag') count += 1;
  }
  return count;
}

const byKind = [
  ['projects', 'projects.json', 'projects'],
  ['experiences', 'experiences.json', 'experiences'],
] as const;

const hasVault = existsSync(VAULT);

describe.skipIf(!hasVault)('metrics are reachable', () => {
  it('emits at least one metric for every note that has a metrics table', () => {
    const violations: string[] = [];
    let notesWithTables = 0;

    for (const [dir, file, key] of byKind) {
      const records = new Map(load(file, key).map((record) => [record.slug, record]));
      const noteDir = join(VAULT, dir);
      if (!existsSync(noteDir)) continue;

      for (const entry of readdirSync(noteDir).sort()) {
        if (!entry.endsWith('.md')) continue;
        const source = readFileSync(join(noteDir, entry), 'utf8');
        if (matter(source).data['publish'] === false) continue;
        const tables = metricsTableCount(source);
        if (tables === 0) continue;
        notesWithTables += 1;

        const slug = slugify(basename(entry, '.md'));
        const record = records.get(slug);
        if (record === undefined) {
          violations.push(`${dir}/${entry}: has ${tables} metrics table(s) but emits no record`);
          continue;
        }
        if (record.metrics.length === 0) {
          violations.push(
            `${dir}/${entry}: has ${tables} metrics table(s) but emitted zero metrics`,
          );
        }
      }
    }

    expect(
      notesWithTables,
      'content/vault/ exists but no note in it has a metrics table. Either the sync ' +
        'is broken or the metrics tables were renamed -- either way this check just ' +
        'stopped testing anything.',
    ).toBeGreaterThan(0);

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Note(s) whose metrics did not survive extraction:\n\n${violations.join('\n')}\n\n` +
            'extractMetrics() in scripts/extract-vault.ts matches on TABLE SHAPE, not on a ' +
            'heading, precisely so a note that keeps its metrics under a non-standard ' +
            'heading is still read. experiences/Community Involvement.md is that note. If ' +
            'extraction was switched to heading-matching, this is the note it broke.',
    ).toEqual([]);
  });

  it('converts a verified project-specific results table to public result rows', () => {
    // CT records Method / RMSE / Behavior rather than Item / Value / Tag, then
    // marks all of those rows verified in the Results and metrics prose. The
    // record page still needs a results table, so the extractor preserves that
    // explicit confidence statement while converting the source table shape.
    const projects = load('projects.json', 'projects');
    const ct = projects.find((project) => project.slug === 'ct-scan-reconstruction');

    expect(ct, 'ct-scan-reconstruction is missing from projects.json').toBeDefined();
    expect(ct?.metrics).toHaveLength(3);
    expect(ct?.metrics).toEqual(expect.arrayContaining([
      expect.objectContaining({ item: 'ART', tag: 'verified' }),
    ]));
  });
});
