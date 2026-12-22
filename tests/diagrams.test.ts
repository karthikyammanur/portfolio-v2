import { existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import projects from '../content/projects.json';
import type { Project } from '../scripts/schema.ts';
import { diagramLabel, renderDiagrams } from '../scripts/diagrams.ts';
import { codeRuns, inlinePlain, inlineSegments } from '../src/lib/inline.ts';

const typed = projects.projects as Project[];
const diagrams = typed.flatMap((project) => project.sections.flatMap((section) =>
  section.blocks.filter((block) => block.kind === 'diagram')).map((block, index) =>
  ({ id: `${project.slug}-diagram-${index}`, block })));

describe('build-time diagrams', () => {
  it('carry no color, style, script, or HTML, only classes the page styles', () => {
    for (const { id, block } of diagrams) {
      expect(block.svg, id).not.toMatch(/<style|\sstyle=|\sfill="|\sstroke="|<foreignObject|<script|<filter/);
      expect(block.svg, id).toContain('role="img"');
      expect(block.svg, id).toContain(`aria-label="${block.label.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`);
    }
  });

  // Labels are measured at --text-body. If that token changes without a fresh
  // `pnpm extract`, committed geometry no longer matches what the page draws.
  // Authoring machine only, like the other vault checks: text measures a few
  // pixels differently in another OS's Chromium (CI's Linux gave 431 for 424),
  // and the committed SVG is whatever the extracting machine rendered.
  it.skipIf(!existsSync('content/vault'))('match a fresh render at the current body size, so the geometry is not stale', async () => {
    const sample = diagrams.reduce((small, entry) => entry.block.width < small.block.width ? entry : small);
    const [fresh] = await renderDiagrams([{ id: sample.id, source: sample.block.source }]);
    expect({ width: fresh?.width, height: fresh?.height }).toEqual({ width: sample.block.width, height: sample.block.height });
    expect(fresh?.svg).toBe(sample.block.svg);
  }, 60_000);

  it('labels a diagram with its node text, in source order', () => {
    expect(diagramLabel('flowchart LR\n  A["Upload"] --> B[("Store<br>rows")]\n  B --> C{"Check"}'))
      .toBe('Upload, Store rows, Check');
  });
});

describe('inline marks', () => {
  it('splits bold and code and leaves the rest as text', () => {
    expect(inlineSegments('**Lead.** Runs `pnpm dev` here')).toEqual([
      { kind: 'strong', text: 'Lead.' },
      { kind: 'text', text: ' Runs ' },
      { kind: 'code', text: 'pnpm dev' },
      { kind: 'text', text: ' here' },
    ]);
    expect(inlinePlain('a * b ` c')).toBe('a * b ` c');
  });
});

describe('title code runs', () => {
  it('keeps a hyphenated code as one run and leaves ordinary hyphens alone', () => {
    expect(codeRuns('Evidence-Grounded ICD-10 Coding Assistant')).toEqual([
      { text: 'Evidence-Grounded ', code: false },
      { text: 'ICD-10', code: true },
      { text: ' Coding Assistant', code: false },
    ]);
    expect(codeRuns('Whack-a-Mole')).toEqual([{ text: 'Whack-a-Mole', code: false }]);
  });
});
