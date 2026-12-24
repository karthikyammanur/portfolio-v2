import { describe, expect, it } from 'vitest';
import { cpSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import matter from 'gray-matter';
import { ProjectFrontmatterSchema, ProjectSchema } from '../scripts/schema.ts';

const root = resolve(process.cwd());
const record = {
  type: 'project',
  name: 'Pondr',
  tagline: 'Project index fixture',
  status: 'shipped',
  context: 'hackathon',
  stack: ['React', 'Vite', 'React Flow', 'Zustand', 'FastAPI', 'XGBoost', 'MongoDB'],
};

describe('project index content', () => {
  it('defaults to public and accepts only boolean publication decisions', () => {
    expect(ProjectFrontmatterSchema.parse(record).publish).toBe(true);
    expect(ProjectFrontmatterSchema.parse({ ...record, publish: false }).publish).toBe(false);
    expect(ProjectFrontmatterSchema.parse({ ...record, publish: true }).publish).toBe(true);
    expect(ProjectFrontmatterSchema.safeParse({ ...record, publish: 'false' }).success).toBe(false);
  });
  it('falls back to the first four full-stack entries when the curated field is absent', () => {
    const project = ProjectFrontmatterSchema.parse(record);
    expect(project.stack_primary).toEqual(['React', 'Vite', 'React Flow', 'Zustand']);
    expect(project.stack).toEqual(record.stack);
    expect(project.index_order).toBeNull();
  });

  it('preserves curated order, caps at four, and keeps selection independent of featured', () => {
    const project = ProjectFrontmatterSchema.parse({
      ...record,
      stack_primary: ['React', 'FastAPI', 'XGBoost', 'MongoDB', 'Vite'],
      index_order: 1,
      featured: false,
    });
    expect(project.stack_primary).toEqual(['React', 'FastAPI', 'XGBoost', 'MongoDB']);
    expect(project.stack).toEqual(record.stack);
    expect(project.index_order).toBe(1);
    expect(project.featured).toBe(false);
    expect(ProjectFrontmatterSchema.parse({ ...record, featured: true }).index_order).toBeNull();
  });

  it('preserves an explicitly empty primary stack and accepts shorter fallback stacks', () => {
    expect(ProjectFrontmatterSchema.parse({ ...record, stack_primary: [] }).stack_primary).toEqual([]);
    expect(ProjectFrontmatterSchema.parse({ ...record, stack: ['Python'] }).stack_primary).toEqual(['Python']);
  });

  it.each([0, -1, 1.5, '1'])('rejects invalid index_order %s', (index_order) => {
    expect(ProjectFrontmatterSchema.safeParse({ ...record, index_order }).success).toBe(false);
  });

  it('requires exactly one place on the work page', () => {
    const published = JSON.parse(readFileSync(join(root, 'content/projects.json'), 'utf8')).projects[0];
    const place = (work_featured: number | null, work_group: string | null) =>
      ProjectSchema.safeParse({ ...published, work_featured, work_group }).success;
    expect(place(1, null)).toBe(true);
    expect(place(null, 'web')).toBe(true);
    expect(place(null, null)).toBe(false);
    expect(place(1, 'web')).toBe(false);
    expect(place(5, null)).toBe(false);
    expect(place(null, 'games')).toBe(false);
  });

  it('publishes the approved featured order and group membership', () => {
    const { projects } = JSON.parse(readFileSync(join(root, 'content/projects.json'), 'utf8')) as {
      projects: { slug: string; name: string; work_featured: number | null; work_group: string | null }[];
    };
    expect(projects.filter((project) => project.work_featured !== null)
      .sort((a, b) => a.work_featured! - b.work_featured!).map((project) => project.name))
      .toEqual(['Guardian', 'Pondr', 'AutoPM', 'Pop-kernel']);
    const members = (group: string) => projects.filter((project) => project.work_group === group).map((project) => project.slug).sort();
    expect(members('agents')).toEqual(['arkos', 'devcopilot', 'edutube', 'icd-10-coding-assistant', 'matcha', 'newt', 'pocket-secretary']);
    expect(members('ml')).toEqual(['celestai', 'ct-scan-reconstruction', 'signlang-ai']);
    expect(members('web')).toEqual(['portfolio-site', 'sai-meghna-dance-school', 'typeshi']);
    expect(members('systems')).toEqual(['dsa-in-c-plus-plus', 'whack-a-mole-arduino']);
  });

  it('validates every generated record with the four-item output cap', () => {
    const data = JSON.parse(readFileSync(join(root, 'content/projects.json'), 'utf8'));
    expect(data.projects).toHaveLength(19);
    for (const project of data.projects) expect(ProjectSchema.safeParse(project).success).toBe(true);
    expect(data.projects.filter((project: { featured: boolean }) => project.featured)).toHaveLength(11);
    const selected = data.projects
      .filter((project: { index_order: number | null }) => project.index_order !== null)
      .sort((a: { index_order: number }, b: { index_order: number }) => a.index_order - b.index_order);
    expect(selected.map((project: { name: string; index_order: number }) => [project.name, project.index_order]))
      .toEqual([['Pop-kernel', 1], ['Pondr', 2], ['AutoPM', 3]]);
  });

  // The private vault is absent in CI. Schema/output tests above always run;
  // on the authoring machine this additionally exercises the actual extractor.
  it.skipIf(!existsSync(join(root, 'content/vault/projects/Pondr.md')))(
    'proves fallback and curated capping through the extractor without changing the source vault',
    () => {
      const fixture = mkdtempSync(join(tmpdir(), 'portfolio-index-extract-'));
      try {
        cpSync(join(root, 'content/vault'), join(fixture, 'content/vault'), { recursive: true });
        cpSync(join(root, 'content/gallery.json'), join(fixture, 'content/gallery.json'));
        cpSync(join(root, 'content/site.json'), join(fixture, 'content/site.json'));
        const authoredSite = readFileSync(join(fixture, 'content/site.json'));
        const notePath = join(fixture, 'content/vault/projects/Pondr.md');
        const note = matter(readFileSync(notePath, 'utf8'));
        delete note.data['stack_primary'];
        delete note.data['index_order'];
        writeFileSync(notePath, matter.stringify(note.content, note.data));

        const extract = () => {
          execFileSync(process.execPath, [join(root, 'scripts/extract-vault.ts')], { cwd: fixture });
          expect(readFileSync(join(fixture, 'content/site.json'))).toEqual(authoredSite);
          const data = JSON.parse(readFileSync(join(fixture, 'content/projects.json'), 'utf8'));
          return ProjectSchema.parse(data.projects.find((project: { slug: string }) => project.slug === 'pondr'));
        };
        const fallback = extract();
        expect(fallback.stack_primary).toEqual(['React 18', 'Vite', 'React Flow', 'Zustand']);
        expect(fallback.stack).toHaveLength(23);
        expect(fallback.index_order).toBeNull();

        note.data['stack_primary'] = ['React', 'FastAPI', 'XGBoost', 'MongoDB', 'Vite'];
        note.data['index_order'] = 1;
        writeFileSync(notePath, matter.stringify(note.content, note.data));
        const curated = extract();
        expect(curated.stack_primary).toEqual(['React', 'FastAPI', 'XGBoost', 'MongoDB']);
        expect(curated.stack).toEqual(fallback.stack);
        expect(curated.index_order).toBe(1);
        expect(curated.featured).toBe(fallback.featured);
        const emittedExperiences = JSON.parse(readFileSync(join(fixture, 'content/experiences.json'), 'utf8'));
        for (const experience of emittedExperiences.experiences) {
          expect(experience).not.toHaveProperty('team');
          expect(experience).not.toHaveProperty('manager');
          expect(experience).not.toHaveProperty('can_vouch');
        }

        // Hide a different, otherwise publishable project: this proves the
        // extractor follows the field rather than a particular project's slug.
        note.data['publish'] = false;
        writeFileSync(notePath, matter.stringify(note.content, note.data));
        execFileSync(process.execPath, [join(root, 'scripts/extract-vault.ts')], { cwd: fixture });
        for (const [file, key] of [['projects.json', 'projects'], ['hackathons.json', 'hackathons']]) {
          const hidden = JSON.parse(readFileSync(join(fixture, 'content', file!), 'utf8'));
          expect(hidden[key!].some((project: { slug: string }) => project.slug === 'pondr')).toBe(false);
        }
      } finally {
        // fixture is the exact directory allocated by mkdtempSync above.
        rmSync(fixture, { recursive: true, force: true });
      }
    },
    // Three full extractions, each rendering the diagrams in a browser.
    60_000,
  );
});
