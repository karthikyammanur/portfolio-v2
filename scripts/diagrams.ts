/**
 * Mermaid diagrams become static SVG here, during extraction. No Mermaid code
 * ever reaches a browser: the runtime is hundreds of KB against a 15 KB
 * per-page budget.
 *
 * Mermaid lays the diagram out in Playwright's Chromium, with Archivo loaded so
 * every label is measured in the face it will be drawn in. The SVG then has
 * every color Mermaid wrote stripped out: no <style> element, no style, fill,
 * or stroke attribute. src/components/Diagram.astro restyles the classes that
 * remain from the token custom properties, so one SVG serves both registers
 * and no color literal enters generated content.
 *
 * Only geometry is baked in. The label size is the --text-body token at
 * extraction time; tests/diagrams.test.ts fails if the two drift apart.
 *
 * Deterministic: deterministicIds with a per-diagram seed, sorted inputs, and
 * a fixed font. Two runs on the same machine produce identical SVG.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

export interface DiagramInput {
  /** Unique across the whole page the diagram lands on; prefixes every SVG id. */
  readonly id: string;
  readonly source: string;
}

export interface RenderedDiagram {
  readonly svg: string;
  readonly width: number;
  readonly height: number;
}

/**
 * The repository, not the working directory: tokens.css and the font are code
 * assets, and the extractor tests run it from a temporary content fixture.
 */
const ROOT = fileURLToPath(new URL('..', import.meta.url));

/** The px value of a --name token in tokens.css, read rather than restated. */
export function tokenPx(name: string): number {
  const css = readFileSync(join(ROOT, 'src/styles/tokens.css'), 'utf8');
  const match = new RegExp(`--${name}:\\s*(\\d+(?:\\.\\d+)?)px;`).exec(css);
  if (match?.[1] === undefined) throw new Error(`tokens.css: --${name} is not a px value`);
  return Number(match[1]);
}

/** Label size, shared with the test that checks the baked geometry. */
export const LABEL_TOKEN = 'text-body';

/**
 * Remove every presentational attribute Mermaid writes, and its stylesheet.
 * What is left is structure and class names, which the page styles.
 */
function strip(svg: string): string {
  return svg
    .replace(/<style[\s\S]*?<\/style>/g, '')
    .replace(/<(filter|linearGradient|radialGradient)\b[\s\S]*?<\/\1>/g, '')
    .replace(/\s(?:filter|flood-color|stop-color)="[^"]*"/g, '')
    .replace(/\sdata-(?:points|et|look|edge|id)="[^"]*"/g, '')
    .replace(/\s(?:style|fill|stroke|stroke-width|stroke-dasharray|font-family|font-size)="[^"]*"/g, '')
    .replace(/\s(?:aria-roledescription)="[^"]*"/g, '')
    .replace(/\sclass="[^"]*\bedge-thickness-[^"]*"/g, (match) =>
      match.replace(/\s?edge-(?:thickness|pattern)-\w+/g, ''))
    .replace(/<g><\/g>/g, '')
    .replace(/>\s+</g, '><')
    .trim();
}

/** Intrinsic dimensions from the viewBox, so the page reserves the space exactly. */
function sized(svg: string, label: string): RenderedDiagram {
  const viewBox = /viewBox="([-\d.]+) ([-\d.]+) ([\d.]+) ([\d.]+)"/.exec(svg);
  if (viewBox === null) throw new Error('rendered diagram has no viewBox');
  const width = Math.ceil(Number(viewBox[3]));
  const height = Math.ceil(Number(viewBox[4]));
  const open = /^<svg\b[^>]*>/.exec(svg)?.[0];
  if (open === undefined) throw new Error('rendered diagram does not start with <svg>');
  const ids = /\sid="([^"]+)"/.exec(open)?.[1];
  const head = `<svg xmlns="http://www.w3.org/2000/svg"${ids === undefined ? '' : ` id="${ids}"`} ` +
    `class="diagram-svg" viewBox="${viewBox.slice(1).join(' ')}" width="${width}" height="${height}" ` +
    `role="img" aria-label="${label.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}">`;
  return { svg: head + svg.slice(open.length), width, height };
}

/** Node labels in source order, as a plain-text alternative for the image. */
export function diagramLabel(source: string): string {
  const labels: string[] = [];
  for (const match of source.matchAll(/\w+\s*(?:\[\(|\(\[|\[|\(\(|\(|\{)"([^"]+)"|\w+\[([^"\]\n]+)\]/g)) {
    const text = (match[1] ?? match[2] ?? '').replace(/<br\s*\/?>/g, ' ').replace(/\s+/g, ' ').trim();
    if (text !== '' && !labels.includes(text)) labels.push(text);
  }
  return labels.join(', ');
}

/** Render every diagram in one browser session. */
export async function renderDiagrams(inputs: readonly DiagramInput[]): Promise<RenderedDiagram[]> {
  if (inputs.length === 0) return [];
  const require = createRequire(import.meta.url);
  const mermaidPath = require.resolve('mermaid/dist/mermaid.min.js');
  const font = readFileSync(join(ROOT, 'public/fonts/archivo-latin-variable.woff2')).toString('base64');
  const size = tokenPx(LABEL_TOKEN);

  const browser = await chromium.launch();
  try {
    const page = await browser.newPage();
    await page.setContent(`<!doctype html><html><head><style>
      @font-face { font-family: Archivo; font-weight: 400 700;
        src: url(data:font/woff2;base64,${font}) format("woff2"); }
      body { font-family: Archivo; font-size: ${size}px; }
    </style></head><body></body></html>`);
    await page.addScriptTag({ path: mermaidPath });
    await page.evaluate(async (px) => {
      await document.fonts.load(`400 ${px}px Archivo`);
    }, size);

    const out: RenderedDiagram[] = [];
    for (const input of inputs) {
      const svg = await page.evaluate(async ({ id, source, px }) => {
        const mermaid = (window as unknown as { mermaid: {
          initialize: (config: unknown) => void;
          render: (id: string, text: string) => Promise<{ svg: string }>;
        } }).mermaid;
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          deterministicIds: true,
          deterministicIDSeed: id,
          theme: 'base',
          htmlLabels: false,
          fontFamily: 'Archivo',
          themeVariables: { fontFamily: 'Archivo', fontSize: `${px}px` },
          flowchart: {
            htmlLabels: false,
            useMaxWidth: false,
            curve: 'linear',
            padding: 12,
            nodeSpacing: 24,
            rankSpacing: 40,
            diagramPadding: 1,
          },
        });
        return (await mermaid.render(id, source)).svg;
      }, { id: input.id, source: input.source, px: size });
      out.push(sized(strip(svg), diagramLabel(input.source)));
    }
    return out;
  } finally {
    await browser.close();
  }
}
