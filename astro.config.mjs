// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';

// astro is pinned to exactly 7.0.9. From 7.1.6 the cookie dependency moved to
// ^2.0.1, but astro/dist/core/cookies/cookies.js still imports parseCookie and
// stringifySetCookie, which cookie 2.x renamed to parse and serialize. The
// prerender step throws. Retry the bump when upstream fixes the import.
//
// Static output. Pages are prerendered; individual endpoints opt into server
// rendering with `export const prerender = false` when they need it.
export default defineConfig({
  output: 'static',
  adapter: vercel(),
  vite: {
    plugins: [tailwindcss()],
  },
});
