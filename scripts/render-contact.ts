/** Non-deployed HTML evidence for gates that inspect rendered pages on disk. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { builtServer } from './built-server.ts';

const response = await (await builtServer())(new Request('http://localhost/contact'));
if (!response.ok) throw new Error(`Contact render failed: ${response.status}`);
const html = await response.text();
if (!html.includes('data-contact-form')) throw new Error('Contact form missing from rendered page.');
mkdirSync('.astro/server-pages/contact', { recursive: true });
writeFileSync('.astro/server-pages/contact/index.html', html);
console.log('Rendered /contact for content, serif and JavaScript budget gates.');
