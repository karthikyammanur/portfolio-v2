import { describe, expect, it } from 'vitest';
import { readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

// The journey photos pass quality={50} to Image. At the default 80 the phone
// candidates were 38 to 39 KB each, about twice the archive photos', and they
// downloaded before the homepage's first paint. The phone candidates must stay
// near the archive's size.
const html = readFileSync('dist/client/index.html', 'utf8');
const journey = /<ol class="journey[\s\S]*?<\/ol>/.exec(html)?.[0] ?? '';
const candidates = [...journey.matchAll(/<source\b[^>]*>/g)]
  .map(([tag]) => tag)
  .filter((tag) => tag.includes('type="image/avif"'))
  .map((tag) => /srcset="([^"]+)"/.exec(tag)?.[1] ?? '')
  .flatMap((srcset) => srcset.split(',').map((entry) => entry.trim().split(/\s+/)))
  .filter(([url]) => url!.startsWith('/_astro/'))
  .map(([url, width]) => ({ url: url!, width: Number.parseInt(width!, 10) }));

describe('homepage journey photos', () => {
  it('renders the local journey photos as AVIF candidates', () => {
    expect(candidates.length).toBeGreaterThan(0);
  });

  it('keeps every phone-width AVIF candidate under 20 KB', () => {
    const phone = candidates.filter(({ width }) => width <= 640);
    expect(phone.length).toBeGreaterThanOrEqual(2);
    for (const { url } of phone) {
      expect(statSync(join('dist/client', decodeURI(url))).size, url).toBeLessThan(20 * 1024);
    }
  });
});
