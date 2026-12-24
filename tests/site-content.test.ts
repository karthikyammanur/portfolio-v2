import { expect, it } from 'vitest';
import { SiteSchema } from '../src/lib/site.ts';
import { ExperienceFrontmatterSchema } from '../scripts/schema.ts';
import site from '../content/site.json';
import projects from '../content/projects.json';
import { currentNavigation } from '../src/lib/navigation.ts';
import { readColorTokens } from '../src/lib/tokens.ts';

it('accepts editorial copy and the explicit edition/grid exceptions', () => {
  expect(SiteSchema.safeParse(site).success).toBe(true);
  expect(SiteSchema.safeParse({ ...site, statement: ['An interface may change.', site.statement[1]] }).success).toBe(true);
});

it('accepts either a local journey photo or an archive photo with required alt text', () => {
  const accepts = (choice: unknown) =>
    SiteSchema.safeParse({ ...site, journey_photos: { India: choice } }).success;
  const local = site.journey_photos.India;
  expect(accepts(local)).toBe(true);
  expect(accepts(site.journey_photos['Dallas, Texas'])).toBe(true);
  expect(accepts(null)).toBe(true);
  expect(accepts({ ...local, local: 'unknown' })).toBe(false);
  expect(accepts({ ...local, alt: '' })).toBe(false);
  expect(accepts({ ...local, public_id: site.index_plate.public_id })).toBe(false);
});

it.each([
  'Won a hackathon. Two projects are live and in use.',
  'The project served 100 users.',
  'Twenty clients use the service.',
  'Fifty thousand visitors used the site.',
  'The project was released in September.',
  'The project was released in 2026-03.',
  'Winner of the research award.',
  'Computer engineering at UT Dallas.',
  'I am an ML research intern.',
  ...projects.projects.flatMap((project) => [project.name, project.slug]),
])('rejects portfolio facts in site prose: %s', (text) => {
  expect(SiteSchema.safeParse({ ...site, statement: [text, site.statement[1]] }).success).toBe(false);
});

it('rejects structured portfolio data and dates outside edition metadata', () => {
  expect(SiteSchema.safeParse({ ...site, awards: [] }).success).toBe(false);
  expect(SiteSchema.safeParse({ ...site, colophon: ['50% faster', ...site.colophon.slice(1)] }).success).toBe(false);
  expect(SiteSchema.safeParse({ ...site, hero_subline: 'May 2028' }).success).toBe(false);
});

it('validates shell copy and requires both palette placeholders without hardcoded colors', () => {
  const hardcodedPalette = `Paper ${readColorTokens().find((token) => token.name === 'paper')!.paper.hex}, ink {ink}`;
  for (const paper of ['Paper stock {stock}', '{stock} {stock} {ink}', '{stock} {ink} {unknown}', hardcodedPalette]) {
    expect(SiteSchema.safeParse({ ...site, shell: { ...site.shell, palettes: { ...site.shell.palettes, paper } } }).success).toBe(false);
  }
  for (const education of ['Won a hackathon.', 'May 2028', '']) {
    expect(SiteSchema.safeParse({ ...site, shell: { ...site.shell, education } }).success).toBe(false);
  }
  expect(SiteSchema.safeParse({ ...site, shell: { ...site.shell, extra: 'Unrecognized copy' } }).success).toBe(false);
});

it('takes each Beyond mosaic photo from a different place', () => {
  const { photos } = site.beyond;
  const accepts = (mosaic: unknown) => SiteSchema.safeParse(
    { ...site, beyond: { ...site.beyond, photos: { ...photos, mosaic } } }).success;
  expect(accepts(photos.mosaic)).toBe(true);
  expect(accepts([...photos.mosaic.slice(0, 6), { ...photos.mosaic[6], public_id: 'IMG_20230518_141343' }])).toBe(false);
});

it('requires the work record labels', () => {
  expect(SiteSchema.safeParse({ ...site, work: { ...site.work, diagram: undefined } }).success).toBe(false);
  expect(SiteSchema.safeParse({ ...site, work: { ...site.work, diagram: '' } }).success).toBe(false);
  expect(SiteSchema.safeParse({ ...site, work: { ...site.work, results: 'Results' } }).success).toBe(false);
});

it.each([
  ['/projects', '/projects'], ['/projects/', '/projects'], ['/projects/pondr', '/projects'],
  ['/experience/', '/experience'], ['/hackathons', '/hackathons'], ['/beyond', '/beyond'], ['/archive', '/beyond'],
  ['/archive/dallas', '/beyond'], ['/archive/san-antonio/', '/beyond'],
  ['/contact', '/contact'], ['/', undefined], ['/colophon', undefined], ['/workshop', undefined],
])('marks the right navigation destination for %s', (path, expected) => {
  expect(currentNavigation(path)).toBe(expected);
});

it('keeps archive copy strict and requires every documented placeholder exactly once', () => {
  expect(SiteSchema.safeParse({ ...site, archive: { ...site.archive, extra: 'No' } }).success).toBe(false);
  for (const location_count of [
    '{location} photographs',
    '{location} / {count} / {count}',
    '{location} / {count} / {unknown}',
  ]) {
    expect(SiteSchema.safeParse({ ...site, archive: { ...site.archive, location_count } }).success).toBe(false);
  }
  expect(SiteSchema.safeParse({
    ...site,
    archive: { ...site.archive, image_caption: '{location} / {date} / {id} / {unknown}' },
  }).success).toBe(false);
});

it('accepts synced private coordination fields without making them public schema fields', () => {
  const result = ExperienceFrontmatterSchema.safeParse({
    type: 'experience', org: 'Input fixture', role: 'Research', category: 'research',
    team: 'private', manager: 'private', can_vouch: true,
  });
  expect(result.success).toBe(true);
});
