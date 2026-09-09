import { expect, it } from 'vitest';
import hackathons from '../content/hackathons.json';
import projects from '../content/projects.json';
import site from '../content/site.json';
import { SiteSchema } from '../src/lib/site.ts';

it('includes every hackathon project, with exactly its source facts', () => {
  expect(hackathons.hackathons).toHaveLength(6);
  expect(hackathons.hackathons).toEqual(projects.projects
    .filter((project) => project.context === 'hackathon')
    .map((project) => ({
      slug: project.slug, name: project.name, event: project.event,
      dates: project.dates, award: project.award,
      team_size: project.team_size, team_size_note: project.team_size_note,
    })).sort((a, b) => a.slug.localeCompare(b.slug)));
  for (const event of hackathons.hackathons) {
    expect(event.event).toMatch(/\b\d{4}\b/);
    expect(event.dates).toMatch(/^\d{4}-\d{2}$/);
  }
});

it('does not import the research award to manufacture a third hackathon placement', () => {
  const awards = hackathons.hackathons.filter((event) => event.award !== null);
  expect(awards.map((event) => event.slug).sort()).toEqual(['autopm', 'pondr']);
  expect(projects.projects.find((project) => project.slug === 'celestai')?.context).toBe('research');
});

it('requires strict editorial hackathon copy without portfolio claims', () => {
  for (const hackathonCopy of [
    { ...site.hackathons, intro: undefined },
    { ...site.hackathons, extra: 'Unrecognized copy' },
    { ...site.hackathons, intro: 'Hackathon winners.' },
  ]) {
    expect(SiteSchema.safeParse({ ...site, hackathons: hackathonCopy }).success).toBe(false);
  }
});
