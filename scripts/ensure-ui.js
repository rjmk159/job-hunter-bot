// Builds the Material UI page the first time (or after an update) if its packages are installed.
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const dist = path.join(root, 'ui', 'dist', 'index.html');
const src = path.join(root, 'ui-src');
const newest = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).reduce((m, e) => {
    const p = path.join(dir, e.name);
    return Math.max(m, e.isDirectory() ? newest(p) : fs.statSync(p).mtimeMs);
  }, 0);

const stale = !fs.existsSync(dist) || newest(src) > fs.statSync(dist).mtimeMs;
if (!stale) process.exit(0);
if (!fs.existsSync(path.join(root, 'node_modules', 'vite'))) {
  console.log('[ui] Material UI page not built (run `npm install` first). Using the basic page for now.');
  process.exit(0);
}
console.log('[ui] building the settings page…');
try {
  execSync('npx vite build', { cwd: root, stdio: 'inherit' });
} catch {
  console.log('[ui] build failed; the basic page will be used. Paste the error above to get it fixed.');
}
