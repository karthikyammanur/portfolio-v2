import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import projects from '../content/projects.json';
import experiences from '../content/experiences.json';
import { isMissingTag, isUnverifiedTag, ProjectSchema } from '../scripts/schema.ts';
import type { Project } from '../scripts/schema.ts';

const typedProjects = projects.projects as Project[];
/*
 * Experience overviews belong here, not only project prose.
 *
 * They were absent until an experience note (IRVL) published its "## Role"
 * section verbatim: an authoring instruction that named a PhD student and
 * hedged the reporting structure. The regex below would have caught it on
 * three counts the day it landed. It never ran, because this array was built
 * from projects alone while the extractor sanitized only the project path.
 *
 * Both halves are fixed now -- scripts/extract-vault.ts routes an experience
 * overview through publicVaultText -- and this is the half that keeps it
 * fixed, because the gate outlives any one record.
 */
const publishedProse = [
  ...typedProjects.flatMap((project) => [
    project.lead,
    ...project.sections.flatMap((section) => [
      section.heading,
      ...section.blocks.flatMap((block) =>
        block.kind === 'list' ? block.items : block.kind === 'diagram' ? [block.label, block.source] : [block.text]),
    ]),
  ]),
  ...experiences.experiences.map((experience) => experience.overview),
].filter((text): text is string => text !== null);

describe('projects content boundary', () => {
  it('publishes eighteen typed project records, each with its "On the site" section', () => {
    expect(projects.projects).toHaveLength(18);
    for (const project of typedProjects) {
      expect(ProjectSchema.safeParse(project).success, project.slug).toBe(true);
      expect(project.lead.length, project.slug).toBeGreaterThan(0);
      if (project.name === 'Pop-kernel') {
        expect(project.sections.map((section) => section.heading))
          .toEqual(['The problem', 'The idea', 'How it works', 'Where it stands']);
        const diagram = project.sections[2]!.blocks.find((block) => block.kind === 'diagram');
        expect(diagram?.label).toBe('Writer model writes a kernel, Breaker model writes tests to break it, Real GPU runs both and decides, Both models learn from the result');
        continue;
      }
      expect(project.sections.map((section) => section.heading).slice(0, 2), project.slug)
        .toEqual(['What it does', 'How it works']);
    }
  });

  it('renders eleven diagrams, every one as static SVG with intrinsic dimensions', () => {
    const diagrams = typedProjects.flatMap((project) => project.sections.flatMap((section) =>
      section.blocks.filter((block) => block.kind === 'diagram')));
    expect(diagrams).toHaveLength(11);
    for (const diagram of diagrams) {
      expect(diagram.svg).toMatch(new RegExp(`^<svg [^>]*width="${diagram.width}" height="${diagram.height}"`));
    }
  });

  it('publishes no other section of a project note on any page', () => {
    const root = existsSync('dist/client') ? 'dist/client' : 'dist';
    expect(existsSync(root), 'Run the static build first').toBe(true);
    const pages = readdirSync(root, { recursive: true })
      .map(String).filter((file) => file.endsWith('.html')).map((file) => join(root, file));
    for (const file of pages) {
      const html = readFileSync(file, 'utf8');
      for (const phrase of ['Database models', 'Documentation', 'My contribution', 'Previous version', 'from the poster']) {
        expect(html.includes(phrase), `${file} contains "${phrase}"`).toBe(false);
      }
    }
  });

  it('withholds every link a note lists in site_hide_links', () => {
    const portfolio = typedProjects.find((project) => project.slug === 'portfolio-site');
    expect(portfolio?.repo).toBeNull();
    expect(portfolio?.live_url).not.toBeNull();
  });

  it('excludes the unpublished project from every generated JSON and built page', () => {
    const contentFiles = readdirSync('content').filter((file) => file.endsWith('.json'))
      .map((file) => join('content', file));
    // A server endpoint puts the adapter in hybrid mode and the static pages
    // move to dist/client. This gate follows them rather than silently finding
    // no pages and passing.
    const root = existsSync('dist/client') ? 'dist/client' : 'dist';
    expect(existsSync(root), 'Run the static build before the publication gate').toBe(true);
    const pages = readdirSync(root, { recursive: true })
      .map(String).filter((file) => file.endsWith('.html')).map((file) => join(root, file));
    expect(pages.length).toBeGreaterThan(0);
    expect(existsSync('.astro/server-pages/contact/index.html')).toBe(true);
    pages.push('.astro/server-pages/contact/index.html');
    expect(existsSync(join(root, 'projects/agentflow'))).toBe(false);
    for (const file of [...contentFiles, ...pages]) {
      expect(readFileSync(file, 'utf8'), file).not.toMatch(/agentflow/i);
    }
    const records = readdirSync(join(root, 'projects'), { withFileTypes: true }).filter((entry) => entry.isDirectory());
    expect(records).toHaveLength(18);
  });

  it('drops missing and unverified metric rows from experiences', () => {
    const tags = experiences.experiences.flatMap((record) => record.metrics.map((metric) => metric.tag));
    expect(tags.some(isMissingTag)).toBe(false);
    expect(tags.some(isUnverifiedTag)).toBe(false);
    expect(isMissingTag('missing, follow up')).toBe(true);
    expect(isUnverifiedTag('unverified, audit pending')).toBe(true);
  });

  it('keeps internal annotations and third-person author prose out of projects and experiences', () => {
    const violations = publishedProse.filter((text) =>
      /\[(?:missing|unverified)\]|\bKarthik\b|\b(?:he|him|his)\b|DO NOT USE|Unresolved|Metadata resolved|—/i.test(text),
    );
    expect(violations).toEqual([]);
  });

  it('contains no forbidden confidence tags or client name in generated JSON', () => {
    const generated = [
      readFileSync('content/projects.json', 'utf8'),
      readFileSync('content/experiences.json', 'utf8'),
    ].join('\n');
    expect(generated).not.toMatch(/\[(?:missing|unverified)\]/i);
    expect(generated).not.toMatch(/LINKBANK/i);
  });

  it('keeps source provenance and tailoring timestamps out of public project prose', () => {
    expect(publishedProse.filter((text) =>
      /^Recorded \d{4}-\d{2}-\d{2} from\b|Provenance of the commit history|no future session/i.test(text),
    )).toEqual([]);
  });
});
