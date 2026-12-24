/**
 * Vault schemas -- the typed contract between Obsidian markdown and the JSON
 * that both the site pages and the MCP server read.
 *
 * Two rules drive every decision in this file.
 *
 * 1. ALLOWLIST, NOT BLOCKLIST. The vault holds a phone number, a student ID, a
 *    GPA, and a named bank client. None may ship. The defense is not a filter
 *    on the way out -- it is that the extractor only ever emits fields named
 *    explicitly in an output literal. Frontmatter is never spread. These
 *    schemas validate the input; scripts/extract-vault.ts decides the output.
 *    A field appearing here does NOT mean it gets emitted.
 *
 * 2. FAIL, DON'T WARN. A missing required field, an unresolvable wikilink, a
 *    malformed URL, or a schema violation stops the build. Content that is
 *    wrong is worse than content that is absent, because a page renders it
 *    either way.
 */
import { z } from 'zod';

/**
 * Values an author writes to mean "not filled in yet". Exact match after trim,
 * case-sensitive -- not a substring test, not a regex. Anything else that is
 * not a URL in a URL field is a real defect and fails the build.
 */
const PLACEHOLDERS: readonly string[] = ['(fill in)', '(not yet pushed, see Links)'];

/** Empty, whitespace-only, and the known placeholders all collapse to null. */
function emptyToNull(value: unknown): unknown {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  if (trimmed === '') return null;
  if (PLACEHOLDERS.includes(trimmed)) return null;
  return trimmed;
}

/** A string that survives emptyToNull, or null. */
const optionalText = z.preprocess(emptyToNull, z.string().nullable().default(null));

/**
 * A URL field. Placeholders become null; anything else must parse as an
 * absolute http(s) URL. `new URL()` accepts things like "mailto:" and
 * "javascript:", so the protocol is checked explicitly.
 */
const urlField = z.preprocess(
  emptyToNull,
  z
    .string()
    .nullable()
    .default(null)
    .refine(
      (value) => {
        if (value === null) return true;
        try {
          const parsed = new URL(value);
          return parsed.protocol === 'http:' || parsed.protocol === 'https:';
        } catch {
          return false;
        }
      },
      { message: 'must be an absolute http(s) URL' },
    ),
);

/**
 * `stack:` is an inline flow array in most notes and a YAML block list in
 * experiences/Ganglia Guardian Lab - ML Research.md. js-yaml produces a real
 * array for both, so the union is defensive. The default matters:
 * experiences/Community Involvement.md has no `stack` at all.
 */
const stringList = z
  .union([z.array(z.string()), z.string()])
  .nullish()
  .transform((value): string[] => {
    if (value === null || value === undefined) return [];
    if (typeof value === 'string') return value.trim() === '' ? [] : [value.trim()];
    return value.map((entry) => entry.trim()).filter((entry) => entry !== '');
  });

/** An Obsidian wikilink, e.g. "[[CelestAI]]". Resolved to a slug by the extractor. */
const wikilink = z.preprocess(
  emptyToNull,
  z
    .string()
    .nullable()
    .default(null)
    .refine((value) => value === null || /^\[\[[^\]]+\]\]$/.test(value), {
      message: 'must be a wikilink of the form [[Note Name]]',
    }),
);

/** The note basename inside a wikilink. Null when the input is not a wikilink. */
export function wikilinkTarget(value: string | null): string | null {
  if (value === null) return null;
  const match = /^\[\[([^\]]+)\]\]$/.exec(value);
  return match?.[1]?.trim() ?? null;
}

export interface TeamSize {
  readonly team_size: number | null;
  readonly team_size_note: string | null;
}

/**
 * `team_size` is a clean integer in most notes, but the vault also holds
 * "60+" (Sukha Foundation) and "2 (partner lab; code solo, hardware build
 * shared)" (Whack-a-Mole Arduino). Split the leading integer from the prose so
 * the number stays sortable and the nuance is not lost.
 *
 * js-yaml hands back a number for a clean integer and a string otherwise, so
 * both types have to be accepted.
 */
export function parseTeamSize(raw: unknown): TeamSize {
  if (raw === null || raw === undefined) return { team_size: null, team_size_note: null };
  if (typeof raw === 'number') return { team_size: raw, team_size_note: null };
  if (typeof raw !== 'string') return { team_size: null, team_size_note: null };

  const match = /^\s*(\d+)\s*(.*)$/.exec(raw.trim());
  const digits = match?.[1];
  if (digits === undefined) {
    const fallback = raw.trim();
    return { team_size: null, team_size_note: fallback === '' ? null : fallback };
  }

  const rest = (match?.[2] ?? '').trim();
  // A bare trailing "+" ("60+") reads as "or more", not as the literal glyph.
  const note = rest === '' ? null : rest === '+' ? 'or more' : rest;
  return { team_size: Number(digits), team_size_note: note };
}

