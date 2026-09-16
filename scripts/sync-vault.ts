/**
 * Vault sync -- copies the allowlisted subset of the Obsidian vault into
 * content/vault/, which is private and gitignored.
 *
 * The repo is public and self-contained: `git clone && pnpm install && pnpm
 * build` has to work on a machine that has never seen the Obsidian vault. That
 * is why generated content/*.json is committed instead of the source. This
 * script is a human action on the authoring machine, never a build step.
 *
 * Two properties matter:
 *
 * 1. ALLOWLIST, NOT BLOCKLIST. The same doctrine as scripts/extract-vault.ts.
 *    ALLOWED_FILES and ALLOWED_DIRS below are the only things this script will
 *    ever read. The private notes in the source vault -- the application
 *    answers, the applications log, _assets/, _archive/ -- are never named and
 *    never walked, so no bug in this file can copy them. A blocklist would have
 *    to anticipate every future private note; an allowlist does not.
 *
 * 2. DELETION. A file that stops being allowlisted has to actually disappear
 *    from content/vault/, not linger as a tombstone the extractor keeps
 *    emitting. The second pass deletes anything in the destination that the
 *    allowlist does not put there.
 *
 * The source path comes from VAULT_PATH. There is deliberately no default: the
 * only real one is an absolute path on one person's machine, and this file is
 * public.
 */
