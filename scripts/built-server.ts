/** Load the actual adapter output for local previews and rendered-page gates. */
import { readFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';

export async function builtServer(): Promise<(request: Request) => Promise<Response>> {
  const directory = resolve('.vercel/output/functions/_render.func');
  const config = JSON.parse(readFileSync(join(directory, '.vc-config.json'), 'utf8'));
  const module = await import(pathToFileURL(join(directory, config.handler)).href);
  if (typeof module.default?.fetch !== 'function') throw new Error('Built fetch handler missing.');
  return module.default.fetch.bind(module.default);
}