/**
 * Slug rule, used for BOTH slug generation and wikilink resolution. Both sides
 * must agree or a link silently misses.
 *
 * Slugs come from the file BASENAME, never from `name:`. Two reasons, both
 * load-bearing:
 *
 *   1. Wikilinks address notes by basename. The vault has [[Whack-a-Mole
 *      Arduino]] while that note's `name:` is "Whack-a-Mole (Arduino)", and
 *      [[DSA in C++]] while its `name:` is "Data Structures in C++".
 *      Basename-derived slugs make resolution one map lookup with no aliasing.
 *   2. `name:` is editorial prose. It will get reworded, and rewording a
 *      display string must never silently change a URL.
 */
export function slugify(basename: string): string {
  return basename
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    // Before the catch-all, or "C++" collapses to "c".
    .replace(/\+/g, '-plus')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/**
 * A row of a metrics table (the three-column Item / Value / Tag shape).
 *
 * `tag` is the vault's own confidence marker with the backticks and brackets
 * stripped: "verified", "estimated", and the compound forms that actually
 * occur, "verified, on synthetic data" and "verified, n=1". "missing" and
 * "unverified" never appear here -- those rows are dropped at extraction.
 */
export const MetricSchema = z
  .object({
    item: z.string(),
    value: z.string(),
    tag: z.string(),
  })
  .strict();

/**
 * Whether a metrics row's tag marks it unverified, and so droppable.
 *
 * The bare substring "unverified" is NOT the key, and this is not a nitpick:
 * projects/ICD-10 Coding Assistant.md uses that exact word nine times as
 * ordinary domain vocabulary -- it is an ICD-10 code validation state
 * ("validated / unverified"). Keying on the substring would silently gut that
 * project's content. The key is the parsed tag cell of a metrics row whose
 * text starts with "unverified", so the compound form in Whack-a-Mole Arduino
 * (where a parenthetical trails outside the backticks) still matches.
 */
export function isUnverifiedTag(tagText: string): boolean {
  return tagText.trim().toLowerCase().startsWith('unverified');
}

/** Missing measurements are private follow-up notes, not publishable results. */
export function isMissingTag(tagText: string): boolean {
  return tagText.trim().toLowerCase().startsWith('missing');
}

/**
 * A project page's body: the vault's "## On the site" section and nothing else.
 * Text keeps two inline marks the page renders, **bold** and `code`.
 * A diagram carries its Mermaid source (scanned by the leak gate), a plain-text
 * label, and the static SVG rendered at extraction with intrinsic dimensions.
 */
const DiagramSvgSchema = z.string().startsWith('<svg ').refine(
  (svg) => !/(?<![\w-])#[0-9a-f]{3,8}(?![\w-])|\b(?:rgba?|hsla?)\(|<style|\sstyle=|<script|<foreignObject/i.test(svg),
  'diagram SVG must carry no color, style, script, or HTML',
);

export const ProjectSiteBlockSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('paragraph'), text: z.string().min(1) }).strict(),
  z
    .object({
      kind: z.literal('list'),
      ordered: z.boolean(),
      items: z.array(z.string().min(1)).min(1),
    })
    .strict(),
  z
    .object({
      kind: z.literal('diagram'),
      source: z.string().min(1),
      label: z.string().min(1),
      svg: DiagramSvgSchema,
      /** Top-to-bottom version for narrow screens. Null when `svg` already fits a phone. */
      narrow_svg: DiagramSvgSchema.nullable(),
      width: z.number().int().positive(),
      height: z.number().int().positive(),
    })
    .strict(),
]);

export const ProjectSiteSectionSchema = z
  .object({
    heading: z.string().min(1),
    blocks: z.array(ProjectSiteBlockSchema).min(1),
  })
  .strict();

/** The groups on /projects/, in page order. Labels live in content/site.json. */
export const WORK_GROUPS = ['agents', 'ml', 'web', 'systems'] as const;

/** The last featured position on /projects/. */
export const WORK_FEATURED_COUNT = 4;

/** Link fields a project note may withhold from its page with `site_hide_links`. */
export const HideableLinkSchema = z.enum(['repo', 'demo_video', 'live_url', 'backup_url', 'devpost']);

