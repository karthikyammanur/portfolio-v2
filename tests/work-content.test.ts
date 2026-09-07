import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import projects from '../content/projects.json';
import experiences from '../content/experiences.json';
import { isMissingTag, isUnverifiedTag, ProjectSchema } from '../scripts/schema.ts';
import type { Project } from '../scripts/schema.ts';

const typedProjects = projects.projects as Project[];
const publishedProse = typedProjects.flatMap((project) => [
  project.overview,
  ...project.body_sections.flatMap((section) => [
    section.heading,
    ...section.blocks.flatMap((block) => block.kind === 'list' ? block.items : [block.text]),
  ]),
]).filter((text): text is string => text !== null);

describe('work content boundary', () => {
  it('publishes all eighteen typed project records with a result table', () => {
    expect(projects.projects).toHaveLength(18);
    for (const project of typedProjects) {
      expect(ProjectSchema.safeParse(project).success, project.slug).toBe(true);
      expect(project.metrics.length, `${project.slug} has no publishable result rows`).toBeGreaterThan(0);
    }
  });

  it('drops missing and unverified metric rows from projects and experiences', () => {
    const tags = [...typedProjects, ...experiences.experiences]
      .flatMap((record) => record.metrics.map((metric) => metric.tag));
    expect(tags.some(isMissingTag)).toBe(false);
    expect(tags.some(isUnverifiedTag)).toBe(false);
    expect(isMissingTag('missing, follow up')).toBe(true);
    expect(isUnverifiedTag('unverified, audit pending')).toBe(true);
  });

  it('keeps internal annotations and third-person author prose out of public records', () => {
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
});
