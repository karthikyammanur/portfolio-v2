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
        for (const path of ['/work', '/work/pondr', '/experience', '/hackathons', '/archive', '/archive/dallas', '/contact', '/colophon', '/unlisted']) {
          injectRoute({ pattern: path, entrypoint: './src/pages-dev/shell.astro' });
        }
      },
    },
  }],
});
