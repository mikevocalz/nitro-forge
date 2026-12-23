import assert from 'node:assert/strict';
import { appendFileSync, mkdtempSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import office from './office-web.cjs';

const { sources, validatePin, readPins, archiveFor } = office;
const pinFile = fileURLToPath(new URL('./office-releases.json', import.meta.url));

export function releasePin(studio, release) {
  assert.ok(Object.hasOwn(sources, studio), 'Expected tally, pitch or folio');
  const name = sources[studio];
  assert.equal(release.draft, false, 'Expected a published release');
  assert.equal(release.prerelease, false, 'Expected a stable release');
  assert.match(release.tag_name, /^v/, 'Expected a version tag');
  const version = release.tag_name.slice(1);
  const assets = release.assets.filter(asset => asset.name === `${name}-web-${version}.zip`);
  assert.equal(assets.length, 1, 'Expected exactly one upstream web distribution');
  const [{ browser_download_url: url, digest }] = assets;
  assert.match(digest, /^sha256:[a-f0-9]{64}$/, 'Missing or malformed upstream SHA-256');
  return validatePin(studio, { name, version, url, sha256: digest.slice(7) });
}

function isUpgrade(previous, next) {
  const before = previous.version.split('.').map(BigInt);
  const after = next.version.split('.').map(BigInt);
  for (let i = 0; i < before.length; i++) {
    assert.ok(after[i] >= before[i], `Refusing downgrade from ${previous.version} to ${next.version}`);
    if (after[i] > before[i]) return true;
  }
  assert.equal(next.sha256, previous.sha256, 'Checksum changed for an already pinned version');
  return false;
}

function savePins(file, pins) {
  const temp = mkdtempSync(join(dirname(file), '.office-release-'));
  try {
    const staged = join(temp, 'pins.json');
    writeFileSync(staged, JSON.stringify(pins, null, 2) + '\n');
    renameSync(staged, file);
  } finally { rmSync(temp, { recursive: true, force: true }); }
}

export async function run(args, {
  file = pinFile, output = process.env.GITHUB_OUTPUT, token = process.env.GITHUB_TOKEN,
  fetchRelease = fetch, verifyArchive = archiveFor,
} = {}) {
  const { values: { studio: studios, check, write } } = parseArgs({
    args,
    options: {
      studio: { type: 'string', multiple: true },
      check: { type: 'boolean' },
      write: { type: 'boolean' },
    },
  });
  assert.ok(studios?.length === 1 && Object.hasOwn(sources, studios[0]) && !(check && write),
    'Usage: node tooling/upstream/office-release.mjs --studio tally|pitch|folio [--check|--write]');
  const [studio] = studios;
  const name = sources[studio];
  const response = await fetchRelease(`https://api.github.com/repos/storytold/${name}/releases/latest`, {
    headers: token ? { Authorization: 'Bearer ' + token } : {},
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Unable to fetch ${name} release (HTTP ${response.status})`);
  const next = releasePin(studio, await response.json());
  const pins = readPins(file);
  const previous = pins[studio];
  const changed = isUpgrade(previous, next);
  if (changed) {
    console.warn(`Review tooling/licenses/office-web-fonts.txt against ${name} v${next.version} before merging.`);
  }
  if (changed && write) {
    // Validate the actual bytes with the same checksum gate used by Expo and Vite.
    verifyArchive(next);
    assert.deepEqual(readPins(file), pins, 'Pins changed during download. Retry the update.');
    savePins(file, { ...pins, [studio]: next });
  }
  if (output) appendFileSync(output, `changed=${changed}\n`);
  console.log(`${studio} (${name}) installed pin ${previous.version}, upstream stable ${next.version}`);
  return changed && !write ? 2 : 0;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await run(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
