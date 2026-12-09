// Distributed beside kit.json and the local archives. Run from the consumer app.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const kitRoot = dirname(fileURLToPath(import.meta.url));
const app = process.cwd();
assert.ok(existsSync(join(app, 'package.json')), 'Run from the consuming React Native project');
const kit = JSON.parse(readFileSync(join(kitRoot, 'kit.json'), 'utf8'));
const { values } = parseArgs({ options: { wordcraft: { type: 'boolean' } } });
const specs = [];
if (values.wordcraft) {
  assert.ok(kit.wordcraft, 'Choose a kit produced with --wordcraft-zip');
  const { file, sha256, webview } = kit.wordcraft;
  assert.match(file, /^wordcraft-web-[0-9.]+\.zip$/);
  assert.equal(createHash('sha256').update(readFileSync(join(kitRoot, file))).digest('hex'), sha256, 'Damaged WordCraft archive');
  specs.push(`react-native-webview@${webview}`);
}
for (const [name, { file, sha256 }] of Object.entries(kit.archives)) {
  assert.match(file, /^nitro-forge-[\w.-]+\.tgz$/);
  const archive = join(kitRoot, file);
  assert.equal(createHash('sha256').update(readFileSync(archive)).digest('hex'), sha256, `Damaged ${name} archive`);
  specs.push(`${name}@file:${relative(app, archive)}`);
}
for (const [name, spec] of Object.entries(kit.runtime)) specs.push(`${name}@${spec}`);
execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm', ['install', '--save-exact', ...specs], { cwd: app, stdio: 'inherit' });

if (values.wordcraft) {
  const output = join(kitRoot, 'offline');
  const receipt = join(kitRoot, 'wordcraft-installed.json');
  const identity = {
    zip: kit.wordcraft.sha256,
    bridge: kit.archives['@nitro-forge/quill'].sha256,
  };
  if (existsSync(output)) {
    assert.ok(existsSync(receipt), 'Existing offline resources have no matching installation receipt; move them before retrying');
    const previous = JSON.parse(readFileSync(receipt, 'utf8'));
    assert.deepEqual(previous.identity, identity, 'The existing offline resources came from a different kit');
    const page = createHash('sha256').update(readFileSync(join(output, 'index.html'))).digest('hex');
    assert.equal(previous.page, page, 'The installed WordCraft page has changed');
  } else {
    execFileSync(process.execPath, [
      join(app, 'node_modules/@nitro-forge/quill/embedding/wordcraft-assets.mjs'),
      join(kitRoot, kit.wordcraft.file), output,
    ], { stdio: 'inherit' });
    const page = createHash('sha256').update(readFileSync(join(output, 'index.html'))).digest('hex');
    writeFileSync(receipt, JSON.stringify({ identity, page }, null, 2) + '\n');
  }
}
