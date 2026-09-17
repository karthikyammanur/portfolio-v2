/** The hub is mixed tables and prose. Read only named public sections and rows. */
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
  return raw.replace(/\*\*|\*/g, '').replace(/\s*\u2014\s*/g, ': ').replace(/\s+/g, ' ').trim();
}

function paragraphs(raw: string): string[] {
  return raw.split(/\n\s*\n/).map(plain).filter(Boolean);
}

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

function bullets(raw: string): string[] {
  return raw.split('\n').filter((line) => line.startsWith('- ')).map((line) => plain(line.slice(2)));
}

export function extractBeyond(body: string) {
  const music = section(body, 'Music');
  const sports = table(section(body, 'Sports and games'), ['Activity', 'Detail']);
  const favoriteSection = section(music, 'Other favorites', 3);
  const film = section(body, 'Film and TV').split(/\n\s*\n/)
    .filter((paragraph) => /^(?:\*\*All-time #1:|Also loves:|Does not watch)/.test(paragraph)).map(plain);
  const reading = paragraphs(section(body, 'Reading'));
  // Prefix selection is deliberate: no catch-all paragraph copy from this hub.
  const select = (items: string[], prefix: string): string => {
    const matches = items.filter((item) => item.startsWith(prefix));
    if (matches.length !== 1) throw new Error(`Beyond: expected one paragraph starting ${prefix}`);
    return matches[0]!;
  };
  return BeyondSchema.parse({
    music: {
      albums: table(section(music, 'Ranked albums', 3), ['Rank', 'Album', 'Artist'])
        .map(([rank, title, artist]) => ({ rank: Number(rank), title, artist })),
      favorites: bullets(favoriteSection).map((text) => text.replace(/\s*\(one of (?:his|my) most-loved albums\)/i, '')),
      lean: select(paragraphs(favoriteSection), 'Leans toward ').replace(/^Leans/, 'I lean'),
      live: bullets(section(music, 'Playing and live', 3)).map((text) => text
        .replace(/^Used to play guitar(?:, not much anymore)?\.?$/, 'I used to play guitar.')
        .replace(/^Loves concerts\. Seen so far:/, "I love concerts. So far, I've seen:")),
    },
    film: [
      select(film, 'All-time #1:').replace('All-time #1:', 'My favorite film is'),
      select(film, 'Also loves:').replace('Also loves:', 'I also love:'),
      select(film, 'Does not watch').replace(/^Does not watch[^.]*\.\s*/, ''),
    ],
    reading: [
      select(reading, 'All-time favorite:').replace('All-time favorite:', 'My favorite book is')
        .replace('Describes it as the most inspirational book he has read; his', "It's the most inspirational book I've read; my"),
      select(reading, 'Also read:').replace(/^Also read:\s*/, ''),
    ],
    games: ['Chess', 'Table tennis', '8-ball pool'].map((name) => {
      const matches = sports.filter((row) => row[0] === name);
      if (matches.length !== 1) throw new Error(`Beyond: expected one activity ${name}`);
      return { name, detail: matches[0]![1]!.replace(/^Plays regularly$/, 'I play regularly.')
        .replace(/\s*Did not place or rank\./i, '').replace(/\s*Not currently playing\./i, '') };
    }),
    travel: select(paragraphs(section(body, 'Travel').split(/\n\s*\n/)[0]!), 'Standout trips so far:')
      .replace('Wants to visit', 'I want to visit'),
    languages: plain(section(body, 'Languages')),
  });
}
