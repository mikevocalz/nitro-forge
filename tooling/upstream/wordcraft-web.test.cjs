const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { expoServesWeb, prepareWordCraftWeb } = require('./wordcraft-web.cjs');

test('only web-capable Expo commands prepare browser assets', () => {
  for (const args of [['start'], ['start', '--web'], ['export'], ['export', '-p', 'web'], ['export', '--platform=all']]) assert.ok(expoServesWeb(args));
  for (const args of [['start', '--ios'], ['config'], ['prebuild'], ['export:embed'], ['export', '--platform=android']]) assert.equal(expoServesWeb(args), false);
});

test('checksum failure publishes no browser asset', t => {
  const root = mkdtempSync(join(tmpdir(), 'quill-web-test-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  const archive = join(root, 'invalid.zip');
  writeFileSync(archive, 'Not the upstream release');
  assert.throws(() => prepareWordCraftWeb(join(root, 'public'), archive), /checksum/);
  assert.deepEqual(readdirSync(join(root, 'public')), []);
});

test('pinned archive installs browser commands, dependencies and license notices', t => {
  const root = mkdtempSync(join(tmpdir(), 'quill-web-release-'));
  t.after(() => rmSync(root, {recursive: true, force: true}));
  prepareWordCraftWeb(root);
  const html = readFileSync(join(root, 'index.html'), 'utf8');
  const prefix = /<base href="\.\/(v[\w.-]+)\/">/.exec(html)[1];
  assert.match(html, /<canvas id="wordcraft_canvas"><\/canvas>/);
  assert.doesNotMatch(html, /data-host|ReactNativeWebView/);
  for (const [,file] of html.matchAll(/(?:href|module_or_path:)\s*=?\s*['"]\.\/([^'"]+\.(?:ico|js|wasm))['"]/g)) {
    assert.ok(readFileSync(join(root, prefix, file)).length > 0);
  }
  assert.ok(readFileSync(join(root, prefix, 'NOTICE')).length > 0);
  prepareWordCraftWeb(root, '/missing.zip'); // Reuse a complete installation.
  assert.equal(readFileSync(join(root, 'index.html'), 'utf8'), html);
});

test('a multipart pin verifies each part and the whole ZIP, including on warm cache hits', t => {
  const { createHash } = require('node:crypto');
  const { mkdirSync, copyFileSync, unlinkSync } = require('node:fs');
  const root = mkdtempSync(join(tmpdir(), 'forge-split-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const embed = join(root, 'packages/quill/embedding');
  const vendor = join(root, 'tooling/vendor/quill');
  mkdirSync(embed, { recursive: true });
  mkdirSync(vendor, { recursive: true });
  const helper = join(embed, 'wordcraft-web-assets.cjs');
  copyFileSync(require.resolve('../../packages/quill/embedding/wordcraft-web-assets.cjs'), helper);
  const pieces = [Buffer.from([80, 75, 3, 4]), Buffer.from(root)];
  const bytes = Buffer.concat(pieces);
  const gitParts = pieces.map((part, i) => {
    writeFileSync(join(vendor, 'wordcraft-web.zip.0' + i), part);
    return createHash('sha1').update('blob ' + part.length + '\0').update(part).digest('hex');
  });
  const pin = { file: 'test.zip', gitParts, sha256: createHash('sha256').update(bytes).digest('hex') };
  writeFileSync(join(embed, 'wordcraft-build.json'), JSON.stringify(pin));
  const { resolveCheckoutArchive, resolveWordCraftArchive } = require(helper);
  const archive = resolveCheckoutArchive();
  t.after(() => rmSync(archive, { force: true }));
  assert.deepEqual(readFileSync(archive), bytes);
  const last = join(vendor, 'wordcraft-web.zip.01');
  writeFileSync(last, pieces[0]);
  assert.throws(resolveCheckoutArchive, /Git blob at index 1/);
  unlinkSync(last);
  assert.throws(resolveCheckoutArchive, /ENOENT/);
  // A standalone kit works with its bundled ZIP and no Git checkout.
  writeFileSync(join(embed, pin.file), bytes);
  assert.equal(resolveWordCraftArchive(null), join(embed, pin.file));
  writeFileSync(last, pieces[1]);
  require(join(embed, 'wordcraft-build.json')).sha256 = 'a'.repeat(64);
  assert.throws(resolveCheckoutArchive, /checksum/);
});