import {
  readFileSync,
  writeFileSync,
  readdirSync,
  existsSync,
  mkdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { join, resolve } from 'node:path';
import { loadEnvFile } from 'node:process';

// Native loading preserves process-level overrides and adds no dependency.
if (existsSync('.env.local')) loadEnvFile('.env.local');

const ROOT = resolve(process.cwd());
const DEST = join(ROOT, 'content', 'vault');

/**
 * THE ALLOWLIST. Widen it here, deliberately, or not at all.
 *
 * Everything else in the source vault stays there. That includes
 * "99 Private - Application Answers.md", "05 Applications.md",
 * _assets/, _archive/, _site-plan/, _templates/, _tools/,
 * src/, and the vault's own CLAUDE.md. None of them is named anywhere in this
 * file, which is the point.
 */
const ALLOWED_FILES: readonly string[] = [
  '00 Main.md',
  '01 Experiences.md',
  '02 Projects.md',
  '03 Interests.md',
  '04 Beyond Work.md',
];

const ALLOWED_DIRS: readonly string[] = ['projects', 'experiences'];

/** Never deleted from the destination -- it keeps content/ in git when empty. */
const KEEP: readonly string[] = ['.gitkeep'];

const source = process.env['VAULT_PATH'];
if (source === undefined || source.trim() === '') {
  console.error('');
  console.error('sync:vault: VAULT_PATH is not set.');
  console.error('');
  console.error('  Point it at the Obsidian vault folder that holds "00 Main.md":');
  console.error('');
  console.error('    VAULT_PATH="/path/to/portfolio vault/portfolio" pnpm sync:vault');
  console.error('');
  console.error('  There is no default. The only sensible one is an absolute path on a');
  console.error('  single machine, and this repository is public. See .env.example.');
  console.error('');
  process.exit(1);
}

const SOURCE = resolve(source.trim());
if (!existsSync(SOURCE) || !statSync(SOURCE).isDirectory()) {
  console.error('');
  console.error('sync:vault: VAULT_PATH does not point at a directory.');
  console.error(`    VAULT_PATH = ${source}`);
  console.error(`    resolved   = ${SOURCE}`);
  console.error('');
  process.exit(1);
}

const copied: string[] = [];
const unchanged: string[] = [];
const deleted: string[] = [];
const missing: string[] = [];

/**
 * Writes only when the bytes differ, so a no-op sync leaves mtimes alone.
 *
 * An unconditional copyFileSync would churn every watcher on every run and make
 * the summary below a lie. Same reasoning as writeJson in extract-vault.ts.
 *
 * utf8 in, utf8 out, and never os.EOL -- .gitattributes is "* text=auto eol=lf"
 * and these files are committed.
 */
function copyIfDifferent(from: string, to: string, label: string): void {
  const text = readFileSync(from, 'utf8');
  if (existsSync(to) && readFileSync(to, 'utf8') === text) {
    unchanged.push(label);
    return;
  }
  writeFileSync(to, text, 'utf8');
  copied.push(label);
}

/* ------------------------------------------------------------------ *
 * Pass 1 -- copy the allowlist
 * ------------------------------------------------------------------ */

mkdirSync(DEST, { recursive: true });

for (const name of ALLOWED_FILES) {
  const from = join(SOURCE, name);
  if (!existsSync(from)) {
    missing.push(name);
    continue;
  }
  copyIfDifferent(from, join(DEST, name), name);
}

/** Every allowlisted path, as it should exist in the destination. */
const expectedFiles = new Set<string>(ALLOWED_FILES);
const expectedDirs = new Set<string>(ALLOWED_DIRS);

for (const dir of ALLOWED_DIRS) {
  const fromDir = join(SOURCE, dir);
  if (!existsSync(fromDir)) {
    missing.push(`${dir}/`);
    continue;
  }
  mkdirSync(join(DEST, dir), { recursive: true });

  // Sorted, and .md only. A stray image or .DS_Store in the source vault is not
  // content and has no business in the repo.
  for (const name of readdirSync(fromDir).sort()) {
    if (!name.endsWith('.md')) continue;
    const from = join(fromDir, name);
    if (!statSync(from).isFile()) continue;
    const label = `${dir}/${name}`;
    expectedFiles.add(label);
    copyIfDifferent(from, join(DEST, dir, name), label);
  }
}

/* ------------------------------------------------------------------ *
 * Pass 2 -- delete anything the allowlist did not put there
 * ------------------------------------------------------------------ *
 *
 * Without this, removing a note from the allowlist (or from the source vault)
 * leaves it in content/vault/ forever, and the extractor keeps emitting it. A
 * de-allowlisted file has to actually disappear.
 */

for (const entry of readdirSync(DEST).sort()) {
  if (KEEP.includes(entry)) continue;
  const full = join(DEST, entry);

  if (statSync(full).isDirectory()) {
    if (!expectedDirs.has(entry)) {
      rmSync(full, { recursive: true, force: true });
      deleted.push(`${entry}/`);
      continue;
    }
    for (const name of readdirSync(full).sort()) {
      const label = `${entry}/${name}`;
      if (expectedFiles.has(label)) continue;
      rmSync(join(full, name), { recursive: true, force: true });
      deleted.push(label);
    }
    continue;
  }

  if (!expectedFiles.has(entry)) {
    rmSync(full, { force: true });
    deleted.push(entry);
  }
}

/* ------------------------------------------------------------------ *
 * Report
 * ------------------------------------------------------------------ */

if (missing.length > 0) {
  console.error('');
  console.error('sync:vault: allowlisted entries are missing from the source vault.');
  console.error('');
  for (const name of missing) console.error(`    ${name}`);
  console.error('');
  console.error(`  Looked in: ${SOURCE}`);
  console.error('  Either VAULT_PATH points at the wrong folder, or the allowlist in');
  console.error('  scripts/sync-vault.ts names something that no longer exists.');
  console.error('');
  process.exit(1);
}

console.log('');
console.log('Vault sync');
console.log('---------------------------------------------');
console.log(`  source:     ${SOURCE}`);
console.log(`  copied:     ${copied.length}`);
console.log(`  unchanged:  ${unchanged.length}`);
console.log(`  deleted:    ${deleted.length}`);
console.log('---------------------------------------------');
for (const name of copied) console.log(`  + ${name}`);
for (const name of deleted) console.log(`  - ${name}`);
if (copied.length === 0 && deleted.length === 0) {
  console.log('  content/vault/ already matches the allowlist');
}
console.log('');
console.log('  Next: `pnpm extract`, then commit content/.');
console.log('');
