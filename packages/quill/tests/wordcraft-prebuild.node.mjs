import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import withBrand from '../../../tooling/brand/plugin.cjs';

const projectRoot = fileURLToPath(new URL('../../../apps/example', import.meta.url));
const pinnedArchive = process.env.WORDCRAFT_WEB_ZIP;
function configure(studio) {
  return withBrand({ name: 'Forge', slug: 'forge', _internal: { projectRoot } }, {
    manifest: './brands/' + studio + '.json', allowWordCraft: true,
  });
}

function useEnvironment(t, values) {
  for (const [name, value] of Object.entries(values)) {
    const prior = process.env[name];
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
    t.after(() => { if (prior === undefined) delete process.env[name]; else process.env[name] = prior; });
  }
}

async function runAndroidMod(config, destination) {
  await config.mods.android.dangerous({ ...config, modRequest: {
    projectRoot, platform: 'android', platformProjectRoot: destination, modName: 'dangerous',
  } });
  return readFileSync(join(destination, 'app/src/main/assets/ForgeWordCraft/index.html'), 'utf8');
}

test('Quill metadata enables the full editor without fetching assets; other brands install no WordCraft mod', t => {
  useEnvironment(t, { FORGE_BRAND_FILE: undefined, FORGE_WORDCRAFT_ASSETS: undefined, WORDCRAFT_WEB_ZIP: '/missing.zip' });
  const quill = configure('quill');
  assert.equal(quill.extra.wordcraftBundled, true);
  assert.equal(typeof quill.mods.ios.xcodeproj, 'function');
  assert.equal(typeof quill.mods.android.dangerous, 'function');
  for (const studio of ['suite', 'prism']) {
    const other = configure(studio);
    assert.equal(other.extra.wordcraftBundled, undefined);
    assert.equal(other.mods.android.dangerous, undefined);
  }
});

test('an explicit native page is copied even when the release archive is unavailable', async t => {
  const root = mkdtempSync(join(tmpdir(), 'quill-resource-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const assets = join(root, 'custom');
  mkdirSync(assets);
  writeFileSync(join(assets, 'index.html'), 'custom native page');
  useEnvironment(t, { FORGE_BRAND_FILE: undefined, FORGE_WORDCRAFT_ASSETS: assets, WORDCRAFT_WEB_ZIP: '/missing.zip' });
  assert.equal(await runAndroidMod(configure('quill'), root), 'custom native page');
});

test('default branded prebuild installs the full pinned WebView and native save bridge', { skip: !pinnedArchive }, async t => {
  const root = mkdtempSync(join(tmpdir(), 'quill-native-prebuild-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  useEnvironment(t, { FORGE_BRAND_FILE: undefined, FORGE_WORDCRAFT_ASSETS: undefined, WORDCRAFT_WEB_ZIP: pinnedArchive });
  const html = await runAndroidMod(configure('quill'), root);
  assert.ok(html.includes('NitroQuillWordCraft') && html.includes('id="wordcraft_canvas"') && html.includes("DecompressionStream('gzip')"));
});
