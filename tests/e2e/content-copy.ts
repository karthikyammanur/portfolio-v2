import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page } from '@playwright/test';
import site from '../../content/site.json' with { type: 'json' };
import projects from '../../content/projects.json' with { type: 'json' };
import experiences from '../../content/experiences.json' with { type: 'json' };
import direction from '../../content/direction.json' with { type: 'json' };
import gallery from '../../content/gallery.json' with { type: 'json' };
import hackathons from '../../content/hackathons.json' with { type: 'json' };
import { readColorTokens } from '../../src/lib/tokens.ts';
import { groupGallery, imageCaption, locationCount } from '../../src/lib/gallery.ts';
import profile from '../../content/profile.json' with { type: 'json' };
import skills from '../../content/skills.json' with { type: 'json' };

/*
 * The composed strings, derived the same way src/lib/site.ts derives them.
 * Duplicated rather than imported: that module imports JSON without an import
 * attribute, which Astro's bundler resolves and Playwright's loader does not.
 */
const roleParts = profile.display_role.split(',').map((part) => part.trim());
const school = roleParts.at(-1)!;
const major = roleParts.slice(0, -1).join(', ');
export const heroLines = [...site.hero, site.hero_institution.replace('{school}', school)];

const normalize = (text: string) => text.replace(/\*\*/g, '').replace(/\s+/g, ' ').trim();
const sources: string[] = [];
function strings(value: unknown): void {
  if (typeof value === 'string') sources.push(normalize(value));
  else if (Array.isArray(value)) value.forEach(strings);
  else if (value !== null && typeof value === 'object') Object.values(value).forEach(strings);
}
for (const file of readdirSync('content').filter((file) => file.endsWith('.json'))) {
  strings(JSON.parse(readFileSync(join('content', file), 'utf8')));
}
/*
 * Formatting of content is allowed; no authored prose is introduced here.
 *
 * The hero's third line, the header's joined location line, and each skills
 * group's joined entry line are all COMPOSED from generated values at render
 * time, so their exact rendered form is registered here the same way the
 * project stack strings above already are.
 */
sources.push(normalize(heroLines.join(' ')), school, major,
  [profile.display_location, profile.display_relocation].join(` ${site.shell.navigation_separator} `),
  ...skills.categories.map((category) => category.skills.join(' \u00b7 ')),
  `${site.edition} / ${site.edition_date}`,
  `${hackathons.hackathons.length} ${site.hackathons.events}`,
  ...hackathons.hackathons.filter((event) => event.team_size !== null).map((event) =>
    [`${site.work.team_size} / ${event.team_size}`, event.team_size_note].filter((part) => part !== null).join(' ')),
  `${site.index_labels.figure} / ${site.index_plate.caption}`,
  `${projects.projects.length} ${site.work.records}`,
  `${site.work.figure} / ${site.index_plate.caption}`,
  direction.currently_learning.map((entry) => `${entry.topic} / ${entry.status}`).join(' '),
  ...projects.projects.flatMap((project) => [
    project.stack_primary.join(' · '),
    project.stack.join(' · '),
    [String(project.team_size), project.team_size_note].filter((part) => part !== null).join(' '),
    ...project.metrics.filter((metric) => metric.tag.toLowerCase().startsWith('estimated'))
      .map((metric) => site.work.estimated_value.replace('{value}', metric.value)),
  ]),
  ...projects.projects.map((_, index) => `${site.work.record_label} / ${String(index + 1).padStart(2, '0')}`),
  // /experience: the role count and the per-role stack string. Both are
  // formatting of generated values, the same shape as the project lines above.
  `${experiences.experiences.length} ${site.experience.roles}`,
  ...experiences.experiences.map((experience) => experience.stack.join(' · ')));
for (const location of groupGallery(gallery.images)) {
  sources.push(location.label, locationCount(site.archive.location_count, location),
    `${location.label} / ${site.shell.navigation.archive}`);
}
sources.push(...gallery.images.map((image) =>
  imageCaption(site.archive.image_caption, image, site.archive.date_unknown)));
const tokens = readColorTokens();
const stock = tokens.find((token) => token.name === 'paper')!;
const ink = tokens.find((token) => token.name === 'ink')!;
for (const register of ['paper', 'plate'] as const) {
  sources.push(site.shell.palettes[register].replace('{stock}', stock[register].hex).replace('{ink}', ink[register].hex));
}

export async function expectJsonCopy(page: Page): Promise<void> {
  const published = await page.evaluate(() => {
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    const text: string[] = [document.title];
    while (walker.nextNode()) {
      if (!walker.currentNode.parentElement?.closest('script,style')) text.push(walker.currentNode.textContent ?? '');
    }
    for (const element of document.querySelectorAll('[aria-label],[alt],[title]')) {
      for (const attribute of ['aria-label', 'alt', 'title']) {
        const value = element.getAttribute(attribute);
        if (value !== null) text.push(value);
      }
    }
    return text;
  });
  const unknown = published.map(normalize).filter((text) => /[a-z]/i.test(text) &&
    !sources.some((source) => source.includes(text)));
  expect(unknown, 'Published copy without a JSON source or explicitly derived value').toEqual([]);
}
