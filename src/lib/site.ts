import { z } from 'zod';
import { WORK_GROUPS } from '../../scripts/schema.ts';
import siteData from '../../content/site.json';
import profile from '../../content/profile.json';
import projects from '../../content/projects.json';
import experiences from '../../content/experiences.json';
import gallery from '../../content/gallery.json';
import beyond from '../../content/beyond.json';

const portfolioNames = [
  ...projects.projects.flatMap((project) => [project.name, project.slug]),
  ...experiences.experiences.flatMap((experience) => [experience.org, experience.slug]),
];
const escapeRegex = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const names = portfolioNames.map((name) => new RegExp(`(^|[^a-z0-9])${escapeRegex(name)}(?=$|[^a-z0-9])`, 'i'));
const awardClaim = /\b(?:awards?|winners?|won|winning|runner.up|placed|placements?|first.place|second.place|third.place)\b/i;
const countedClaim = /\b(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|dozen|hundred|thousand|million|billion)\s+(?:\w+\s+){0,3}(?:projects?|users?|visitors?|downloads?|requests?|clients?|models?|roles?|hackathons?|hours?|seconds?|milliseconds?|live|shipped|deployed|percent|times|faster)\b/i;
const datedClaim = /\b(?:in|since|during|on|by)\s+(?:january|february|march|april|may|june|july|august|september|october|november|december)\b|\b(?:yesterday|last year|last month)\b/i;
const roleClaim = /\b(?:UT Dallas|UTD|university|bachelor|intern(?:ship)?|employed|graduat\w*)\b/i;

function prose(technical = false) {
  return z.string().trim().min(1).superRefine((value, ctx) => {
    const gridSpecification = technical && value === 'Twelve columns, 12px gutters';
    if ((!gridSpecification && (/\d|[%$]/.test(value) || countedClaim.test(value))) ||
        datedClaim.test(value) || awardClaim.test(value) || roleClaim.test(value) ||
        names.some((pattern) => pattern.test(value))) {
      ctx.addIssue({ code: 'custom', message: 'Portfolio facts belong in generated content, not site copy.' });
    }
  });
}

function template(placeholders: readonly string[]) {
  return z.string().trim().min(1).refine((value) => {
    const expected = placeholders.map((name) => `{${name}}`).sort();
    const actual = [...value.matchAll(/\{[^{}]+\}/g)].map((match) => match[0]).sort();
    return actual.length === expected.length && actual.every((entry, index) => entry === expected[index]);
  }, `Use exactly these placeholders: ${placeholders.map((name) => `{${name}}`).join(', ')}.`);
}

const archiveId = z.string().refine((id) => gallery.images.some((image) => image.public_id === id), 'Must select a real archive image.');

