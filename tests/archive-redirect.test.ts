import { expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

it('emits the approved permanent classified-to-archive redirect', () => {
  const configPath = resolve('.vercel/output/config.json');
  if (!existsSync(configPath)) {
    throw new Error('.vercel/output/config.json is missing. Run `pnpm build` before the test suite.');
  }
  const config = JSON.parse(readFileSync(configPath, 'utf8')) as {
    routes?: { src?: string; status?: number; headers?: Record<string, string> }[];
  };
  expect(config.routes).toContainEqual(expect.objectContaining({
    src: '^/classified$',
    status: 301,
    headers: { Location: '/archive' },
  }));
});
