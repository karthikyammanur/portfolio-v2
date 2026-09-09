import type { APIRoute } from 'astro';
import { publicRoutes } from '../lib/public-routes.ts';

export const prerender = true;

export const GET: APIRoute = ({ site }) => {
  if (site === undefined) throw new Error('sitemap.xml requires the canonical site URL.');
  const urls = publicRoutes
    .map((route) => `  <url><loc>${new URL(route, site)}</loc></url>`)
    .join('\n');
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`, {
    headers: { 'Content-Type': 'application/xml; charset=utf-8' },
  });
};
