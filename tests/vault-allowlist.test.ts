/**
 * Gate 7 -- content/vault/ holds the allowlist and nothing else.
 *
 * content/vault/ is GITIGNORED and never committed -- it is the source, and it
 * holds the phone number, the student ID, the GPAs, the transcript detail, and
 * the client name. So this test is not protecting a published directory.
 *
 * It protects the authoring machine instead. scripts/sync-vault.ts copies an
 * allowlist and never walks anything else, so no bug in it can pull a private
 * note across; this is the second lock on that, and it runs against what is
 * actually on disk. A widened allowlist that started dragging in
 * "05 Applications.md" would be caught here, before that note ever had a chance
 * to reach a generated file.
 *
 * SKIPPED when there is no vault. That is the normal state in CI and in any
 * clean clone, and it is not a failure -- there is simply nothing local to
 * check. tests/no-private-leaks.test.ts is the gate that always runs.
 *
 * It asserts shape, not content: exactly the five hub notes and the two
 * directories, markdown only, and no directory nesting. Anything the allowlist
 * would not have produced fails here, including a file nobody thought to name.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, statSync, existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

const VAULT = join(resolve(process.cwd()), 'content', 'vault');

/** Mirrors ALLOWED_FILES / ALLOWED_DIRS in scripts/sync-vault.ts. */
const ALLOWED_FILES: readonly string[] = [
  '00 Main.md',
  '01 Experiences.md',
  '02 Projects.md',
  '03 Interests.md',
  '04 Beyond Work.md',
];
const ALLOWED_DIRS: readonly string[] = ['experiences', 'projects'];

/**
 * Named only so the failure message can be specific when one of them turns up.
 * The real defense is the allowlist above -- this list is a courtesy, not a
 * filter, and a private note that is not on it still fails the shape check.
 */
const KNOWN_PRIVATE: readonly string[] = [
  '99 Private - Application Answers.md',
  '05 Applications.md',
  'CLAUDE.md',
  'kv_namespaces.md',
];

const hasVault = existsSync(VAULT);

describe.skipIf(!hasVault)('vault allowlist', () => {
  it('holds exactly the allowlisted top-level entries', () => {
    const entries = readdirSync(VAULT)
      .filter((entry) => entry !== '.gitkeep')
      .sort();
    const expected = [...ALLOWED_FILES, ...ALLOWED_DIRS].sort();

    expect(
      entries,
      'content/vault/ does not match the allowlist in scripts/sync-vault.ts.\n\n' +
        'A file here is one `pnpm extract` away from the generated JSON, which IS ' +
        'committed. Widen ALLOWED_FILES or ALLOWED_DIRS in ' +
        'scripts/sync-vault.ts deliberately, and update this test, or run ' +
        '`pnpm sync:vault` to bring the directory back in line.',
    ).toEqual(expected);
  });

  it('holds only markdown, only one level deep', () => {
    const violations: string[] = [];

    for (const dir of ALLOWED_DIRS) {
      const full = join(VAULT, dir);
      if (!existsSync(full)) {
        violations.push(`${dir}/ is missing`);
        continue;
      }
      for (const entry of readdirSync(full).sort()) {
        const path = join(full, entry);
        if (statSync(path).isDirectory()) {
          violations.push(`${dir}/${entry}/ is a directory; the sync is one level deep`);
          continue;
        }
        if (!entry.endsWith('.md')) {
          violations.push(`${dir}/${entry} is not markdown`);
        }
      }
    }

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Unexpected entr(ies) in content/vault/:\n\n${violations.join('\n')}\n\n` +
            'scripts/sync-vault.ts copies .md files only, one level deep. Anything else ' +
            'arrived by hand.',
    ).toEqual([]);
  });

  it('carries none of the known private notes at any depth', () => {
    const found: string[] = [];

    const walk = (dir: string, prefix: string): void => {
      for (const entry of readdirSync(dir).sort()) {
        const path = join(dir, entry);
        const label = prefix === '' ? entry : `${prefix}/${entry}`;
        if (statSync(path).isDirectory()) {
          walk(path, label);
          continue;
        }
        if (KNOWN_PRIVATE.includes(entry)) found.push(label);
      }
    };
    walk(VAULT, '');

    expect(
      found,
      found.length === 0
        ? ''
        : `Private note(s) pulled in by the sync:\n\n${found.join('\n')}\n\n` +
            'Remove them and re-run `pnpm sync:vault`. Do not widen the allowlist to ' +
            'accommodate one of these.',
    ).toEqual([]);
  });
});
