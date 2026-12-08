// Runs the real server against the real build and asks it the questions a
// deploy asks.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';

const root = path.join(import.meta.dirname, '..');
const PORT = Number(process.env.TEST_PORT ?? 4455);
const base = `http://127.0.0.1:${PORT}`;
let child;

const wait = async (url, attempts = 50) => {
  for (let i = 0; i < attempts; i += 1) {
    try {
      const res = await fetch(url);
      if (res.ok) return res;
    } catch { /* not listening yet */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`${url} never answered`);
};

before(async () => {
  if (!existsSync(path.join(root, 'dist', 'index.html'))) {
    execFileSync(process.execPath, ['build.mjs'], { cwd: root, stdio: 'ignore' });
  }
  child = spawn(process.execPath, ['server.mjs'], { cwd: root, env: { ...process.env, PORT: String(PORT) }, stdio: 'ignore' });
  await wait(`${base}/healthz`);
});

after(() => child.kill('SIGTERM'));

test('healthz answers json and is not cached', async () => {
  const res = await fetch(`${base}/healthz`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /application\/json/);
  assert.equal(res.headers.get('cache-control'), 'no-store');
  const body = await res.json();
  assert.equal(body.status, 'ok');
  assert.match(body.version, /^\d+\.\d+\.\d+$/);
});

test('the page is served as html and revalidated', async () => {
  const res = await fetch(`${base}/`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/html/);
  assert.equal(res.headers.get('cache-control'), 'no-cache');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('content-security-policy'), /default-src 'self'/);
});

test('text is gzipped when the client asks', async () => {
  const res = await fetch(`${base}/`, { headers: { 'accept-encoding': 'gzip' } });
  assert.equal(res.status, 200);
  assert.equal(res.headers.get('content-encoding'), 'gzip');
  assert.match(await res.text(), /<html/i);
});

test('a stylesheet in the build is served with its type', async () => {
  const { readdir, stat } = await import('node:fs/promises');
  const dir = path.join(root, 'dist', 'css');
  const files = await readdir(dir).catch(() => []);
  assert.ok(files.length > 0, 'the build ships a stylesheet');
  const biggest = (await Promise.all(files.map(async (f) => ({ f, size: (await stat(path.join(dir, f))).size }))))
    .sort((a, b) => b.size - a.size)[0].f;
  const res = await fetch(`${base}/css/${biggest}`);
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/css/);
});

test('an etag comes back as a 304', async () => {
  const first = await fetch(`${base}/`);
  const etag = first.headers.get('etag');
  assert.ok(etag);
  assert.equal((await fetch(`${base}/`, { headers: { 'if-none-match': etag } })).status, 304);
});

test('a missing path is a 404 and a path that climbs out is refused', async () => {
  assert.equal((await fetch(`${base}/nope.html`)).status, 404);
  assert.equal((await fetch(`${base}/%2e%2e%2fserver.mjs`)).status, 404);
});

test('head sends headers and no body, post is refused', async () => {
  const head = await fetch(`${base}/`, { method: 'HEAD' });
  assert.equal(head.status, 200);
  assert.equal(await head.text(), '');
  const post = await fetch(`${base}/`, { method: 'POST' });
  assert.equal(post.status, 405);
});
