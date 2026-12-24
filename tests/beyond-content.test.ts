import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { extractBeyond } from '../scripts/beyond.ts';
import { BeyondSchema } from '../scripts/schema.ts';
import beyond from '../content/beyond.json';
import site from '../content/site.json';
import { publicRoutes } from '../src/lib/public-routes.ts';

// Synthetic hub: private canaries never come from the author's actual food details.
const hub = `## On the site
The visitor intro,
wrapped once.

A second intro paragraph canary.
### Photos
I take photos.
### Music
I listen to records.

I go to concerts.
### Film and TV
I watch films.
### Reading
I read books.
### Off the screen
- **Lifting:** I lift. Two plates,
  for a few reps.
- **Table tennis:** I played.
- **Chess:** A hobby.
- **Pool:** I play.
- **Pickleball:** Casually.

## Sports and games
| Activity | Detail |
|---|---|
| Chess | reference canary |
| Gym | Training toward getting leaner. Bench press PR: two plates (225 lb) for a few reps. |
| Unknown future row | private canary |
## Music
### Ranked albums
| Rank | Album | Artist |
|---|---|---|
| 1 | *First album* | First artist (all-time favorite) |
| 2 | *Second album* | Second artist |
| 3 | *Third, with a comma* | Third artist |
| 4 | *Fourth album* | Fourth artist |
| 5 | *Fifth album* | Fifth artist |
### Other favorites
- *Another album* \u2014 Another artist

Leans toward a genre canary.
### Playing and live
- Used to play guitar canary
- Loves concerts. Seen so far: A performer, The Second
## Film and TV
**All-time #1: A film.**

Also loves: Rush Hour (comfort movie), Dated Film (2009),
Part I and Part II, and Last Film.

Does not watch much TV currently. Recent standouts: Show One and Show Two.

TRON influenced the old [[Portfolio Site]]. Private source annotation.
## Reading
**All-time favorite: *A book* by An author.** Describes it as the best book canary.

Also read: Second Book (Second Author), Some Writer's original Detective stories,
Bare Title.
## Food
- pineapple and kiwi
- private food canary
## Travel
Standout trips so far: canary.
`;

it('maps On the site prose as written and lists from the named reference rows', () => {
  expect(extractBeyond(hub)).toEqual({
    intro: 'The visitor intro, wrapped once.',
    photos: 'I take photos.',
    music: {
      prose: ['I listen to records.', 'I go to concerts.'],
      albums: [
        { rank: 1, title: 'First album', artist: 'First artist', note: 'all-time favorite' },
        { rank: 2, title: 'Second album', artist: 'Second artist', note: null },
        { rank: 3, title: 'Third, with a comma', artist: 'Third artist', note: null },
        { rank: 4, title: 'Fourth album', artist: 'Fourth artist', note: null },
        { rank: 5, title: 'Fifth album', artist: 'Fifth artist', note: null },
      ],
      favorites: [{ title: 'Another album', artist: 'Another artist' }],
      concerts: ['A performer', 'The Second'],
    },
    film: {
      prose: 'I watch films.',
      favorites: ['Dated Film', 'Part I and Part II', 'Last Film'],
      recent: ['Show One', 'Show Two'],
    },
    reading: {
      prose: 'I read books.',
      books: [
        { title: 'A book', author: 'An author' }, { title: 'Second Book', author: 'Second Author' },
        { title: 'Detective', author: 'Some Writer' }, { title: 'Bare Title', author: null },
      ],
    },
    off_screen: [
      { name: 'Lifting', detail: 'I lift. Two plates, for a few reps.' },
      { name: 'Table tennis', detail: 'I played.' }, { name: 'Chess', detail: 'A hobby.' },
      { name: 'Pool', detail: 'I play.' }, { name: 'Pickleball', detail: 'Casually.' },
    ],
  });
});

it('keeps food, the whole Gym row, unknown rows, and source annotations out', () => {
  const result = extractBeyond(hub);
  expect(JSON.stringify(result)).not.toMatch(/pineapple|kiwi|leaner|225|canary|annotation|TRON/i);
  expect(extractBeyond(hub.replace('pineapple and kiwi', 'ANY private food content'))).toEqual(result);
  expect(extractBeyond(hub.replace('getting leaner', 'ANY private training goal'))).toEqual(result);
});

it('fails closed when a section, table, or selected row changes shape', () => {
  for (const [before, after] of [
    ['## On the site', '## Notes'],
    ['### Off the screen', '### Removed'],
    ['- **Lifting:** I lift.', '- Lifting, I lift.'],
    ['I read books.', 'I read books.\n\nAn unplanned second paragraph.'],
    ['I read books.', 'I read [[books]].'],
    ['| Rank | Album | Artist |', '| Position | Record | Musician |'],
    ['| 2 | *Second album*', '| 3 | *Second album*'],
    ['| 5 | *Fifth album* | Fifth artist |\n', ''],
    ['Also loves:', 'Likes:'],
    ['Recent standouts:', 'Lately:'],
    ['| First artist', '| [unverified] First artist'],
  ]) {
    expect(hub, before).toContain(before!);
    expect(() => extractBeyond(hub.replace(before!, after!)), before).toThrow();
  }
});

it('accepts the committed projection and rejects extra private fields', () => {
  expect(BeyondSchema.safeParse(beyond).success).toBe(true);
  expect(BeyondSchema.safeParse({ ...beyond, food: 'private' }).success).toBe(false);
  expect(beyond.music.albums.map((album) => album.title)).toEqual(
    ['i met you when i was 18.', 'Trilogy', 'Octane', 'More Life', 'Honestly, Nevermind']);
  expect(beyond.film.favorites).not.toContain('Rush Hour');
  expect(beyond.reading.books[0]).toEqual({ title: 'Shoe Dog', author: 'Phil Knight' });
  for (const { title, author } of beyond.reading.books) {
    expect(author ?? Reflect.get(site.beyond.reading.authors, title), title).toBeTruthy();
  }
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
