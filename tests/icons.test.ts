import { expect, it } from 'vitest';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import sharp from 'sharp';
import { readColorTokens } from '../src/lib/tokens.ts';

it('keeps the authored favicon geometry and plate palette', () => {
  const svg = readFileSync('public/favicon.svg', 'utf8');
  const palette = readColorTokens();
  const ground = palette.find(token => token.name === 'paper')!.plate.hex.toUpperCase();
  const ink = palette.find(token => token.name === 'ink')!.plate.hex.toUpperCase();
  expect(svg.trim()).toBe([
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">',
    `  <rect width="64" height="64" fill="${ground}"/>`,
    ...[12, 32, 52].map(cx => `  <circle cx="${cx}" cy="32" r="6" fill="${ink}"/>`),
    '</svg>',
  ].join('\n'));
});

it('ships a real single-entry 32px ICO and the exact 180px SVG raster', async () => {
  const ico = readFileSync('public/favicon.ico');
  expect([...ico.subarray(0, 14)]).toEqual([0, 0, 1, 0, 1, 0, 32, 32, 0, 0, 1, 0, 32, 0]);
  expect(ico.readUInt32LE(14)).toBe(ico.length - 22);
  expect(ico.readUInt32LE(18)).toBe(22);
  const source = readFileSync('public/favicon.svg');
  expect(ico.subarray(22)).toEqual(await sharp(source).resize(32, 32).png().toBuffer());
  expect(readFileSync('public/apple-touch-icon.png'))
    .toEqual(await sharp(source).resize(180, 180).png().toBuffer());
});

it('ships a 1200x630 PNG but no OG authoring route or source in dist', async () => {
  expect(await sharp('public/og.png').metadata()).toMatchObject({ format: 'png', width: 1200, height: 630 });
  const files = readdirSync('dist', { recursive: true, encoding: 'utf8' });
  expect(files.filter(file => /(?:^|[/\\])og(?:\.astro|[/\\]index\.html)$/.test(file))).toEqual([]);
  for (const file of files.filter(file => /\.(?:html|js)$/.test(file))) {
    expect(readFileSync(`dist/${file}`, 'utf8'), file).not.toContain('data-og-card');
  }
  for (const file of ['favicon.svg', 'favicon.ico', 'apple-touch-icon.png', 'og.png']) {
    expect(existsSync(`dist/client/${file}`), file).toBe(true);
    expect(readFileSync(`dist/client/${file}`)).toEqual(readFileSync(`public/${file}`));
  }
});
