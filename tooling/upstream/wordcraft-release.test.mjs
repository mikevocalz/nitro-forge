import assert from 'node:assert/strict';
import { test } from 'node:test';
import { releasePin } from './wordcraft-release.mjs';
const name = 'wordcraft-web-1.2.3.zip';
const url = 'https://github.com/storytold/wordcraft/releases/download/v1.2.3/' + name;
const sha256 = 'a'.repeat(64);
const asset = { name, browser_download_url: url, digest: 'sha256:' + sha256 };
const release = { tag_name: 'v1.2.3', draft: false, prerelease: false, assets: [asset] };

test('matches only the official stable web archive and its published digest', () => {
  assert.deepEqual(releasePin(release), { version: '1.2.3', url, sha256 });
  for (const overrides of [{ draft: true }, { prerelease: true }, { assets: [] },
    { assets: [asset, asset] }, { assets: [{ ...asset, browser_download_url: 'https://example.org/file' }] },
    { assets: [{ ...asset, digest: null }] }]) {
    assert.throws(() => releasePin({ ...release, ...overrides }));
  }
});
