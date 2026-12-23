import { readFileSync, realpathSync } from 'node:fs';
import { join, sep } from 'node:path';

const pin = JSON.parse(readFileSync(new URL('../nyc-tron.json', import.meta.url), 'utf8'));

// pnpm shortens long URL-based store keys. Compare the actual installed
// instance to Metro's source map instead of guessing its key from the URL.
export function isPinnedTronInstance(app, name, instance) {
  const archive = pin.packages[name];
  const manifest = JSON.parse(readFileSync(join(app, 'package.json'), 'utf8'));
  if (!archive || manifest.dependencies?.[name] !== archive.url) return false;
  const installed = realpathSync(join(app, 'node_modules', name)).split(sep).join('/');
  return installed.endsWith(`/node_modules/.pnpm/${instance}/node_modules/${name}`);
}
