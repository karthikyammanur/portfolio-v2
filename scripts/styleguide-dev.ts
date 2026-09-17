/** Test-owned server: Astro's CLI permits only one dev server per checkout. */
import { dev } from 'astro';

const server = await dev({ server: { port: 4324 } });
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => { void server.stop().then(() => process.exit(0)); });
}
