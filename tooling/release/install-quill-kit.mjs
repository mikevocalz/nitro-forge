// Distributed beside kit.json and the local archives. Run from the consumer app.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const kitRoot = dirname(fileURLToPath(import.meta.url));
const app = process.cwd();
assert.ok(existsSync(join(app, 'package.json')), 'Run from the consuming React Native project');
const kit = JSON.parse(readFileSync(join(kitRoot, 'kit.json'), 'utf8'));
const specs = [];
for (const [name, { file, sha256 }] of Object.entries(kit.archives)) {
  assert.match(file, /^nitro-forge-[\w.-]+\.tgz$/);
  const archive = join(kitRoot, file);
  assert.equal(createHash('sha256').update(readFileSync(archive)).digest('hex'), sha256, `Damaged ${name} archive`);
  specs.push(`${name}@file:${relative(app, archive)}`);
}
for (const [name, spec] of Object.entries(kit.runtime)) specs.push(`${name}@${spec}`);
execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--save-exact', ...specs], { cwd: app, stdio: 'inherit' });
