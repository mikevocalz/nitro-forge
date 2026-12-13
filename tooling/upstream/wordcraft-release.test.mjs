import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isUpgrade, releasePin, sourceCommit } from './wordcraft-release.mjs';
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

test('WordCraft updates only advance to a new stable version', () => {
  const pin = releasePin(release);
  assert.equal(isUpgrade(pin, pin), false);
  assert.equal(isUpgrade(pin, { ...pin, version: '1.10.0' }), true);
  assert.equal(isUpgrade(pin, { ...pin, version: '2.0.0' }), true);
  assert.throws(() => isUpgrade(pin, { ...pin, version: '1.1.10' }), /rollback/);
  assert.throws(() => isUpgrade(pin, { ...pin, sha256: 'b'.repeat(64) }), /changed/);
});

test('resolve lightweight and annotated WordCraft tags and reject a moved source pin', () => {
  const pin = releasePin(release);
  const a = 'a'.repeat(40), b = 'b'.repeat(40);
  const tag = a + '\trefs/tags/v1.2.3';
  assert.equal(sourceCommit(pin.version, tag), a);
  assert.equal(sourceCommit(pin.version, tag + '\n' + b + '\trefs/tags/v1.2.3^{}'), b);
  assert.throws(() => sourceCommit('2.0.0', tag));
  assert.throws(() => isUpgrade({ ...pin, sourceSha: a }, { ...pin, sourceSha: b }), /tag moved/);
});
