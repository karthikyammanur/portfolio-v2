import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { extractBeyond } from '../scripts/beyond.ts';
import { BeyondSchema } from '../scripts/schema.ts';
import beyond from '../content/beyond.json';
import site from '../content/site.json';
import { publicRoutes } from '../src/lib/public-routes.ts';

// Synthetic hub: private canaries never come from the author's actual food details.
const hub = `## Sports and games
| Activity | Detail |
|---|---|
| Chess | A favorite |
| Table tennis | Played competitively |
| 8-ball pool | Plays regularly |
| Gym | leaner |
| Unknown future row | private canary |
## Music
### Ranked albums
| Rank | Album | Artist |
|---|---|---|
| 1 | *First album* | First artist |
| 2 | *Second album* | Second artist |
### Other favorites
- *Another album* — Another artist

Leans toward dark alt-R&B and hip-hop.
### Playing and live
- Used to play guitar
- Loves concerts. Seen so far: A performer
## Film and TV
**All-time #1: A film.**

Also loves: Another film.

Does not watch much TV currently. Recent standout: A show.

TRON influenced the old [[Portfolio Site]]. Private source annotation.
## Reading
**All-time favorite: *A book* by An author.** Describes it as the most inspirational
book he has read; his Common App essay was based on it.

Also read: Another book.
## Food
- pineapple and kiwi
- private food canary
## Travel
Standout trips so far: **A city**. Wants to visit somewhere this year.

The [[Portfolio Site]] holds a photo archive. Source-only archive inventory.
## Languages
English and some Spanish.
## Community
Private cross-links are not part of this projection.
`;

it('projects tables and named prose without food, gym, unknown rows, or source annotations', () => {
  const result = extractBeyond(hub);
  expect(result.music.albums.map((album) => album.rank)).toEqual([1, 2]);
  expect(result.music.favorites).toEqual(['Another album: Another artist']);
  expect(result.reading[0]).toContain('my Common App essay was based on it');
  expect(result.games.map((game) => game.name)).toEqual(['Chess', 'Table tennis', '8-ball pool']);
  expect(JSON.stringify(result)).not.toMatch(/pineapple|kiwi|leaner|canary|annotation|inventory|cross-links|TRON/i);
  expect(extractBeyond(hub.replace('pineapple and kiwi', 'ANY private food content'))).toEqual(result);
  expect(extractBeyond(hub.replace('leaner', 'ANY private training goal'))).toEqual(result);
});

it('fails closed when a table, required row, or selected paragraph changes shape', () => {
  for (const [before, after] of [
    ['| Rank | Album | Artist |', '| Position | Record | Musician |'],
    ['| 2 | *Second album*', '| 3 | *Second album*'],
    ['| Chess | A favorite |', '| New activity | A favorite |'],
    ['Leans toward ', 'Likes '],
    ['## Languages', '## Removed'],
    ['First artist', '[unverified] First artist'],
  ]) expect(() => extractBeyond(hub.replace(before!, after!))).toThrow();
});

it('removes personal asides while preserving favorites, reading and sporting achievements', () => {
  const result = extractBeyond(hub.replace('Another artist\n', 'Another artist (one of his most-loved albums)\n')
    .replace('Used to play guitar\n', 'Used to play guitar, not much anymore\n')
    .replace('Played competitively', 'Competitive. Reached Under-18 Nationals level. Did not place or rank. Not currently playing.'));
  expect(result.music.favorites).toEqual(['Another album: Another artist']);
  expect(result.music.live[0]).toBe('I used to play guitar.');
  expect(result.reading[1]).toBe('Another book.');
  expect(result.film[2]).toBe('Recent standout: A show.');
  expect(result.games[1]?.detail).toBe('Competitive. Reached Under-18 Nationals level.');
});

it('accepts the committed projection and rejects extra private fields', () => {
  expect(BeyondSchema.safeParse(beyond).success).toBe(true);
  expect(BeyondSchema.safeParse({ ...beyond, food: 'private' }).success).toBe(false);
  expect(beyond.music.albums.map((album) => album.title)).toEqual(['i met you when i was 18.', 'Dawn FM', 'Trilogy']);
  expect(beyond.games.find((game) => game.name === 'Table tennis')?.detail).toBe('Competitive. Reached Under-18 Nationals level.');
  expect(beyond.reading[0]).toContain('Common App essay');
});

it('publishes Beyond in the sitemap and Lighthouse matrix', () => {
  expect(publicRoutes).toContain('/beyond');
  expect(JSON.parse(readFileSync('lighthouserc.json', 'utf8')).ci.collect.url).toContain('http://localhost:4323/beyond/');
});

it('states the design origin exactly once per built page, in the shared colophon only', () => {
  for (const route of publicRoutes) {
    const file = route === '/contact' ? '.astro/server-pages/contact/index.html'
      : `dist/client${route === '/' ? '' : route}/index.html`;
    const html = readFileSync(file, 'utf8');
    expect(html.match(/House of Balloons/g), route).toHaveLength(1);
    const footer = html.match(/<footer\b[\s\S]*?<\/footer>/)?.[0];
    expect(footer?.replace(/&#39;/g, "'"), route).toContain(site.colophon_origin);
    expect(html.match(/<main\b[\s\S]*?<\/main>/)?.[0], route).not.toContain('House of Balloons');
  }
});
