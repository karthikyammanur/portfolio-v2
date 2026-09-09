import type { APIRoute } from 'astro';

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  if (site === undefined) throw new Error('robots.txt requires the canonical site URL.');
  return new Response([
    'User-agent: *',
    'Allow: /',
    `Sitemap: ${new URL('/sitemap.xml', site)}`,
    '',
  ].join('\n'), {
    headers: { 'Content-Type': 'text/plain; charset=utf-8' },
  });
};
