// Zero-dependency static server for the built site.
//   PORT=8080 HOST=0.0.0.0 node server.mjs
// /healthz answers JSON for a load balancer or a container health check.
import { createServer } from 'node:http';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { createGzip } from 'node:zlib';

const root = path.resolve(process.env.ROOT ?? path.join(process.cwd(), 'dist'));
const port = Number(process.env.PORT ?? 8080);
const host = process.env.HOST ?? '0.0.0.0';
const started = Date.now();
const version = JSON.parse(await fs.readFile(new URL('./package.json', import.meta.url), 'utf8')).version;

if (!Number.isInteger(port) || port < 1 || port > 65535) {
  console.error(`server: PORT must be a whole number between 1 and 65535, got "${process.env.PORT}"`);
  process.exit(2);
}

const types = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8'
};
const compressible = new Set(['.html', '.css', '.js', '.svg', '.json', '.txt']);
const security = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; frame-ancestors 'none'; base-uri 'self'"
};

const server = createServer(async (req, res) => {
  const head = req.method === 'HEAD';
  if (req.method !== 'GET' && !head) {
    res.writeHead(405, { Allow: 'GET, HEAD', 'Content-Type': 'text/plain; charset=utf-8', ...security });
    res.end('Method not allowed\n');
    return;
  }
  const url = new URL(req.url ?? '/', 'http://localhost');
  if (url.pathname === '/healthz') {
    const body = `${JSON.stringify({ status: 'ok', version, uptimeSeconds: Math.round((Date.now() - started) / 1000) })}\n`;
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'Content-Length': Buffer.byteLength(body), ...security });
    res.end(head ? undefined : body);
    return;
  }
  let rel = decodeURIComponent(url.pathname).replace(/^\/+/, '');
  if (rel === '' || rel.endsWith('/')) rel += 'index.html';
  const file = path.resolve(root, rel);
  if (!file.startsWith(root + path.sep)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...security });
    res.end(head ? undefined : 'Not found\n');
    return;
  }
  try {
    const stat = await fs.stat(file);
    if (stat.isDirectory()) throw new Error('directory');
    const ext = path.extname(file).toLowerCase();
    const etag = `W/"${stat.size.toString(16)}-${Math.round(stat.mtimeMs).toString(16)}"`;
    if (req.headers['if-none-match'] === etag) {
      res.writeHead(304, { ETag: etag, ...security });
      res.end();
      return;
    }
    const body = await fs.readFile(file);
    const cache = ext === '.html' ? 'no-cache' : 'public, max-age=86400';
    const headers = { 'Content-Type': types[ext] ?? 'application/octet-stream', ETag: etag, 'Cache-Control': cache, ...security };
    if (compressible.has(ext) && String(req.headers['accept-encoding'] ?? '').includes('gzip')) {
      headers['Content-Encoding'] = 'gzip';
      headers.Vary = 'Accept-Encoding';
      res.writeHead(200, headers);
      if (head) { res.end(); return; }
      const gzip = createGzip();
      gzip.pipe(res);
      gzip.end(body);
      return;
    }
    headers['Content-Length'] = body.length;
    res.writeHead(200, headers);
    res.end(head ? undefined : body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...security });
    res.end(head ? undefined : 'Not found\n');
  }
});

server.listen(port, host, () => {
  console.log(`server: ${version} on http://${host}:${port} (root ${root})`);
});
const shutdown = (signal) => {
  console.log(`server: ${signal}, closing`);
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));
