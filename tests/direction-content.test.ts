/**
 * Gate 8 -- the direction band says what the vault says, not something better.
 *
 * content/direction.json feeds the index page's "03 / CURRENT" band. It is the
 * one output on this site where the CONFIDENCE LANGUAGE is the content: the
 * vault says CUDA is at "Reading stage. No kernels written yet." and the site
 * has to say that too. Rewriting it into something that sounds more
 * accomplished would be a claim the author never made.
 *
 * That is a real risk rather than a theoretical one -- "reading stage, no
 * kernels written yet" is exactly the phrase a well-meaning edit rounds up to
 * "learning CUDA". So the assertion below is a literal string match, and it is
 * meant to be annoying to change.
 *
 * The other assertions guard the two extraction traps this file walked into:
 * a header row emitted as data, and a three-paragraph section truncated to one.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const DIRECTION = join(resolve(process.cwd()), 'content', 'direction.json');

interface LearningTopic {
  readonly topic: string;
  readonly status: string;
}

interface Direction {
  readonly core: string;
  readonly second_track: string;
  readonly second_track_items: string[];
  readonly currently_learning: LearningTopic[];
  readonly summary: string;
}

function load(): Direction {
  if (!existsSync(DIRECTION)) {
    throw new Error('content/direction.json is missing -- run `pnpm extract` first.');
  }
  return JSON.parse(readFileSync(DIRECTION, 'utf8')) as Direction;
}

const direction = load();

describe('direction content', () => {
  it('keeps the CUDA stage language exactly as the vault writes it', () => {
    const cuda = direction.currently_learning.find((entry) => entry.topic === 'CUDA');

    expect(cuda, 'no "CUDA" row in currently_learning').toBeDefined();
    expect(
      cuda?.status,
      'The vault says CUDA is at "Reading stage. No kernels written yet." and the site ' +
        'says so too.\n\n' +
        'If extraction now smooths, truncates, or re-words this, fix the extraction -- do ' +
        'not update this expectation to match. The hedge IS the content. This is the same ' +
        'rule that drops [unverified] metrics rows: the vault\'s confidence language is ' +
        'data, not prose to tidy.',
    ).toBe('Reading stage. No kernels written yet.');
  });

  it('carries every learning topic, in vault order', () => {
    expect(
      direction.currently_learning.map((entry) => entry.topic),
      'The "Currently learning" table in 03 Interests.md has three rows and their order ' +
        'is editorial. Extraction preserves it.',
    ).toEqual(['GPU architecture', 'CUDA', 'Method']);

    for (const entry of direction.currently_learning) {
      expect(entry.status.trim(), `${entry.topic} has an empty status`).not.toBe('');
    }
  });

  it('does not emit the table header as a learning topic', () => {
    // twoColumnRows() skips the header by name. fieldTable() would not have --
    // it only filters cells literally called "Field" or "Platform".
    const headers = direction.currently_learning.filter(
      (entry) => entry.topic.toLowerCase() === 'topic' || entry.status.toLowerCase() === 'status',
    );

    expect(
      headers,
      'The "| Topic | Status |" header row leaked into the data. See twoColumnRows() in ' +
        'scripts/extract-vault.ts.',
    ).toEqual([]);
  });

  it('keeps all three paragraphs of the Current direction summary', () => {
    // firstParagraph() would return only the first and silently drop the rest,
    // including the sentence naming the first hardware-heavy semester.
    expect(
      direction.summary,
      'The summary lost its later paragraphs. "## Current direction" in 00 Main.md runs ' +
        'to three; sectionProse() keeps them all, firstParagraph() would not.',
    ).toContain('Fall 2026');

    expect(direction.summary.split('\n\n').length, 'expected three paragraphs').toBe(3);
    expect(
      direction.summary.trimEnd().endsWith('---'),
      'the horizontal rule ending the section leaked into the prose',
    ).toBe(false);
  });

  it('carries the core direction and the second track', () => {
    expect(direction.core).toContain('inference optimization');
    expect(direction.second_track_items.length, 'second track has no bullet items').toBeGreaterThan(
      0,
    );
    for (const item of direction.second_track_items) {
      expect(item.startsWith('-'), `bullet marker leaked into "${item}"`).toBe(false);
    }
  });
});
