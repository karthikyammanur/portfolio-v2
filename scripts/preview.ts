/** Local harness for built static files and the actual Vercel fetch handler. */
import { createServer } from 'node:http';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { join, resolve, extname, relative, isAbsolute } from 'node:path';
import { builtServer } from './built-server.ts';
import { createGzip, gzipSync } from 'node:zlib';

const PORT = Number(process.env['PORT'] ?? 4323);
const CLIENT = resolve(process.env['PREVIEW_CLIENT'] ?? 'dist/client');
const handler = process.env['PREVIEW_CLIENT'] ? undefined : await builtServer();
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png',
  '.jpg': 'image/jpeg', '.webp': 'image/webp', '.avif': 'image/avif', '.ico': 'image/x-icon',
};
if (!existsSync(CLIENT)) throw new Error(`Build directory missing: ${CLIENT}`);

function staticFile(pathname: string): string | undefined {
  const candidate = resolve(CLIENT, `.${decodeURIComponent(pathname)}`);
  const path = relative(CLIENT, candidate);
  if (path.startsWith('..') || isAbsolute(path)) return;
  for (const file of [candidate, join(candidate, 'index.html')]) {
    if (existsSync(file) && statSync(file).isFile()) return file;
  }
}

createServer((incoming, response) => {
  void (async () => {
    try {
      const url = new URL(incoming.url ?? '/', `http://localhost:${PORT}`);
      // Vercel compresses textual responses at its CDN. The local harness must
      // transfer compressed bytes too, or Lighthouse measures a different site.
      const acceptsGzip = (incoming.headers['accept-encoding'] ?? '').split(',')
        .some((encoding) => encoding.trim().toLowerCase() === 'gzip');
      const file = staticFile(url.pathname);
      if (file && ['GET', 'HEAD'].includes(incoming.method ?? 'GET')) {
        const type = TYPES[extname(file)] ?? 'application/octet-stream';
        const compressed = acceptsGzip && /text\/|json|svg/.test(type);
        response.writeHead(200, { 'content-type': type, vary: 'Accept-Encoding',
          ...(compressed ? { 'content-encoding': 'gzip' } : {}) });
        if (incoming.method === 'HEAD') response.end();
        else if (compressed) createReadStream(file).pipe(createGzip()).pipe(response);
        else createReadStream(file).pipe(response);
        return;
      }
      if (!handler) { response.writeHead(404).end('Not found'); return; }
      const chunks: Buffer[] = [];
      let bytes = 0;
      for await (const chunk of incoming) {
        bytes += chunk.length;
        if (bytes > 32_768) { response.writeHead(413).end(); return; }
        chunks.push(chunk);
      }
      const result = await handler(new Request(url, {
        method: incoming.method,
        headers: incoming.headers as Record<string, string>,
        body: ['GET', 'HEAD'].includes(incoming.method ?? 'GET') ? undefined : Buffer.concat(chunks).toString('utf8'),
      }));
      const body = Buffer.from(await result.arrayBuffer());
      const headers = Object.fromEntries(result.headers);
      if (acceptsGzip && body.length && /text\/|json/.test(headers['content-type'] ?? '')) {
        headers['content-encoding'] = 'gzip';
        headers['vary'] = headers['vary'] ? `${headers['vary']}, Accept-Encoding` : 'Accept-Encoding';
        delete headers['content-length'];
        response.writeHead(result.status, headers).end(gzipSync(body));
      } else {
        response.writeHead(result.status, headers).end(body);
      }
    } catch (error) {
      console.error('preview: request failed', error);
      response.writeHead(500).end('Server error');
    }
  })();
}).listen(PORT, () => {
  console.log(`preview: serving ${CLIENT} on http://localhost:${PORT}`);
});
