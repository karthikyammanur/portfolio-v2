import { expect, it } from 'vitest';
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { gzipSync } from 'node:zlib';

it('counts inline code once in the site budget when shared by two pages', () => {
  const fixture = mkdtempSync(join(tmpdir(), 'portfolio-budget-'));
  const code = 'document.documentElement.dataset.theme = "dark";';
  const expected = `${(gzipSync(code, { level: 9 }).length / 1024).toFixed(2)} KB`;
  try {
    mkdirSync(join(fixture, 'dist'));
    for (const file of ['index.html', 'work.html']) {
      writeFileSync(join(fixture, 'dist', file),
        `<script>${code}</script><script type="application/ld+json">{"name":"data only"}</script>`);
    }
    const output = execFileSync(process.execPath, [resolve('scripts/budget.ts')], {
      cwd: fixture, encoding: 'utf8',
    });
    expect(output).toContain(`Site total:  ${expected} / 40.00 KB limit  (0 unique asset(s) + 1 unique inline script(s))`);
    expect(output).toContain('Pages:       2');
  } finally {
    rmSync(fixture, { recursive: true, force: true });
  }
});