export const ProjectFrontmatterSchema = z
  .object({
    type: z.literal('project'),
    publish: z.boolean().default(true),
    name: z.string().min(1),
    tagline: z.string().min(1),
    status: z.enum(['shipped', 'built', 'prototype', 'in-progress']),
    context: z.enum(['hackathon', 'personal', 'coursework', 'client', 'research']),
    event: optionalText,
    award: optionalText,
    dates: optionalText,
    team_size: z.unknown().optional(),
    stack: stringList,
    stack_primary: stringList.optional(),
    index_order: z.number().int().positive().nullable().optional(),
    // Where the project sits on /projects/. ProjectSchema requires exactly one.
    work_featured: z.number().int().min(1).max(WORK_FEATURED_COUNT).nullable().default(null),
    work_group: z.enum(WORK_GROUPS).nullable().default(null),
    domains: stringList,
    repo: urlField,
    demo_video: urlField,
    live_url: urlField,
    backup_url: urlField,
    devpost: urlField,
    featured: z.boolean().default(false),
    resume_ready: z.boolean().default(false),
    experience: wikilink,
    site_hide_links: z.array(HideableLinkSchema).default([]),

    // Accepted so `.strict()` does not reject the note, but NOT emitted.
    // domain_status is registrar bookkeeping; on_live_site describes the OLD
    // portfolio site. See the output literal in scripts/extract-vault.ts.
    domain_status: z.unknown().optional(),
    on_live_site: z.unknown().optional(),
  })
  .strict()
  .transform((project) => ({
    ...project,
    stack_primary: (project.stack_primary ?? project.stack).slice(0, 4),
    index_order: project.index_order ?? null,
  }));

export const ExperienceFrontmatterSchema = z
  .object({
    type: z.literal('experience'),
    org: z.string().min(1),
    role: z.string().min(1),
    category: z.enum(['research', 'internship', 'volunteer', 'leadership']),
    start: optionalText,
    end: optionalText,
    current: z.boolean().default(false),
    location: optionalText,
    arrangement: optionalText,
    pi: optionalText,
    supervisors: stringList,
    team_size: z.unknown().optional(),
    award: optionalText,
    stack: stringList,
    featured: z.boolean().default(false),
    resume_ready: z.boolean().default(false),
    link: urlField,
    project: wikilink,

    /**
     * VALIDATED BUT NEVER EMITTED.
     *
     * experiences/Manada Technologies (Nearly Human).md carries the client
     * name. That work is described as "a bank client" on the site and in every
     * MCP tool response -- the client is never named. This field exists here
     * only so the note validates; the output literal in
     * scripts/extract-vault.ts deliberately omits it, and
     * tests/no-private-leaks.test.ts proves the omission holds.
     */
    client: z.string().optional(),

    // Accepted, not emitted. Both occurrences are `false`; a note with a real
    // NDA should not be synced into content/vault/ in the first place.
    nda: z.boolean().optional(),
    // Private coordination fields in the synced IRVL note. Accepted as input
    // only; the explicit experience output allowlist never emits them.
    team: z.unknown().optional(),
    manager: z.unknown().optional(),
    can_vouch: z.unknown().optional(),
  })
  .strict();

export const HubFrontmatterSchema = z
  .object({
    type: z.literal('hub'),
    name: z.string().optional(),
    /**
     * js-yaml coerces a full YYYY-MM-DD to a JS Date. Never emitted -- a Date
     * serializes as an ISO timestamp, which would be both meaningless in the
     * output and a determinism hazard.
     */
    updated: z.unknown().optional(),
    count: z.number().optional(),
  })
  .strict();

export const ProjectSchema = z
  .object({
    slug: z.string().min(1),
    name: z.string().min(1),
    tagline: z.string().min(1),
    status: z.enum(['shipped', 'built', 'prototype', 'in-progress']),
    context: z.enum(['hackathon', 'personal', 'coursework', 'client', 'research']),
    event: z.string().nullable(),
    award: z.string().nullable(),
    dates: z.string().nullable(),
    date_start: z.string().nullable(),
    date_end: z.string().nullable(),
    is_current: z.boolean(),
    team_size: z.number().nullable(),
    team_size_note: z.string().nullable(),
    stack: z.array(z.string()),
    stack_primary: z.array(z.string()).max(4),
    index_order: z.number().int().positive().nullable(),
    work_featured: z.number().int().min(1).max(WORK_FEATURED_COUNT).nullable(),
    work_group: z.enum(WORK_GROUPS).nullable(),
    domains: z.array(z.string()),
    repo: z.string().nullable(),
    demo_video: z.string().nullable(),
    live_url: z.string().nullable(),
    backup_url: z.string().nullable(),
    devpost: z.string().nullable(),
    featured: z.boolean(),
    resume_ready: z.boolean(),
    lead: z.string().min(1),
    sections: z.array(ProjectSiteSectionSchema).min(1),
    experience_slug: z.string().nullable(),
  })
  .strict()
  .refine((project) => (project.work_featured === null) !== (project.work_group === null), {
    message: 'a published project needs exactly one of work_featured or work_group',
  });

