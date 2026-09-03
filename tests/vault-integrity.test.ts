/**
 * Gate 5 -- every record has a resolvable slug, every URL is a URL, and every
 * cross-reference points at something real.
 *
 * scripts/extract-vault.ts already fails the build on all three. This test is
 * the second lock, and it earns its place by running against the COMMITTED
 * content/*.json: it catches a file that was hand-edited (which CLAUDE.md
 * forbids) or committed from a stale extractor run, neither of which the build
 * would notice until someone re-ran extract.
 *
 * It also asserts the vault's own frontmatter still parses, so a malformed note
 * is caught by `pnpm test` rather than surfacing later as a build failure.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import matter from 'gray-matter';

const ROOT = resolve(process.cwd());
const CONTENT = join(ROOT, 'content');
const VAULT = join(CONTENT, 'vault');

interface Project {
  readonly slug: string;
  readonly repo: string | null;
  readonly demo_video: string | null;
  readonly live_url: string | null;
  readonly backup_url: string | null;
  readonly devpost: string | null;
  readonly experience_slug: string | null;
}

interface Experience {
  readonly slug: string;
  readonly link: string | null;
  readonly project_slug: string | null;
  readonly overview: string | null;
}

interface Hackathon {
  readonly slug: string;
}

function load<T>(name: string, key: string): T[] {
  const path = join(CONTENT, name);
  if (!existsSync(path)) {
    throw new Error(`content/${name} is missing -- run \`pnpm extract\` first.`);
  }
  const parsed = JSON.parse(readFileSync(path, 'utf8')) as Record<string, T[]>;
  return parsed[key] ?? [];
}

const projects = load<Project>('projects.json', 'projects');
const experiences = load<Experience>('experiences.json', 'experiences');
const hackathons = load<Hackathon>('hackathons.json', 'hackathons');

/** URL-safe, lowercase, hyphen-separated, no leading or trailing hyphen. */
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

function isHttpUrl(value: string): boolean {
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

describe('vault integrity', () => {
  it('gives every project and experience a resolvable, unique slug', () => {
    const violations: string[] = [];

    for (const [label, records] of [
      ['project', projects],
      ['experience', experiences],
    ] as const) {
      const seen = new Set<string>();
      for (const record of records) {
        if (typeof record.slug !== 'string' || !SLUG.test(record.slug)) {
          violations.push(`${label} slug is not URL-safe: ${JSON.stringify(record.slug)}`);
          continue;
        }
        if (seen.has(record.slug)) violations.push(`duplicate ${label} slug: ${record.slug}`);
        seen.add(record.slug);
      }
    }

    expect(projects.length, 'content/projects.json is empty').toBeGreaterThan(0);
    expect(experiences.length, 'content/experiences.json is empty').toBeGreaterThan(0);

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Slug problem(s):\n\n${violations.join('\n')}\n\n` +
            'Slugs are generated from the note basename by slugify() in scripts/schema.ts and ' +
            'are the URL of the page. They must match /^[a-z0-9]+(?:-[a-z0-9]+)*$/ and be ' +
            'unique -- two notes sharing a slug would silently share a URL.',
    ).toEqual([]);
  });

  it('emits only parseable http(s) URLs', () => {
    const violations: string[] = [];

    for (const project of projects) {
      const fields = ['repo', 'demo_video', 'live_url', 'backup_url', 'devpost'] as const;
      for (const field of fields) {
        const value = project[field];
        if (value === null) continue;
        if (typeof value !== 'string' || !isHttpUrl(value)) {
          violations.push(`projects.json ${project.slug}.${field}: ${JSON.stringify(value)}`);
        }
      }
    }

    for (const experience of experiences) {
      if (experience.link === null) continue;
      if (typeof experience.link !== 'string' || !isHttpUrl(experience.link)) {
        violations.push(`experiences.json ${experience.slug}.link: ${JSON.stringify(experience.link)}`);
      }
    }

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Malformed URL(s):\n\n${violations.join('\n')}\n\n` +
            'Every URL field is either null or an absolute http(s) URL. A known placeholder ' +
            'such as "(not yet pushed, see Links)" is normalized to null by the extractor; ' +
            'anything else that is not a URL is a defect in the vault, not something to ' +
            'paper over here.',
    ).toEqual([]);
  });

  it('resolves every cross-reference', () => {
    const projectSlugs = new Set(projects.map((project) => project.slug));
    const experienceSlugs = new Set(experiences.map((experience) => experience.slug));
    const violations: string[] = [];

    for (const project of projects) {
      const target = project.experience_slug;
      if (target !== null && !experienceSlugs.has(target)) {
        violations.push(`projects.json ${project.slug}.experience_slug -> "${target}" does not exist`);
      }
    }
    for (const experience of experiences) {
      const target = experience.project_slug;
      if (target !== null && !projectSlugs.has(target)) {
        violations.push(`experiences.json ${experience.slug}.project_slug -> "${target}" does not exist`);
      }
    }
    for (const hackathon of hackathons) {
      if (!projectSlugs.has(hackathon.slug)) {
        violations.push(`hackathons.json "${hackathon.slug}" is not a project`);
      }
    }

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Unresolvable cross-reference(s):\n\n${violations.join('\n')}\n\n` +
            'Cross-references come from Obsidian wikilinks resolved at extraction. A dangling ' +
            'one means the JSON is stale -- run `pnpm extract`. hackathons.json is derived ' +
            'from projects and can never contain a slug that is not a project.',
    ).toEqual([]);
  });

  it('gives every experience an overview', () => {
    // The overview is the card excerpt and the MCP summary. A null one renders as
    // a blank card, which is worse than a missing record because it looks fine.
    //
    // Seven experience notes carry "## Organization" then "## Role"; the extractor
    // reads Role as the analogue of a project's Overview. Community Involvement
    // had neither and emitted null until a "## Role" section was added to it.
    // This assertion is what stops the next note shipping blank.
    const missing = experiences
      .filter((experience) => experience.overview === null || experience.overview === '')
      .map((experience) => experience.slug);

    expect(
      missing,
      missing.length === 0
        ? ''
        : `Experience(s) with no overview:\n\n${missing.join('\n')}\n\n` +
            'Add a "## Role" section with a leading paragraph to the note in ' +
            'content/vault/experiences/, mirror it into the source Obsidian vault so the ' +
            'next `pnpm sync:vault` does not revert it, then re-run `pnpm extract`.',
    ).toEqual([]);
  });

  it('keeps every vault note parseable', () => {
    const violations: string[] = [];

    for (const dir of [VAULT, join(VAULT, 'projects'), join(VAULT, 'experiences')]) {
      if (!existsSync(dir)) continue;
      for (const entry of readdirSync(dir).sort()) {
        if (!entry.endsWith('.md')) continue;
        try {
          matter(readFileSync(join(dir, entry), 'utf8'));
        } catch (error) {
          const message = (error as Error).message.split('\n')[0] ?? '';
          violations.push(`${entry}: ${message}`);
        }
      }
    }

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Unparseable vault note(s):\n\n${violations.join('\n')}\n\n` +
            'Frontmatter is YAML. An unquoted ": " inside a value is the usual cause -- it ' +
            'makes the parser read the rest of the line as a nested mapping key. Quote the ' +
            'value.',
    ).toEqual([]);
  });
});
