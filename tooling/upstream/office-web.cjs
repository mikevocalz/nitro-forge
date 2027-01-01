'use strict';

// Stage the official web releases beside WordCraft for same-origin embedding.
// Offline builds can supply GRIDCRAFT_WEB_ZIP, DECKCRAFT_WEB_ZIP and PDFCRAFT_WEB_ZIP.
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');
const { createHash } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const sources = Object.freeze({ tally: 'gridcraft', pitch: 'deckcraft', folio: 'pdfcraft' });

function validatePin(studio, pin) {
  assert.ok(Object.hasOwn(sources, studio), 'Expected tally, pitch or folio');
  const { name, version, url, sha256 } = pin;
  assert.equal(name, sources[studio], 'Unexpected source for ' + studio);
  assert.match(version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'Expected a stable release');
  assert.equal(url, `https://github.com/storytold/${name}/releases/download/v${version}/${name}-web-${version}.zip`,
    'Unexpected web release URL');
  assert.match(sha256, /^[a-f0-9]{64}$/, 'Expected a SHA-256 checksum');
  return pin;
}

function readPins(file = path.join(__dirname, 'office-releases.json')) {
  const pins = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.deepEqual(Object.keys(pins).sort(), Object.keys(sources).sort());
  for (const studio of Object.keys(sources)) validatePin(studio, pins[studio]);
  return pins;
}

const digest = file => createHash('sha256').update(fs.readFileSync(file)).digest('hex');
function archiveFor({ name, url, sha256 }, override) {
  const variable = name.toUpperCase() + '_WEB_ZIP';
  const archive = override ?? process.env[variable];
  if (archive) {
    assert.equal(digest(archive), sha256, 'Unexpected ' + variable + ' checksum');
    return path.resolve(archive);
  }

  const cache = path.join(os.tmpdir(), 'nitro-forge-office');
  fs.mkdirSync(cache, { recursive: true });
  const target = path.join(cache, sha256 + '.zip');
  if (fs.existsSync(target) && digest(target) === sha256) return target;
  const temp = fs.mkdtempSync(path.join(cache, 'download-'));
  try {
    const file = path.join(temp, 'release.zip');
    execFileSync('curl', ['--fail', '--location', '--silent', '--show-error', '--retry', '2',
      '--max-time', '180', '--output', file, url], { stdio: 'inherit' });
    assert.equal(digest(file), sha256, 'Unexpected ' + name + ' download checksum');
    fs.renameSync(file, target);
    return target;
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}

function prepareOfficeWeb(engines, engine, archives = {}) {
  for (const [id, pin] of Object.entries(readPins())) {
    if (engine && id !== engine) continue;
    const { name, version, sha256 } = pin;
    const root = path.resolve(engines, name);
    const prefix = 'v' + version + '-' + sha256.slice(0, 12);
    const release = path.join(root, prefix);
    const index = path.join(root, 'index.html');
    const original = path.join(release, 'index.html');
    const entry = html => html.replace('<head>', `<head><!-- Forge host --><base href="./${prefix}/">`);
    const notices = ['NOTICE', 'LICENSE-MIT', 'LICENSE-APACHE', 'FONT-LICENSES.txt'];
    function complete() {
      if (!fs.existsSync(original)) return false;
      const html = fs.readFileSync(original, 'utf8');
      const resources = Array.from(html.matchAll(/href="\.\/([^"]+\.(?:js|wasm|ico))"/g), match => match[1]);
      return resources.some(file => file.endsWith('.wasm')) &&
        [...notices, ...resources].every(file => fs.statSync(path.join(release, file), { throwIfNoEntry: false })?.size);
    }
    if (complete() && fs.existsSync(index) &&
        fs.readFileSync(index, 'utf8') === entry(fs.readFileSync(original, 'utf8'))) continue;

    const archive = archiveFor(pin, archives[id]);
    fs.mkdirSync(root, { recursive: true });
    const temp = fs.mkdtempSync(path.join(root, '.prepare-'));
    try {
      execFileSync('unzip', ['-q', archive, '-d', temp]);
      const unpacked = path.join(temp, `${name}-web-${version}`);
      const html = fs.readFileSync(path.join(unpacked, 'index.html'), 'utf8');
      assert.ok(html.includes('<head>') && new RegExp(`id="${name}(_canvas)?"`).test(html), 'Unexpected ' + name + ' browser entry');
      fs.copyFileSync(path.join(__dirname, '../licenses/office-web-fonts.txt'), path.join(unpacked, 'FONT-LICENSES.txt'));
      for (const file of notices) fs.accessSync(path.join(unpacked, file));

      // Keep the original entry and resources together. Publish the host entry
      // last, allowing concurrent Expo and Vite workers to use the first copy.
      try { fs.renameSync(unpacked, release); }
      catch (error) {
        if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error;
        // A partially cleaned copy may still have its index but lack the WASM.
        if (!complete()) fs.cpSync(unpacked, release, { recursive: true });
      }
      assert.ok(complete(), 'Incomplete ' + name + ' release');
      const next = path.join(temp, 'entry.html');
      fs.writeFileSync(next, entry(html));
      fs.renameSync(next, index);
    } finally { fs.rmSync(temp, { recursive: true, force: true }); }
  }
}

module.exports = { prepareOfficeWeb, sources, validatePin, readPins, archiveFor };
