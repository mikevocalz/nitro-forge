import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveCheckoutArchive } from '../../../packages/quill/embedding/wordcraft-web-assets.cjs';

const upstream = JSON.parse(readFileSync(new URL('../../../packages/quill/embedding/wordcraft-release.json', import.meta.url)));
const writing = process.argv[2] === '--write';
const archive = writing ? fileURLToPath(new URL('../../vendor/quill/wordcraft-web.zip', import.meta.url))
  : resolveCheckoutArchive();
const manifest = new URL('../../../packages/quill/embedding/wordcraft-build.json', import.meta.url);
const patches = new URL('./', import.meta.url);
for (const name of readdirSync(patches).filter(file => file.endsWith('.patch'))) {
  const embedded = execFileSync('unzip', ['-p', archive, `wordcraft-web-${upstream.version}/${name}`]);
  const folder = name === 'scoped-control-corners.patch' && upstream.version !== '0.20.2' ? 'stateful/' : '';
  assert.deepEqual(embedded, readFileSync(new URL(folder + name, patches)), `Archive is missing the current ${name}`);
}

const bytes = readFileSync(archive);
const sha256 = createHash('sha256').update(bytes).digest('hex');
const notice = execFileSync('unzip', ['-p', archive, `wordcraft-web-${upstream.version}/QUILL-BUILD.txt`], { encoding: 'utf8' });
const fields = Object.fromEntries(notice.split('\n').filter(line => line.includes(': ')).map(line => line.split(': ')));
if (upstream.version !== '0.20.2') {
  assert.match(upstream.sourceSha, /^[0-9a-f]{40}$/);
  assert.equal(fields['WordCraft source'], upstream.sourceSha, 'Quill build source does not match its pin');
}
// This first Quill artifact predates tool-version fields in its internal notice.
const packaging = sha256 === '47af29c280d67ef88c32a90d436de683b1dd589cc2001f078575bb08e7373b7e'
  ? { profile: 'release', trunk: '0.21.14', wasmBindgen: '0.2.129', wasmOpt: '0' }
  : { profile: fields.Profile, trunk: fields.Trunk, wasmBindgen: fields['wasm-bindgen'], wasmOpt: fields['wasm-opt'] };
assert.equal(packaging.profile, 'release');
assert.match(packaging.trunk, /^\d+\.\d+\.\d+/);
assert.match(packaging.wasmBindgen, /^\d+\.\d+\.\d+/);
assert.ok(['0', 'z'].includes(packaging.wasmOpt), 'Unknown wasm-opt packaging level');
const build = {
  version: upstream.version,
  upstreamSha256: upstream.sha256,
  file: `wordcraft-web-${upstream.version}.zip`,
  sha256,
  packaging,
  gitBlob: createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),
};

if (writing) writeFileSync(manifest, JSON.stringify(build, null, 2) + '\n');
else {
  // resolveCheckoutArchive has already checked each ordered part and the ZIP.
  const { gitParts, ...pinned } = JSON.parse(readFileSync(manifest));
  assert.deepEqual(pinned, build, 'Quill distribution does not match its pinned release');
}
