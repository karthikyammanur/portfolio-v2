/**
 * Gate 2 -- banned dependencies.
 *
 * Two rules, two messages, because they are two different decisions.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

/** A UI framework is an architectural decision, not a dependency bump. */
const UI_FRAMEWORKS = ['react', 'react-dom', 'preact', 'vue', 'svelte', 'solid-js'];

/** Everything else: a platform feature already does this job. */
const REPLACED_BY_PLATFORM: Record<string, string> = {
  'framer-motion':
    'the motion spec for this site is a 120ms linear CSS transition -- use `transition: <prop> 120ms linear`',
  motion:
    'the motion spec for this site is a 120ms linear CSS transition -- use `transition: <prop> 120ms linear`',
  gsap:
    'the motion spec for this site is a 120ms linear CSS transition -- use `transition: <prop> 120ms linear`',
  three: 'this site is text, rules, and photographs. There is no 3D scene to render',
  '@react-three/fiber': 'this site is text, rules, and photographs. There is no 3D scene to render',
  '@react-three/drei': 'this site is text, rules, and photographs. There is no 3D scene to render',
  'masonry-layout': 'CSS Grid does this natively -- `grid-template-columns` plus `grid-auto-flow`',
  'react-masonry-css': 'CSS Grid does this natively -- `grid-template-columns` plus `grid-auto-flow`',
  'react-modal': 'the platform has `<dialog>` with `showModal()`, which brings focus trapping and Esc for free',
  swiper: 'CSS scroll snap does this natively -- `scroll-snap-type` plus `scroll-snap-align`',
  lodash: 'the standard library covers this -- `Array.prototype`, `Object.entries`, and structuredClone',
  moment: 'the platform has `Intl.DateTimeFormat` and `Temporal`-shaped date handling',
  axios: 'the platform has `fetch`',
};

interface PackageJson {
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
}

function installed(): string[] {
  const raw = readFileSync(resolve(process.cwd(), 'package.json'), 'utf8');
  const pkg = JSON.parse(raw) as PackageJson;
  return [
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
  ];
}

describe('banned dependencies', () => {
  it('ships no UI framework', () => {
    const found = installed().filter((name) => UI_FRAMEWORKS.includes(name));

    expect(
      found,
      found.length === 0
        ? ''
        : `Found UI framework(s) in package.json: ${found.join(', ')}.\n\n` +
            'Every interactive piece on this site -- the theme toggle, the colophon instrument, ' +
            'the contact form, and the image lightbox -- is vanilla TypeScript in a <script> tag. ' +
            'That is the reason this site is on Astro at all.\n\n' +
            'Adding a framework island is a decision to raise with Karthik first, not a drift. ' +
            'If the island is genuinely warranted, get agreement, then change this test in the ' +
            'same commit that adds the dependency.',
    ).toEqual([]);
  });

  it('ships nothing a platform feature already replaces', () => {
    const found = installed().filter((name) => name in REPLACED_BY_PLATFORM);

    expect(
      found,
      found.length === 0
        ? ''
        : `Found banned dependenc(ies) in package.json: ${found.join(', ')}.\n\n` +
            found
              .map((name) => `  ${name}: ${REPLACED_BY_PLATFORM[name] ?? 'no replacement recorded'}`)
              .join('\n') +
            '\n\nEach of these has a platform feature that does the job with no shipped bytes. ' +
            'Use it.',
    ).toEqual([]);
  });
});
