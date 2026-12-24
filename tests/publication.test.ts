import { expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { extractMetrics } from '../scripts/metrics.ts';
import { isAcademicDetail } from '../scripts/publication.ts';
import projects from '../content/projects.json';
import beyond from '../content/beyond.json';

const builtSlugs = ['icd-10-coding-assistant', 'dsa-in-c-plus-plus', 'matcha', 'ct-scan-reconstruction',
  'edutube', 'arkos', 'whack-a-mole-arduino', 'pocket-secretary', 'signlang-ai'];

it('extracts engineering evidence while dropping private and non-placement rows, even when verified', () => {
  const omitted = [
    ['Course grade', 'A+'], ['Course grade', 'D'], ['Grade', 'B'], ['Final grade', '95%'],
    ['GPA', '4.0'], ['Cumulative GPA', '2.0'], ['Transcript detail', 'Academic record'],
    ['Course outcome', 'Received an A'], ['Reference', 'See [[00 Main]]'],
    ['Placement at an event', 'Did not place'], ['Placement', "Didn't place"],
    ['Placement', 'None'], ['Placement', 'Unranked'], ['Award', 'No award'],
  ];
  const kept = [
    { item: 'Placement', value: '1st place', tag: 'verified' },
    { item: 'Placement', value: '2nd place in sponsor track', tag: 'verified' },
    { item: 'Validation', value: 'Input scripts; no automated test suite', tag: 'verified' },
    { item: 'Unverified', value: '25 suggestions missing from the reference subset', tag: 'verified' },
    { item: 'Model score', value: '0.72 on synthetic data', tag: 'verified, on synthetic data' },
  ];
  const rows = [...omitted.map(([item, value]) => ({ item, value, tag: 'verified' })), ...kept,
    { item: 'Unmeasured score', value: '99%', tag: 'unverified' },
    { item: 'Unknown', value: 'Not recorded', tag: 'missing' }];
  const markdown = '## A location, not a results heading\n| Item | Value | Tag |\n|---|---|---|\n' +
    rows.map((row) => `| ${row.item} | ${row.value} | \`[${row.tag}]\` |`).join('\n');
  expect(extractMetrics(markdown)).toEqual(kept);
  expect(extractMetrics(markdown.split('\n').filter((line) => !kept.some((row) => line.includes(row.item + ' | ' + row.value))).join('\n'))).toEqual([]);
});

it('excludes academic details in prose without excluding engineering performance', () => {
  for (const text of ['My course grade was A.', 'Received a D in a class.', 'GPA: 3.5', 'Transcript: semester details']) {
    expect(isAcademicDetail(text), text).toBe(true);
  }
  expect(isAcademicDetail('Worst-case operations degrade to O(n).')).toBe(false);
});

it('publishes built for precisely the nine corrected projects', () => {
  expect(projects.projects.filter((project) => project.status === 'built').map((project) => project.slug).sort()).toEqual([...builtSlugs].sort());
  const rows = readFileSync('dist/client/projects/index.html', 'utf8').match(/<li\b[\s\S]*?<\/li>/g) ?? [];
  for (const slug of builtSlugs) {
    const row = rows.find((html) => html.includes(`href="/projects/${slug}"`));
    expect(row, slug).toBeDefined();
    // Brief 9.7: a grouped row prints an award but no status. It must still never claim shipped.
    expect(row, slug).not.toMatch(/>shipped</);
  }
});

it('publishes no grades, non-placement results, removed Beyond phrases, or internal main-note links', () => {
  const json = readdirSync('content').filter((file) => file.endsWith('.json')).map((file) => join('content', file));
  const html = ['dist/client', '.astro/server-pages'].flatMap((root) => readdirSync(root, { recursive: true })
    .map(String).filter((file) => file.endsWith('.html')).map((file) => join(root, file)));
  expect(html.length).toBeGreaterThan(30);
  for (const file of [...json, ...html]) {
    const raw = readFileSync(file, 'utf8');
    const decoded = file.endsWith('.json') ? JSON.stringify(JSON.parse(raw)) : raw.replace(/&#(?:39|x27);|&apos;/gi, "'");
    // Brief 9.4: "I don't watch much TV" is now in the visitor copy. Only that
    // exact paragraph may carry it; the phrase stays banned everywhere else.
    const text = decoded.replaceAll(beyond.film.prose, '');
    expect(text, file).not.toMatch(/\bcourse grade\b|\bGPA\b|\btranscript\b|\[\[00 Main\]\]|did not place|did not rank|one of (?:my|his) most-loved albums|not much anymore|I['’]ve also read|Not currently playing|I don['’]t watch much TV/i);
  }
});
