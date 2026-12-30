import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { releasePin, run } from './office-release.mjs';
import office from './office-web.cjs';

const bytes = 'test archive';
const sha256 = createHash('sha256').update(bytes).digest('hex');
function pin(name, version, digest = sha256) {
  const url = `https://github.com/storytold/${name}/releases/download/v${version}/${name}-web-${version}.zip`;
  return { name, version, url, sha256: digest };
}

function release({ version, url, sha256 }) {
  const asset = { name: url.split('/').pop(), browser_download_url: url, digest: 'sha256:' + sha256 };
  return { tag_name: 'v' + version, draft: false, prerelease: false, assets: [asset] };
}

function fixture(t, candidate) {
  const root = mkdtempSync(join(tmpdir(), 'office-pin-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const file = join(root, 'pins.json');
  const output = join(root, 'output');
  const archive = join(root, 'test.zip');
  const pins = { tally: pin('gridcraft', '0.9.9'), pitch: pin('deckcraft', '1.10.3'), folio: pin('pdfcraft', '0.8.0') };
  writeFileSync(file, JSON.stringify(pins));
  writeFileSync(archive, bytes);
  const options = {
    file, output, token: 'test-token',
    fetchRelease: async (url, options) => {
      assert.equal(url, `https://api.github.com/repos/storytold/${candidate.name}/releases/latest`);
      assert.equal(options.redirect, 'error');
      assert.equal(options.headers.Authorization, 'Bearer test-token');
      return Response.json(release(candidate));
    },
    verifyArchive: next => office.archiveFor(next, archive),
  };
  return { root, file, output, options, pins };
}

test('each studio accepts only one official stable ZIP with SHA-256', () => {
  for (const [studio, name] of [['tally', 'gridcraft'], ['pitch', 'deckcraft'], ['folio', 'pdfcraft']]) {
    const expected = pin(name, '1.2.3');
    const metadata = release(expected);
    const [asset] = metadata.assets;
    assert.deepEqual(releasePin(studio, metadata), expected);
    for (const overrides of [
      { draft: true }, { prerelease: true }, { prerelease: undefined }, { tag_name: '1.2.3' },
      { assets: [] }, { assets: [asset, asset] }, { assets: [{ ...asset, digest: null }] },
      { assets: [{ ...asset, digest: 'sha256:abc' }] },
      { assets: [{ ...asset, browser_download_url: expected.url + '?latest' }] },
      { assets: [{ ...asset, browser_download_url: 'https://example.org/' + asset.name }] },
    ]) assert.throws(() => releasePin(studio, { ...metadata, ...overrides }));
    for (const version of ['01.2.3', '1.2', '1.2.3-rc1', '1.2.3+build']) {
      assert.throws(() => releasePin(studio, release(pin(name, version))));
    }
    assert.throws(() => releasePin(studio === 'tally' ? 'pitch' : 'tally', metadata));
  }
});

test('check reports drift without writing, write advances just one studio and is idempotent', async t => {
  for (const [studio, candidate] of [['tally', pin('gridcraft', '0.10.0')], ['pitch', pin('deckcraft', '2.0.0')], ['folio', pin('pdfcraft', '0.9.0')]]) {
    const { root, file, output, options, pins } = fixture(t, candidate);
    const args = ['--studio', studio];
    assert.equal(await run([...args, '--check'], options), 2);
    assert.equal(readFileSync(file, 'utf8'), JSON.stringify(pins));
    assert.equal(await run([...args, '--write'], options), 0);
    assert.deepEqual(office.readPins(file), { ...pins, [studio]: candidate });
    options.verifyArchive = () => assert.fail('Should not redownload a matching release');
    assert.equal(await run([...args, '--write'], options), 0);
    assert.equal(await run(args, options), 0);
    assert.equal(readFileSync(output, 'utf8'), 'changed=true\nchanged=true\nchanged=false\nchanged=false\n');
    assert.deepEqual(readdirSync(root).sort(), ['output', 'pins.json', 'test.zip']);
  }
});

test('downgrades, republished tags and mismatched bytes fail before changing pins or outputs', async t => {
  for (const [candidate, message] of [
    [pin('deckcraft', '1.9.99'), /downgrade/],
    [pin('deckcraft', '1.10.2'), /downgrade/],
    [pin('deckcraft', '1.10.3', 'a'.repeat(64)), /Checksum changed/],
    [pin('deckcraft', '1.10.4', 'a'.repeat(64)), /checksum/],
  ]) {
    const { file, output, options, pins } = fixture(t, candidate);
    await assert.rejects(run(['--studio', 'pitch', '--write'], options), message);
    assert.equal(readFileSync(file, 'utf8'), JSON.stringify(pins));
    assert.equal(existsSync(output), false);
  }
});

test('invalid arguments and upstream failures cannot signal a successful check', async t => {
  const { options, file, output, pins } = fixture(t, pin('gridcraft', '1.2.3'));
  const args = ['--studio', 'tally'];
  for (const invalid of [[], ['--studio', 'quill'], [...args, '--check', '--write'],
    [...args, '--studio', 'pitch'], [...args, '--force']]) {
    await assert.rejects(run(invalid, options));
  }
  options.fetchRelease = async () => new Response(null, { status: 403 });
  await assert.rejects(run([...args, '--write'], options), /HTTP 403/);
  assert.equal(readFileSync(file, 'utf8'), JSON.stringify(pins));
  assert.equal(existsSync(output), false);
});

test('builds also reject malformed or redirected local pins', () => {
  const pins = office.readPins();
  for (const fields of [{ name: 'deckcraft' }, { url: 'https://example.org/' }, { sha256: '' }]) {
    assert.throws(() => office.validatePin('tally', { ...pins.tally, ...fields }));
  }
});
