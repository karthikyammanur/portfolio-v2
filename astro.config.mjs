// @ts-check
import { defineConfig } from 'astro/config';
import vercel from '@astrojs/vercel';
import tailwindcss from '@tailwindcss/vite';

/**
 * The styleguide is a development instrument, not a page of this site.
 *
 * Its source lives in src/pages-dev/ rather than src/pages/, so Astro's file
 * router never sees it, and this integration injects the route ONLY under
 * `dev`. On `astro build` no route is registered, so nothing is emitted --
 * exclusion by construction, not by cleaning dist/ afterwards. There is no
 * cleanup step that can fail, and no window during which the artifact exists.
 *
 * That distinction matters downstream. scripts/budget.ts globs every .html
 * under dist/ and lighthouserc.json audits staticDistDir, so a styleguide left
 * in dist/ would be silently enrolled in both and would measure a page that is
 * not part of the site.
 *
 * An `import.meta.env.DEV` guard inside the page does NOT achieve this: the
 * file would still sit in src/pages/, so the build would still route it and
 * still emit dist/styleguide/index.html, just with empty content.
 *
 * Guarded on `!== 'dev'` rather than `=== 'build'` so that `sync` and `preview`
 * skip it too. tests/styleguide-excluded.test.ts asserts the absence.
 */
/** @returns {import('astro').AstroIntegration} */
function styleguideRoute() {
  return {
    name: 'styleguide-dev-only',
    hooks: {
      'astro:config:setup': ({ command, injectRoute }) => {
        if (command !== 'dev') return;
        injectRoute({
          pattern: '/styleguide',
          entrypoint: './src/pages-dev/styleguide.astro',
        });
        injectRoute({
          pattern: '/og',
          entrypoint: './src/pages-dev/og.astro',
        });
        injectRoute({
          pattern: '/archive-stress',
          entrypoint: './src/pages-dev/archive-stress.astro',
        });
      },
    },
  };
}

// astro is pinned to exactly 7.0.9. From 7.1.6 the cookie dependency moved to
// ^2.0.1, but astro/dist/core/cookies/cookies.js still imports parseCookie and
// stringifySetCookie, which cookie 2.x renamed to parse and serialize. The
// prerender step throws. Retry the bump when upstream fixes the import.
//
// Static output. Pages are prerendered; individual endpoints opt into server
// rendering with `export const prerender = false` when they need it.
export default defineConfig({
  site: 'https://karthikyammanur.me',
  output: 'static',
  adapter: vercel(),
  integrations: [styleguideRoute()],
  redirects: {
    '/classified': { status: 301, destination: '/archive' },
    /*
     * /work was the project index until the route was renamed to /projects.
     * Those URLs were live and are linked externally, so both the index and
     * every record keep a permanent redirect rather than 404ing.
     */
    '/work': { status: 301, destination: '/projects' },
    '/work/[slug]': { status: 301, destination: '/projects/[slug]' },
  },

  /*
   * The dev toolbar is off because it contaminates the styleguide captures.
   *
   * The styleguide exists ONLY in dev -- that is the whole point of the route
   * exclusion -- so every reference screenshot is necessarily taken against a
   * dev server, and Astro's floating toolbar renders over the page in each one.
   * It landed squarely on the hero specimen in the Phase 1 captures, in the
   * same position in both registers, and read as a browser extension.
   *
   * These six images are the visual reference the rest of the build gets
   * compared against, so nothing that is not the page may appear in them. The
   * toolbar is a convenience; a trustworthy reference is not.
   *
   * It lives in the shadow DOM, so it is invisible to elementsFromPoint and to
   * any DOM assertion -- there is no way to catch this in a test. It has to be
   * off at the source.
   */
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
    build: {
      /*
       * One render-blocking stylesheet per page: the shared bundle. Page-scoped
       * CSS inlines into the document. Astro's default cut is 4 KB, and the 9.0
       * homepage's scoped CSS (about 7.6 KB) crossed it, became a second blocking
       * request, and cost the homepage LCP budget, measured. CSS only: every other
       * asset keeps Vite's default (undefined falls through to it). The shared
       * bundle (about 30 KB) stays external and cached.
       */
      assetsInlineLimit: (file, content) => (file.endsWith('.css') ? content.length < 12 * 1024 : undefined),
    },
  },
});
