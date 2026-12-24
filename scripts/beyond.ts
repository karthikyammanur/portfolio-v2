/**
 * The hub is mixed tables, prose, and private notes. Two rules keep it safe:
 *
 *   1. Prose comes only from `## On the site`, which is written for visitors in
 *      the first person. It is copied as written, never reworded here.
 *   2. Lists come only from the named reference rows below. There is no
 *      catch-all copy, and anything that changes shape fails the build.
 */
import { BeyondSchema } from './schema.ts';

function section(body: string, heading: string, level = 2): string {
  const lines = body.split(/\r?\n/);
  const start = lines.findIndex((line) => line.trim() === `${'#'.repeat(level)} ${heading}`);
  if (start < 0) throw new Error(`Beyond: missing section ${heading}`);
  const end = lines.findIndex((line, index) => index > start && new RegExp(`^#{1,${level}} `).test(line));
  return lines.slice(start + 1, end < 0 ? undefined : end).join('\n').trim();
}

function plain(raw: string): string {
  if (/\[\[(.*?)\]\]|\[(?:unverified|missing)\]/i.test(raw)) {
    throw new Error('Beyond: unresolved link or unpublished annotation in selected text');
  }
  return raw.replace(/\*\*|\*/g, '').replace(/\s+/g, ' ').trim();
}

/** Paragraphs with their markup intact, so only the selected ones reach plain(). */
function chunks(raw: string): string[] {
  return raw.split(/\n\s*\n/).map((text) => text.replace(/\s+/g, ' ').trim()).filter(Boolean);
}

const paragraphs = (raw: string): string[] => chunks(raw).map(plain);

function table(raw: string, header: string[]): string[][] {
  const rows = raw.split('\n').filter((line) => line.trim().startsWith('|')).map((line) =>
    line.trim().slice(1, -1).split('|').map((cell) => plain(cell)));
  if (JSON.stringify(rows[0]) !== JSON.stringify(header) ||
      !rows[1]?.every((cell) => /^:?-{2,}:?$/.test(cell)) ||
      rows.slice(2).some((row) => row.length !== header.length)) {
    throw new Error(`Beyond: expected table ${header.join(' / ')}`);
  }
  return rows.slice(2);
}

/** Source bullets, wrapped lines included, with their markup intact. */
function bullets(raw: string): string[] {
  return raw.split(/^- /m).slice(1).map((item) => item.split(/\n\s*\n/)[0]!.replace(/\s+/g, ' ').trim());
}

function capture(text: string, pattern: RegExp, what: string): string[] {
  const match = pattern.exec(text);
  if (match === null) throw new Error(`Beyond: expected ${what}`);
  return match.slice(1).map((group) => group === undefined ? group : plain(group)) as string[];
}

/** The one reference paragraph or bullet that starts with a known label. */
function after(items: string[], prefix: string): string {
  const matches = items.filter((item) => item.startsWith(prefix));
  if (matches.length !== 1) throw new Error(`Beyond: expected one entry starting ${prefix}`);
  return plain(matches[0]!.slice(prefix.length)).replace(/\.$/, '');
}

/** "A, B (note), and C" as a list. A comma inside parentheses does not split. */
function names(list: string): string[] {
  return list.split(/,\s*(?![^(]*\))/).map((name) => name.replace(/^and\s+/, '').trim()).filter(Boolean);
}

/** "Title (Author)", or "Author's original Title stories" for a collection. */
function book(entry: string): { title: string; author: string | null } {
  const collection = /^(.+?)['\u2019]s original (.+) stories$/.exec(entry);
  if (collection) return { title: collection[2]!, author: collection[1]! };
  const credited = /^(.+?)\s*\((.+)\)$/.exec(entry);
  return credited ? { title: credited[1]!, author: credited[2]! } : { title: entry, author: null };
}

export function extractBeyond(body: string) {
  const site = section(body, 'On the site');
  const prose = (heading: string) => paragraphs(section(site, heading, 3));
  const only = (heading: string): string => {
    const found = prose(heading);
    if (found.length !== 1) throw new Error(`Beyond: expected one paragraph under ${heading}`);
    return found[0]!;
  };
  const music = section(body, 'Music');
  const film = chunks(section(body, 'Film and TV'));
  const reading = chunks(section(body, 'Reading'));

  const [favoriteBook, favoriteAuthor] = capture(reading.join('\n'),
    /^\*\*All-time favorite: \*(.+?)\* by (.+?)\.\*\*/m, 'an all-time favorite book');

  return BeyondSchema.parse({
    intro: paragraphs(site.split(/^### /m)[0]!)[0],
    photos: only('Photos'),
    music: {
      prose: prose('Music'),
      albums: table(section(music, 'Ranked albums', 3), ['Rank', 'Album', 'Artist']).map(([rank, title, credit]) => {
        const [artist, note] = capture(credit!, /^(.+?)(?:\s*\((.+)\))?$/, 'an album artist');
        return { rank: Number(rank), title, artist, note: note ?? null };
      }),
      favorites: bullets(section(music, 'Other favorites', 3)).map((item) => {
        const [title, artist] = capture(item, /^\*(.+?)\*\s*\u2014\s*(.+)$/, 'a favorite as *Title*, a dash, and an artist');
        return { title, artist };
      }),
      concerts: names(after(bullets(section(music, 'Playing and live', 3)), 'Loves concerts. Seen so far:')),
    },
    film: {
      prose: only('Film and TV'),
      // Rush Hour is already in the prose, as the comfort pick.
      favorites: names(after(film, 'Also loves:'))
        .map((title) => title.replace(/\s*\(.+\)$/, '')).filter((title) => title !== 'Rush Hour'),
      recent: capture(film.join('\n'), /\bRecent standouts: (.+?)\.$/m, 'recent standouts')[0]!.split(/,\s*(?:and\s+)?|\s+and\s+/),
    },
    reading: {
      prose: only('Reading'),
      books: [{ title: favoriteBook, author: favoriteAuthor }, ...names(after(reading, 'Also read:')).map(book)],
    },
    off_screen: bullets(section(site, 'Off the screen', 3)).map((item) => {
      const [name, detail] = capture(item, /^\*\*(.+?):\*\*\s*(.+)$/, 'an activity as **Name:** detail');
      return { name, detail };
    }),
  });
}
