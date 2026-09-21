import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { publicRoutes } from '../src/lib/public-routes.ts';

const DIST = join(process.cwd(), 'dist', 'client');
const ORIGIN = 'https://karthikyammanur.me';

describe('launch discovery files', () => {
  it('publishes robots.txt with the canonical sitemap', () => {
    const robots = readFileSync(join(DIST, 'robots.txt'), 'utf8');
    expect(robots).toContain('User-agent: *');
    expect(robots).toContain('Allow: /');
    expect(robots).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
  });

  it('lists every canonical HTML route in sitemap.xml exactly once', () => {
    const sitemap = readFileSync(join(DIST, 'sitemap.xml'), 'utf8');
    const listed = [...sitemap.matchAll(/<loc>([^<]+)<\/loc>/g)].map((match) => match[1]);
    const expected = publicRoutes.map((route) => new URL(route, ORIGIN).href);
    expect(listed).toEqual(expected);
    expect(new Set(listed).size).toBe(listed.length);
    expect(sitemap).not.toContain('/classified');
    expect(sitemap).not.toContain('/styleguide');
    expect(sitemap).not.toContain(`${ORIGIN}/og<`);
  });
});

describe('launch page metadata', () => {
  it('builds the static colophon route', () => {
    expect(existsSync(join(DIST, 'colophon', 'index.html'))).toBe(true);
  });

  it('publishes canonical Open Graph and large-card metadata', () => {
    const html = readFileSync(join(DIST, 'index.html'), 'utf8');
    expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/">`);
    expect(html).toContain(`<meta property="og:image" content="${ORIGIN}/og.png">`);
    expect(html).toContain('<meta property="og:image:width" content="1200">');
    expect(html).toContain('<meta property="og:image:height" content="630">');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image">');
    expect(html).toContain(`<meta name="twitter:image" content="${ORIGIN}/og.png">`);
  });

  it('includes the icon and social metadata on every static and runtime route', () => {
    for (const route of publicRoutes) {
      const file = route === '/contact' ? '.astro/server-pages/contact/index.html'
        : join(DIST, route, 'index.html');
      const html = readFileSync(file, 'utf8');
      expect(html, route).toContain('<link rel="icon" href="/favicon.svg" type="image/svg+xml">');
      expect(html, route).toContain('<link rel="icon" href="/favicon.ico" sizes="32x32">');
      expect(html, route).toContain('<link rel="apple-touch-icon" href="/apple-touch-icon.png">');
      expect(html, route).toContain(`<meta property="og:image" content="${ORIGIN}/og.png">`);
      expect(html, route).toContain('<meta property="og:type" content="website">');
      expect(html, route).toMatch(/<meta property="og:url" content="https:\/\/karthikyammanur\.me\//);
      expect(html, route).toContain('<meta property="og:image:width" content="1200">');
      expect(html, route).toContain('<meta property="og:image:height" content="630">');
      expect(html, route).toContain('<meta name="twitter:card" content="summary_large_image">');
      expect(html, route).toContain(`<meta name="twitter:image" content="${ORIGIN}/og.png">`);
    }
  });
});