/** Edition and the grid specification describe the site, not portfolio metrics. */
export const SiteSchema = z.object({
  social_card: prose(),
  edition: z.string().regex(/^\d{2}$/),
  edition_date: z.string().regex(/^(JAN|FEB|MAR|APR|MAY|JUN|JUL|AUG|SEP|OCT|NOV|DEC) \d{4}$/),
  shell: z.object({
    /** Labels the degree line in the header masthead. */
    field: prose(),
    education: prose(),
    /** Labels the expected-completion line in the header masthead. */
    expected: prose(),
    location: prose(),
    edition: prose(),
    /** Accessible name for the header's metadata list. */
    masthead: prose(),
    primary_navigation: prose(),
    /** The accessible name of the wordmark's link to the index. */
    home: prose(),
    navigation: z.object({
      work: prose(), experience: prose(), hackathons: prose(), archive: prose(), beyond: prose(), contact: prose(),
    }).strict(),
    /*
     * The glyph printed between navigation items. Decoration, aria-hidden in
     * the markup, and constrained here to a single non-alphanumeric character
     * so it cannot quietly become a word that screen readers would skip.
     */
    navigation_separator: z.string().regex(/^[^\p{L}\p{N}\s]$/u),
    exposure: z.object({ legend: prose(), paper: prose(), plate: prose() }).strict(),
    contact_links: prose(),
    stack_inventory: prose(),
    technical_colophon: prose(),
    colophon_link: prose(),
    new_tab: prose(),
    palettes: z.object({
      paper: prose().refine(validPaletteTemplate, 'Use exactly one {stock} and one {ink} placeholder.'),
      plate: prose().refine(validPaletteTemplate, 'Use exactly one {stock} and one {ink} placeholder.'),
    }).strict(),
  }).strict(),
  /** The hero lines, authored. Two or three, matching HeroTitle's own bound. */
  hero: z.array(prose()).min(2).max(3),
  hero_subline: prose(),
  home: z.object({
    research: prose(),
    shipped: prose(),
    read: prose(),
    journey_title: prose(),
    postcards_title: prose(),
    previous: prose(),
    next: prose(),
    archive: prose(),
    view_all: prose(),
  }).strict(),
  journey_photos: z.record(z.string().refine((place) => profile.display_journey.slice(0, -1).some((stop) => stop.place === place)),
    z.union([
      z.object({ local: z.enum(['denver', 'india']), alt: prose() }).strict(),
      z.object({ public_id: archiveId, alt: prose() }).strict(),
    ]).nullable()),
  postcards: z.array(z.object({ public_id: archiveId, caption: prose() }).strict()).min(4).max(6),
  index_labels: z.object({
    journey: z.literal('03 / About'),
    postcards: z.literal('04 / Postcards'),
    statement: z.literal('01 / Statement'),
    selected_work: z.literal('02 / Selected work'),
    figure: z.literal('Fig. 01'),
  }).strict(),
  page_plates: z.partialRecord(z.enum(['projects', 'experience', 'hackathons', 'beyond', 'contact', 'archive']),
    z.object({
      public_id: archiveId,
      alt: prose(),
      /** For a photograph taken in low light. See LOW_LIGHT in src/lib/image.ts. */
      lift_shadows: z.literal(true).optional(),
    }).strict()),
  index_plate: z.object({
    public_id: archiveId,
    caption: prose(),
    alt: prose(),
  }).strict(),
  work: z.object({
    title: prose(),
    selected_label: prose(),
    rest_label: prose(),
    /** Accessible name of the filter radio group. */
    filter_label: prose(),
    filter_all: prose(),
    /** `label` heads the group; `filter` is the shorter text on its control. */
    groups: z.record(z.enum(WORK_GROUPS), z.object({ label: prose(), filter: prose() }).strict()),
    record_label: prose(),
    records: prose(),
    overview: prose(),
    metadata: prose(),
    dates: prose(),
    context: prose(),
    team_size: prose(),
    event: prose(),
    award: z.literal('Award'),
    stack: prose(),
    repo: prose(),
    live: prose(),
    demo: prose(),
    devpost: prose(),
    diagram: prose(),
  }).strict(),
  hackathons: z.object({
    title: prose(),
    events: prose(),
    intro: prose(),
  }).strict(),
  experience: z.object({
    title: prose(),
    roles_label: prose(),
    roles: prose(),
    community_label: prose(),
    skills_label: prose(),
    current: prose(),
    dates: prose(),
    location: prose(),
    arrangement: prose(),
    stack: prose(),
  }).strict(),
  beyond: z.object({
    title: prose(),
    photos: z.object({
      label: prose(), title: prose(), photos: prose(), places: prose(), archive: prose(),
      /** Placed by position: the first is the large tile, the sixth the panorama. */
      mosaic: z.array(z.object({ public_id: archiveId, alt: prose() }).strict()).length(7)
        .refine((picks) => new Set(picks.map((pick) =>
          gallery.images.find((image) => image.public_id === pick.public_id)?.location)).size === picks.length,
        'Each mosaic photo must come from a different place.'),
    }).strict(),
    music: z.object({ label: prose(), title: prose(), rotation: prose(), stub: prose() }).strict(),
    film: z.object({ label: prose(), title: prose(), recent: prose() }).strict(),
    reading: z.object({
      label: prose(), title: prose(),
      /** Bylines for the spines whose author the vault list leaves out. */
      authors: z.record(z.string().refine((title) =>
        beyond.reading.books.some((book) => book.title === title && book.author === null),
      'Only for a listed book with no author in the vault.'), prose()),
    }).strict(),
    off_screen: z.object({ label: prose(), title: prose() }).strict(),
  }).strict(),
  images: z.object({
    // Editorial descriptions only. File discovery never reads these records.
    projects: z.record(z.string().refine((slug) => projects.projects.some((entry) => entry.slug === slug)), prose()),
    experiences: z.record(z.string().refine((slug) => experiences.experiences.some((entry) => entry.slug === slug)), prose()),
  }).strict(),
  archive: z.object({
    location_navigation: prose(),
    location_count: template(['location', 'count']),
    image_caption: template(['location', 'date', 'id']),
    date_unknown: prose(),
    previous: prose(),
    next: prose(),
    close: prose(),
  }).strict(),
  /*
   * Contact copy. Every string is prose(), which forbids digits -- so the field
   * limits are never named in copy. "Longer than the form accepts" is the
   * digit-free way to say the same thing, and the actual numbers live in
   * src/lib/contact.ts where they belong.
   *
   * The error keys match ERROR_CODES in src/lib/contact.ts exactly. A code with
   * no copy string would render an empty message, so the two are asserted
   * against each other in tests/contact-content.test.ts.
   */
  contact: z.object({
    title: prose(),
    intro: prose(),
    form_label: prose(),
    name_label: prose(),
    email_label: prose(),
    organisation_label: prose(),
    optional: prose(),
    message_label: prose(),
    required: prose(),
    submit: prose(),
    sending: prose(),
    success_title: prose(),
    success_body: prose(),
    another: prose(),
    error_title: prose(),
    summary: prose(),
    direct_label: prose(),
    links_label: prose(),
    agent_label: prose(),
    /* The honeypot's label. Never shown and never announced, but it is a
       published string in the markup, so it lives here like the rest. */
    decoy_label: prose(),
    errors: z.object({
      name_required: prose(),
      name_long: prose(),
      email_required: prose(),
      email_invalid: prose(),
      organisation_long: prose(),
      message_required: prose(),
      message_short: prose(),
      message_long: prose(),
      rejected: prose(),
      too_fast: prose(),
      challenge: prose(),
      too_many: prose(),
      unavailable: prose(),
    }).strict(),
  }).strict(),
  statement: z.array(prose()).length(2),
  colophon: z.array(prose(true)).length(3),
  colophon_origin: prose(),
  colophon_italic: prose(),
}).strict();

export const site = SiteSchema.parse(siteData);

/**
 * The two halves of the generated profile projection's role string.
 *
 * display_role is "<degree>, <school>". Both halves are published separately so
 * the header masthead can print them as two metadata lines. Split rather than
 * reformatted: every character still comes from the vault projection.
 */
const roleParts = profile.display_role.split(',').map((part) => part.trim());
export const school = roleParts.at(-1) ?? '';
if (roleParts.length < 2 || school === '') {
  throw new Error('profile.display_role must be "<degree>, <school>".');
}

/**
 * The degree, from the same generated projection. The header masthead prints it
 * on its own line above the school.
 */
export const major = roleParts.slice(0, -1).join(', ');

function validPaletteTemplate(value: string): boolean {
  return !value.includes('#') && (value.match(/\{stock\}/g) ?? []).length === 1 &&
    (value.match(/\{ink\}/g) ?? []).length === 1 &&
    !/[{}]/.test(value.replace('{stock}', '').replace('{ink}', ''));
}

