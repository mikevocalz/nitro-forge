const assert = require('node:assert/strict');
const { test } = require('node:test');
const { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } = require('node:fs');
const { tmpdir } = require('node:os');
const { join } = require('node:path');
const { prepareOfficeWeb } = require('./office-web.cjs');

function directory(t) {
  const root = mkdtempSync(join(tmpdir(), 'office-web-test-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

test('other brands stage no spreadsheets or presentations', t => {
  const root = directory(t);
  prepareOfficeWeb(root, 'quill');
  assert.deepEqual(readdirSync(root), []);
});

for (const [id, name] of [['tally', 'gridcraft'], ['pitch', 'deckcraft'], ['folio', 'pdfcraft']]) {
  test(id + ' rejects a mismatched release before extraction', t => {
    const root = directory(t);
    const archive = join(root, 'invalid.zip');
    writeFileSync(archive, 'Wrong release');
    assert.throws(() => prepareOfficeWeb(root, id, { [id]: archive }), /checksum/);
    assert.deepEqual(readdirSync(root), ['invalid.zip']);
  });

  test(id + ' installs only its own browser release with local assets and notices', t => {
    const root = directory(t);
    prepareOfficeWeb(root, id);
    assert.deepEqual(readdirSync(root), [name]);
    const html = readFileSync(join(root, name, 'index.html'), 'utf8');
    assert.ok(html.includes('id="' + name + (id === 'folio' ? '"' : '_canvas"')));
    const prefix = /<base href="\.\/(v[\w.-]+)\/">/.exec(html)[1];
    const release = join(root, name, prefix);
    for (const file of ['NOTICE', 'LICENSE-MIT', 'LICENSE-APACHE', 'FONT-LICENSES.txt']) {
      assert.ok(readFileSync(join(release, file)).length > 0);
    }
    prepareOfficeWeb(root, id, { [id]: '/missing.zip' });
    const wasm = join(release, /module_or_path: '\.\/([^']+\.wasm)'/.exec(html)[1]);
    rmSync(wasm);
    prepareOfficeWeb(root, id);
    assert.ok(readFileSync(wasm).length > 0);
  });
}
