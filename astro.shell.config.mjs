// Test-only production build. Never used by the deployment or normal build.
import { defineConfig } from 'astro/config';
import base from './astro.config.mjs';

// Prerender the real pages for shell assertions without moving source files.
// This isolated config never invokes the Vercel adapter or replaces deploy output.
export default defineConfig({
  ...base,
  adapter: undefined,
  redirects: {},
  outDir: './.astro/shell-dist',
  cacheDir: './.astro/shell-cache',
  integrations: [
    ...(base.integrations ?? []),
    {
      name: 'shell-fixtures-only',
      hooks: {
        'astro:route:setup': ({ route }) => { route.prerender = true; },
        'astro:config:setup': ({ injectRoute }) => {
          // /work, /archive and /contact are real production routes now. Keep
          // their file-routed pages in this build -- a file route wins over an
          // injected one anyway -- and inject fixtures only for the Phase 2
          // destinations that still do not exist.
          for (const path of ['/experience', '/hackathons', '/colophon', '/unlisted']) {
            injectRoute({ pattern: path, entrypoint: './src/pages-dev/shell.astro' });
          }
        },
      },
    },
  ],
});