export const ExperienceSchema = z
  .object({
    slug: z.string().min(1),
    org: z.string().min(1),
    role: z.string().min(1),
    category: z.enum(['research', 'internship', 'volunteer', 'leadership']),
    start: z.string().nullable(),
    end: z.string().nullable(),
    current: z.boolean(),
    location: z.string().nullable(),
    arrangement: z.string().nullable(),
    pi: z.string().nullable(),
    supervisors: z.array(z.string()),
    team_size: z.number().nullable(),
    team_size_note: z.string().nullable(),
    award: z.string().nullable(),
    stack: z.array(z.string()),
    featured: z.boolean(),
    resume_ready: z.boolean(),
    link: z.string().nullable(),
    project_slug: z.string().nullable(),
    overview: z.string().nullable(),
    metrics: z.array(MetricSchema),
  })
  .strict();

/**
 * Derived from projects where context is "hackathon". Never a second
 * hand-maintained list -- a second list is a list that drifts.
 */
export const HackathonSchema = z
  .object({
    slug: z.string().min(1),
    name: z.string().min(1),
    event: z.string().nullable(),
    award: z.string().nullable(),
    dates: z.string().nullable(),
    team_size: z.number().nullable(),
    team_size_note: z.string().nullable(),
  })
  .strict();

export const SkillsSchema = z
  .object({
    tiering_assigned: z.boolean(),
    categories: z.array(
      z
        .object({
          name: z.string().min(1),
          slug: z.string().min(1),
          skills: z.array(z.string()),
        })
        .strict(),
    ),
  })
  .strict();

export const ProfileSchema = z
  .object({
    display_name: z.string().min(1),
    display_role: z.string().min(1),
    display_graduation: z.string().min(1),
    display_location: z.string().min(1),
    display_journey: z.array(z.object({
      label: z.string().min(1), place: z.string().min(1), line: z.string().min(1),
    }).strict()).length(5),
    display_relocation: z.string().min(1),
    stack_headline: z.array(z.string().min(1)).length(5),
    email: z.string().min(1),
    links: z.array(
      z
        .object({
          platform: z.string().min(1),
          url: z.string().min(1),
        })
        .strict(),
    ),
  })
  .strict();


const BeyondText = z.string().trim().min(1).refine((value) =>
  !/\u2014|\b(?:pineapple|kiwi|leaner)\b|\[(?:unverified|missing)\]/i.test(value),
  'Beyond text contains excluded content or unpublished markup.');

const BeyondNamed = z.object({ title: BeyondText, artist: BeyondText }).strict();

/** Prose is the vault's "## On the site" copy as written; lists are named reference rows. */
export const BeyondSchema = z.object({
  intro: BeyondText,
  photos: BeyondText,
  music: z.object({
    /** The listening paragraph, then the concerts paragraph. */
    prose: z.array(BeyondText).length(2),
    albums: z.array(BeyondNamed.extend({ rank: z.number().int().positive(), note: BeyondText.nullable() }).strict())
      .length(5).refine((albums) => albums.every((album, index) => album.rank === index + 1), 'Album ranks must be consecutive and in source order.'),
    favorites: z.array(BeyondNamed).min(1),
    concerts: z.array(BeyondText).min(1),
  }).strict(),
  film: z.object({
    prose: BeyondText,
    favorites: z.array(BeyondText).min(1),
    recent: z.array(BeyondText).min(1),
  }).strict(),
  reading: z.object({
    prose: BeyondText,
    /** The favorite is first. A null author means the vault does not name one. */
    books: z.array(z.object({ title: BeyondText, author: BeyondText.nullable() }).strict()).min(2),
  }).strict(),
  off_screen: z.array(z.object({ name: BeyondText, detail: BeyondText }).strict()).length(5),
}).strict();

export const CountsSchema = z
  .object({
    projects: z.number().int().nonnegative(),
    experiences: z.number().int().nonnegative(),
    hackathons: z.number().int().nonnegative(),
    awards: z.number().int().nonnegative(),
    images: z.number().int().nonnegative(),
  })
  .strict();

export type Metric = z.infer<typeof MetricSchema>;
export type ProjectSiteBlock = z.infer<typeof ProjectSiteBlockSchema>;
export type ProjectSiteSection = z.infer<typeof ProjectSiteSectionSchema>;
export type Project = z.infer<typeof ProjectSchema>;
export type Experience = z.infer<typeof ExperienceSchema>;
export type Hackathon = z.infer<typeof HackathonSchema>;
export type Skills = z.infer<typeof SkillsSchema>;
export type Profile = z.infer<typeof ProfileSchema>;
export type Counts = z.infer<typeof CountsSchema>;
export type ProjectFrontmatter = z.infer<typeof ProjectFrontmatterSchema>;
export type ExperienceFrontmatter = z.infer<typeof ExperienceFrontmatterSchema>;
