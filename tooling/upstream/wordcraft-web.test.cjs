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

test('pinned archive installs browser commands, dependencies and license notices', {skip: !process.env.WORDCRAFT_WEB_ZIP}, t => {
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
