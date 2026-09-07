// Test-only production build. Never used by the deployment or normal build.
import { defineConfig } from 'astro/config';
import base from './astro.config.mjs';

export default defineConfig({
  ...base,
  adapter: undefined,
  redirects: {},
  outDir: './.astro/shell-dist',
  cacheDir: './.astro/shell-cache',
  integrations: [...(base.integrations ?? []), {
    name: 'shell-fixtures-only',
    hooks: {
      'astro:config:setup': ({ injectRoute }) => {
        // /work and /archive are real production routes now. Keep their
        // file-routed pages in this build and inject fixtures only for the
        // Phase 2 destinations that do not exist yet.
        for (const path of ['/experience', '/hackathons', '/contact', '/colophon', '/unlisted']) {
          injectRoute({ pattern: path, entrypoint: './src/pages-dev/shell.astro' });
        }
      },
    },
  }],
});
