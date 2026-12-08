// Production build: dist/ holds exactly what a server publishes.
// Gates: no pictographic character in the interface, no third-party request,
// no reference to a file that is not in the tree.
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const root = process.cwd();
const dist = path.join(root, 'dist');
const PICTOGRAPH = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B00}-\u{2BFF}\u{FE0F}]/gu;
const REMOTE = /\b(?:src|href)\s*=\s*["'](https?:\/\/[^"']+)["']/gi;

async function walk(dir) {
  const out = [];
  for (const entry of await fs.readdir(dir, { withFileTypes: true })) {
    if (['.git', 'node_modules', 'dist', 'docs'].includes(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...await walk(full));
    else out.push(path.relative(root, full).split(path.sep).join('/'));
  }
  return out;
}

const all = await walk(root);
const htmlFiles = all.filter((f) => f.endsWith('.html'));
const cssFiles = all.filter((f) => f.endsWith('.css') && !f.endsWith('fonts.css'));
const texts = {};
for (const file of [...htmlFiles, ...cssFiles]) texts[file] = await fs.readFile(path.join(root, file), 'utf8');

const problems = [];
for (const [file, text] of Object.entries(texts)) {
  text.split('\n').forEach((line, index) => {
    const hits = line.match(PICTOGRAPH);
    if (hits) problems.push(`${file}:${index + 1} uses ${[...new Set(hits)].join(' ')}`);
  });
  for (const match of text.match(REMOTE) ?? []) problems.push(`${file} requests a third party: ${match}`);
}
for (const file of htmlFiles) {
  for (const match of texts[file].matchAll(/\b(?:src|href)\s*=\s*["']([^"']+)["']/gi)) {
    const value = match[1];
    if (/^(https?:|data:|mailto:|#|\/\/)/i.test(value)) continue;
    const clean = value.split('?')[0].split('#')[0];
    if (!clean) continue;
    try {
      await fs.access(path.join(root, clean));
    } catch {
      problems.push(`${file} refers to ${clean}, which does not exist`);
    }
  }
}
if (problems.length) {
  for (const problem of problems) console.error(`build: ${problem}`);
  console.error('build: the publish gates refused this build');
  process.exit(1);
}

let commit = 'unknown';
try {
  commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: root, encoding: 'utf8' }).trim();
} catch { /* not a git checkout */ }

await fs.rm(dist, { recursive: true, force: true });
await fs.mkdir(dist, { recursive: true });

const rows = [];
const copy = all.filter((f) => /^(assets|css)\//.test(f) || f.endsWith('.html'));
for (const file of copy) {
  const target = path.join(dist, file);
  await fs.mkdir(path.dirname(target), { recursive: true });
  if (file.endsWith('.html')) {
    const original = texts[file];
    const out = original
      .replace(/<!--(?!\[if)[\s\S]*?-->/g, '')
      .replace('</head>', `<meta name="build" content="${commit} ${new Date().toISOString()}">\n</head>`);
    await fs.writeFile(target, out);
    rows.push({ file, before: Buffer.byteLength(original), after: Buffer.byteLength(out) });
  } else {
    await fs.copyFile(path.join(root, file), target);
    const size = (await fs.stat(target)).size;
    rows.push({ file, before: size, after: size });
  }
}

const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
let before = 0;
let after = 0;
console.log('file'.padEnd(34) + 'before'.padStart(10) + 'after'.padStart(10));
for (const row of rows.sort((a, b) => b.after - a.after).slice(0, 12)) {
  before += row.before;
  after += row.after;
  console.log(row.file.padEnd(34) + kb(row.before).padStart(10) + kb(row.after).padStart(10));
}
const totalBefore = rows.reduce((s, r) => s + r.before, 0);
const totalAfter = rows.reduce((s, r) => s + r.after, 0);
console.log('-'.repeat(54));
console.log(`${rows.length} files`.padEnd(34) + kb(totalBefore).padStart(10) + kb(totalAfter).padStart(10));
console.log(`build: dist/ is ${kb(totalAfter)}, commit ${commit}`);
