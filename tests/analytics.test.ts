import { expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { publicRoutes } from '../src/lib/public-routes.ts';

it('includes one official analytics component on every public page, including runtime contact', () => {
  for (const route of publicRoutes) {
    const file = route === '/contact' ? '.astro/server-pages/contact/index.html'
      : `dist/client${route === '/' ? '' : route}/index.html`;
    const html = readFileSync(file, 'utf8');
    expect(html.match(/<vercel-analytics\b/g), route).toHaveLength(1);
    const element = html.match(/<vercel-analytics\b[^>]*>/)?.[0] ?? '';
    expect(element, route).toContain('data-props="{&quot;debug&quot;:false}"');
    const pathname = element.match(/data-pathname="([^"]+)"/)?.[1];
    expect(pathname?.replace(/\/$/, ''), route).toBe(route.replace(/\/$/, ''));
  }
});
