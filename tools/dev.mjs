/** Dev loop: build + serve (rebuilds once on start). */
import { execSync } from 'node:child_process';
execSync('node tools/build.mjs', { stdio: 'inherit' });
await import('./serve.mjs');
