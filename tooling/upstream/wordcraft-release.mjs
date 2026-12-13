import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const pin = new URL('../../packages/quill/embedding/wordcraft-release.json', import.meta.url);

export function releasePin(release) {
  assert.equal(release.prerelease, false);
  assert.equal(release.draft, false);
  const version = /^v((?:0|[1-9]\d*)\.(?:0|[1-9]\d*)\.(?:0|[1-9]\d*))$/.exec(release.tag_name)?.[1];
  assert.ok(version, 'Expected a stable WordCraft release');
  const name = `wordcraft-web-${version}.zip`;
  const assets = release.assets.filter(asset => asset.name === name);
  assert.equal(assets.length, 1, 'Expected exactly one upstream web distribution');
  const [{ browser_download_url: url, digest }] = assets;
  assert.equal(url, `https://github.com/storytold/wordcraft/releases/download/v${version}/${name}`);
  assert.match(digest, /^sha256:[a-f0-9]{64}$/);
  return { version, url, sha256: digest.slice(7) };
}

export function sourceCommit(version, refs) {
  const tag = 'refs/tags/v' + version;
  const commits = new Map(refs.trim().split('\n').map(line => line.split('\t').reverse()));
  const sha = commits.get(tag + '^{}') ?? commits.get(tag);
  assert.match(sha, /^[a-f0-9]{40}$/, 'Expected a matching WordCraft release tag');
  return sha;
}

function verifyPublishedArchive(next) {
  const dir = mkdtempSync(resolve(tmpdir(), 'wordcraft-release-'));
  try {
    const path = resolve(dir, 'upstream.zip');
    execFileSync('curl', ['-fsSL', '--proto', '=https', '--retry', '2', '--max-time', '180', '-o', path, next.url]);
    assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), next.sha256, 'Unexpected upstream WordCraft bytes');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function isUpgrade(previous, next) {
  const before = previous.version.split('.').map(BigInt);
  const after = next.version.split('.').map(BigInt);
  for (let i = 0; i < before.length; i++) {
    assert.ok(after[i] >= before[i], 'Refusing WordCraft release rollback');
    if (after[i] > before[i]) return true;
  }
  assert.equal(next.sha256, previous.sha256, 'Published bytes changed for the same WordCraft release');
  assert.equal(next.url, previous.url);
  if (previous.sourceSha) assert.equal(next.sourceSha, previous.sourceSha, 'WordCraft release tag moved');
  return false;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const response = await fetch('https://api.github.com/repos/storytold/wordcraft/releases/latest', {
    headers: process.env.GITHUB_TOKEN ? { Authorization: 'Bearer ' + process.env.GITHUB_TOKEN } : {},
    redirect: 'error',
    signal: AbortSignal.timeout(30000),
  });
  assert.equal(response.status, 200, 'Could not read the latest WordCraft release');
  const next = releasePin(await response.json());
  const previous = JSON.parse(readFileSync(pin));
  const tag = 'refs/tags/v' + next.version;
  next.sourceSha = sourceCommit(next.version, execFileSync('git', ['ls-remote', '--tags',
    'https://github.com/storytold/wordcraft.git', tag, tag + '^{}'], { encoding: 'utf8', timeout: 60_000 }));
  if (isUpgrade(previous, next) && process.argv.includes('--write')) {
    verifyPublishedArchive(next);
    writeFileSync(pin, JSON.stringify(next, null, 2) + '\n');
  }
  console.log(`WordCraft installed pin ${previous.version}, upstream stable ${next.version}`);
}
