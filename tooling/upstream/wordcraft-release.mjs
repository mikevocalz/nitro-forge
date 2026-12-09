import assert from 'node:assert/strict';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pin = new URL('../../packages/quill/embedding/wordcraft-release.json', import.meta.url);

export function releasePin(release) {
  assert.equal(release.prerelease, false);
  assert.equal(release.draft, false);
  const version = /^v(\d+\.\d+\.\d+)$/.exec(release.tag_name)?.[1];
  assert.ok(version, 'Expected a stable WordCraft release');
  const name = `wordcraft-web-${version}.zip`;
  const assets = release.assets.filter(asset => asset.name === name);
  assert.equal(assets.length, 1, 'Expected exactly one upstream web distribution');
  const [{ browser_download_url: url, digest }] = assets;
  assert.equal(url, `https://github.com/storytold/wordcraft/releases/download/v${version}/${name}`);
  assert.match(digest, /^sha256:[a-f0-9]{64}$/);
  return { version, url, sha256: digest.slice(7) };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const response = await fetch('https://api.github.com/repos/storytold/wordcraft/releases/latest', {
    headers: process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {},
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, 200, 'Could not read the latest WordCraft release');
  const next = releasePin(await response.json());
  const previous = JSON.parse(readFileSync(pin));
  if (previous.version === next.version) assert.deepEqual(next, previous, 'Published bytes changed for the same WordCraft release');
  if (process.argv.includes('--write')) writeFileSync(pin, JSON.stringify(next, null, 2) + '\n');
  console.log(`WordCraft installed pin ${previous.version}, upstream stable ${next.version}`);
}
