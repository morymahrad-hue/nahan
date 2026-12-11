#!/usr/bin/env node
/**
 * Build the static panel into ./dist (served by GitHub Pages).
 */
import { build } from 'esbuild';
import { mkdir, writeFile, copyFile, readFile, rm } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const dist = path.join(root, 'dist');

await rm(dist, { recursive: true, force: true });
await mkdir(dist, { recursive: true });

// ---- bundle ----
const result = await build({
  entryPoints: [path.join(root, 'src/app.js')],
  bundle: true,
  format: 'esm',
  target: ['es2020'],
  minify: true,
  sourcemap: false,
  outfile: path.join(dist, 'app.js'),
  legalComments: 'none',
  logLevel: 'warning',
  loader: { '.woff2': 'file' },
});

// ---- html ----
const html = await readFile(path.join(root, 'index.html'), 'utf8');
await writeFile(path.join(dist, 'index.html'), html);

// ---- assets ----
for (const f of ['manifest.webmanifest', 'sw.js', 'favicon.svg', 'robots.txt']) {
  const src = path.join(root, 'assets', f);
  if (existsSync(src)) await copyFile(src, path.join(dist, f));
}

// ---- 404 fallback for SPA deep links on GH Pages ----
await copyFile(path.join(dist, 'index.html'), path.join(dist, '404.html'));

// ---- stamp the SW cache with the build hash so clients refresh ----
{
  const p = path.join(dist, 'sw.js');
  const sw = await readFile(p, 'utf8');
  const stamp = Date.now().toString(36);
  await writeFile(p, sw.replace(/moradpour-v[\w.]+/g, `moradpour-${stamp}`));
}

// ---- version stamp ----
await writeFile(path.join(dist, 'version.json'), JSON.stringify({ builtAt: new Date().toISOString(), bytes: result.metafile ? 0 : 0 }, null, 2));

const size = (await import('node:fs')).statSync(path.join(dist, 'app.js')).size;
console.log(`✅ built dist/ — app.js ${(size / 1024).toFixed(1)} kB`);
