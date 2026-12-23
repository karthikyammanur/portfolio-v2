import { describe, expect, it } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

// CLAUDE.md: zero render-blocking resources beyond the single stylesheet and the
// theme script. Page-scoped CSS must inline; astro.config.mjs sets the cut. The
// 9.0 homepage once emitted a second sheet, and it cost the LCP budget.
const root = 'dist/client';
const pages = readdirSync(root, { recursive: true }).map(String)
  .filter((file) => file.endsWith('.html'))
  .map((file) => [file, readFileSync(join(root, file), 'utf8')] as const)
  .filter(([, html]) => html.includes('<main'));

describe('render-blocking resources', () => {
  it('finds the built pages', () => {
    expect(pages.length).toBeGreaterThan(30);
  });

  it.each(pages)('%s links at most one stylesheet', (_file, html) => {
    expect(html.match(/<link\b[^>]*rel="stylesheet"/g)?.length ?? 0).toBeLessThanOrEqual(1);
  });
});
