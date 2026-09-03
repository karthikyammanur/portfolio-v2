/**
 * Gate 4 -- no private strings in generated content.
 *
 * The vault holds a phone number, a student ID, a GPA, and the name of a bank
 * client. None of them may reach a page or an MCP tool response.
 *
 * The extractor's actual defense is an allowlist: content/*.json is built from
 * explicit field literals in scripts/extract-vault.ts, never from a spread of
 * frontmatter, so a private field has no code path out of the vault. This test
 * is the proof that the allowlist holds. It checks the OUTPUT rather than
 * reviewing the extractor, because the extractor will be edited and this file
 * will not.
 *
 * TO PROVE THIS GATE IS LIVE: in scripts/extract-vault.ts, find the commented
 * `client: fm.client,` line in the experience output literal, uncomment it, and
 * run `pnpm extract && pnpm test`. This test must fail, naming
 * content/experiences.json. Re-comment the line afterward.
 *
 * content/vault/ is excluded: it is the SOURCE, and it legitimately contains
 * all four strings. That is the point -- the vault knows them, the output does
 * not.
 *
 * That exclusion is only safe because content/vault/ is GITIGNORED. It holds
 * the phone number, the student ID, the cumulative and per-term GPAs, the
 * transcript detail, and the client name, and this repository is public, so it
 * is never committed. The second test below asserts exactly that -- if someone
 * un-ignores the vault, the exclusion above silently stops being a safe
 * assumption and this file would wave through a real leak.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { join, resolve, relative } from 'node:path';

const ROOT = resolve(process.cwd());
const CONTENT = join(ROOT, 'content');
const VAULT = join(CONTENT, 'vault');

interface Forbidden {
  readonly label: string;
  readonly pattern: RegExp;
}

/**
 * The four strings, as the task specifies them.
 *
 * The bare \b832\b is deliberately broad -- it matches the area code alone, not
 * just the full number. It will also match a coincidental standalone "832" in
 * some future content. That is the correct trade for this gate: a false
 * positive costs a five-second look, a false negative is a privacy incident.
 */
const FORBIDDEN: readonly Forbidden[] = [
  { label: 'phone number', pattern: /\+?1?\s*\(?832\)?[\s.-]*921[\s.-]*8052|\b832\b/ },
  { label: 'student ID', pattern: /\b2021785492\b/ },
  { label: 'GPA', pattern: /\b2\.861\b/ },
  { label: 'client name', pattern: /LINKBANK/i },
];

/** Every generated file under content/, excluding the vault source. */
function generatedFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    if (full === VAULT) continue;
    if (statSync(full).isDirectory()) out.push(...generatedFiles(full));
    else if (entry !== '.gitkeep') out.push(full);
  }
  return out;
}

describe('no private strings in generated content', () => {
  it('emits none of the four forbidden strings', () => {
    expect(
      existsSync(join(CONTENT, 'projects.json')),
      'content/projects.json is missing -- run `pnpm extract` first.',
    ).toBe(true);

    const violations: string[] = [];

    for (const file of generatedFiles(CONTENT)) {
      const rel = relative(ROOT, file);
      const lines = readFileSync(file, 'utf8').split(/\r?\n/);
      lines.forEach((line, i) => {
        for (const rule of FORBIDDEN) {
          if (rule.pattern.test(line)) {
            violations.push(`${rel}:${i + 1}  ${rule.label}\n      ${line.trim()}`);
          }
        }
      });
    }

    expect(
      violations,
      violations.length === 0
        ? ''
        : `Private string(s) found in generated content:\n\n${violations.join('\n')}\n\n` +
            'These must never reach a page or an MCP tool response. The extractor emits only ' +
            'fields named explicitly in an output literal -- if one of these leaked, a field ' +
            'was added to an output object in scripts/extract-vault.ts that should not be ' +
            'there. Remove the field. Do not edit content/*.json, which is generated, and do ' +
            'not weaken this test.\n\n' +
            'The Manada work is described as "a bank client" and is never named.',
    ).toEqual([]);
  });

  it('keeps content/vault/ out of git', () => {
    // The exclusion above is load-bearing: this test skips the vault because the
    // vault is not published. If that ever stops being true, the private source
    // becomes public and nothing else here would notice.
    //
    // Checked against git itself rather than against .gitignore's text, because
    // what matters is the effective result -- a negated rule or a `git add -f`
    // further down would not show up in a grep for the path.
    if (!existsSync(VAULT)) return;

    const tracked = execFileSync('git', ['ls-files', '--', 'content/vault/'], {
      cwd: ROOT,
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .filter((line) => line.trim() !== '');

    expect(
      tracked,
      tracked.length === 0
        ? ''
        : `content/vault/ is tracked by git:\n\n${tracked.join('\n')}\n\n` +
            'That directory is the private source -- it holds the phone number, the student ' +
            'ID, the GPAs, the transcript detail, and the client name -- and this repository ' +
            'is public. It is gitignored for that reason. Untrack it with ' +
            '`git rm -r --cached content/vault/`. The generated content/*.json is what gets ' +
            'committed; it is built from a field allowlist and carries none of those values.',
    ).toEqual([]);
  });
});
