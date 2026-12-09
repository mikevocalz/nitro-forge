import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const upstream = JSON.parse(readFileSync(new URL('../../../packages/quill/embedding/wordcraft-release.json', import.meta.url)));
const archive = new URL('../../vendor/quill/wordcraft-web.zip', import.meta.url);
const manifest = new URL('../../../packages/quill/embedding/wordcraft-build.json', import.meta.url);
const patches = new URL('./', import.meta.url);
for (const name of readdirSync(patches).filter(file => file.endsWith('.patch'))) {
  const embedded = execFileSync('unzip', ['-p', fileURLToPath(archive), `wordcraft-web-${upstream.version}/${name}`]);
  assert.deepEqual(embedded, readFileSync(new URL(name, patches)), `Archive is missing the current ${name}`);
}

const bytes = readFileSync(archive);
const build = {
  version: upstream.version,
  upstreamSha256: upstream.sha256,
  file: `wordcraft-web-${upstream.version}.zip`,
  sha256: createHash('sha256').update(bytes).digest('hex'),
  gitBlob: createHash('sha1').update(`blob ${bytes.length}\0`).update(bytes).digest('hex'),
};

if (process.argv[2] === '--write') writeFileSync(manifest, JSON.stringify(build, null, 2) + '\n');
else assert.deepEqual(JSON.parse(readFileSync(manifest)), build, 'Quill distribution does not match its pinned release');
