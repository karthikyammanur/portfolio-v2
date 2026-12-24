import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { basename, extname, join } from 'node:path';
import projects from '../content/projects.json';
import experiences from '../content/experiences.json';
import site from '../content/site.json';
import { projectImageHref } from '../src/lib/project-image.ts';

describe('local evidence assets', () => {
  it.each([
    ['https://live.example', 'https://demo.example', 'https://repo.example', 'https://live.example'],
    [null, 'https://demo.example', 'https://repo.example', 'https://demo.example'],
    [null, null, 'https://repo.example', 'https://repo.example'],
    [null, null, null, undefined],
  ] as const)('selects the image destination in priority order: %s / %s / %s', (live, demo, repo, expected) => {
    expect(projectImageHref({ live_url: live, demo_video: demo, repo })).toBe(expected);
  });

  it('keeps experience entries text-only, including entries whose source image is retained', () => {
    const html = readFileSync('dist/client/experience/index.html', 'utf8');
    const images = html.match(/<img\b[^>]*>/g) ?? [];
    expect(images).toHaveLength(1);
    expect(images[0]).toContain(site.page_plates.experience.alt);
    expect(html).not.toContain('data-local-image');
  });
  for (const [kind, entries, count, imageless] of [
    ['projects', projects.projects, 15,
      ['dsa-in-c-plus-plus', 'gpu-kernel-verification-research', 'portfolio-site', 'whack-a-mole-arduino']],
    ['experiences', experiences.experiences, 6,
      ['community-involvement', 'irvl-robotics-research', 'sukha-foundation']],
  ] as const) {
    it(`${kind}: files identify published entries and have editorial descriptions`, () => {
      const files = readdirSync(`src/assets/${kind}`);
      const slugs = files.map((file) => basename(file, extname(file)));
      expect(files).toHaveLength(count);
      expect(new Set(slugs).size).toBe(files.length);
      expect(Object.keys(site.images[kind]).sort()).toEqual([...slugs].sort());
      for (const [index, file] of files.entries()) {
        expect(entries.some((entry) => entry.slug === slugs[index]), file).toBe(true);
        expect(statSync(join('src/assets', kind, file)).size, file).toBeLessThan(1_000_000);
      }
      expect(entries.filter((entry) => !slugs.includes(entry.slug)).map((entry) => entry.slug).sort())
        .toEqual([...imageless]);
    });
  }

  it('uses local optimized pictures only on records, with the image in the title band', () => {
    const slugs = readdirSync('src/assets/projects').map((file) => basename(file, extname(file)));
    for (const project of projects.projects) {
      const html = readFileSync(`dist/client/projects/${project.slug}/index.html`, 'utf8');
      const images = [...html.matchAll(/<figure\b[^>]*data-local-image[\s\S]*?<\/figure>/g)];
      expect(images, project.slug).toHaveLength(slugs.includes(project.slug) ? 1 : 0);
      if (images.length) {
        const picture = images[0]![0];
        expect(picture).toContain('type="image/avif"');
        expect(picture).toContain('type="image/webp"');
        expect(picture).toContain('srcset=');
        expect(picture).toContain('/_astro/');
        expect(picture).not.toContain('res.cloudinary.com');
        expect(html.indexOf(picture)).toBeLessThan(html.indexOf('id="record-metadata"'));
        expect(picture).toContain('<figcaption');
      }
    }
    for (const route of ['', 'projects/']) {
      expect(readFileSync(`dist/client/${route}index.html`, 'utf8')).not.toContain('data-local-image');
    }
  });

  it('keeps the imageless arcade project demo as a link', () => {
    const html = readFileSync('dist/client/projects/whack-a-mole-arduino/index.html', 'utf8');
    expect(html).toContain('href="https://youtu.be/YaHGjrEYhBc"');
    expect(html).not.toContain('<iframe');
    expect(html).not.toContain('data-local-image');
  });
});
