#!/usr/bin/env node
// Prepare the ordinary browser distribution. The native WebView uses its own
// transport for Open/Save; here the upstream app uses browser pickers directly.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const pin = require('./wordcraft-build.json');

function sha256(file) {
  return createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

const checkout = path.join(__dirname, '../../../tooling/vendor/quill/wordcraft-web.zip');

// The checkout may store large builds in numbered pieces. Consumers always
// receive one ordinary ZIP, verified against the original distribution.
function materialize(local) {
  const cache = path.join(os.tmpdir(), 'nitro-forge-wordcraft');
  fs.mkdirSync(cache, { recursive: true });
  const archive = path.join(cache, pin.sha256 + '.zip');
  // Always inspect local parts, even if another checkout primed the cache.
  if (!local && fs.existsSync(archive) && sha256(archive) === pin.sha256) return archive;
  const temp = fs.mkdtempSync(path.join(cache, 'prepare-'));
  try {
    const file = path.join(temp, 'release.zip');
    const blobs = pin.gitParts ?? [pin.gitBlob];
    assert.ok(Array.isArray(blobs) && blobs.length > 0 && blobs.length <= 100);
    for (const [index, sha] of blobs.entries()) {
      assert.match(sha, /^[a-f0-9]{40}$/);
      const part = local ? checkout + '.' + String(index).padStart(2, '0') : path.join(temp, 'part');
      if (!local) {
        const url = 'https://api.github.com/repos/mikevocalz/nitro-forge/git/blobs/' + sha;
        execFileSync('curl', ['--fail', '--location', '--silent', '--show-error', '--retry', '2', '--max-time', '180',
          '-H', 'Accept: application/vnd.github.raw+json', '--output', part, url], { stdio: 'inherit' });
      }
      const bytes = fs.readFileSync(part);
      const id = createHash('sha1').update('blob ' + bytes.length + '\0').update(bytes).digest('hex');
      assert.equal(id, sha, 'Unexpected WordCraft Git blob at index ' + index);
      fs.appendFileSync(file, bytes);
    }
    assert.equal(sha256(file), pin.sha256, 'Unexpected Quill WordCraft archive checksum');
    fs.renameSync(file, archive);
    return archive;
  } finally { fs.rmSync(temp, { recursive: true, force: true }); }
}

function resolveCheckoutArchive() {
  return pin.gitParts ? materialize(true) : checkout;
}

function resolveWordCraftArchive(zip = process.env.WORDCRAFT_WEB_ZIP) {
  const bundled = path.join(__dirname, pin.file);
  let archive = zip;
  if (!archive && fs.existsSync(bundled)) archive = bundled;
  if (!archive && fs.existsSync(path.dirname(checkout))) archive = resolveCheckoutArchive();
  if (!archive) archive = materialize(false);
  assert.equal(sha256(archive), pin.sha256, 'Unexpected Quill WordCraft archive checksum');
  return path.resolve(archive);
}

function prepareWordCraftWeb(destination, zip = process.env.WORDCRAFT_WEB_ZIP) {
  const root = path.resolve(destination);
  const version = 'v' + pin.version + '-' + pin.sha256.slice(0, 12);
  const release = path.join(root, version);
  const index = path.join(root, 'index.html');
  const releaseIndex = path.join(release, 'index.html');
  const entry = html => html.replace('<head>', '<head><base href="./' + version + '/">');
  if (fs.existsSync(releaseIndex) && fs.existsSync(index) &&
      fs.readFileSync(index, 'utf8') === entry(fs.readFileSync(releaseIndex, 'utf8'))) return;

  fs.mkdirSync(root, {recursive: true});
  const temp = fs.mkdtempSync(path.join(root, '.prepare-'));
  try {
    const archive = resolveWordCraftArchive(zip);
    execFileSync('unzip', ['-q', path.resolve(archive), '-d', temp]);
    const unpacked = path.join(temp, 'wordcraft-web-' + pin.version);
    const html = fs.readFileSync(path.join(unpacked, 'index.html'), 'utf8');
    assert.ok(html.includes('<head>') && html.includes('id="wordcraft_canvas"'), 'Unexpected WordCraft browser entry');
    for (const name of ['NOTICE', 'LICENSE-MIT', 'LICENSE-APACHE', 'ATTRIBUTION.md']) fs.accessSync(path.join(unpacked, name));
    // The directory and then its public entry become visible only after the
    // checksum verification and extraction finish. Competing builds can reuse the winner.
    try { fs.renameSync(unpacked, release); }
    catch (err) { if (!['ENOTEMPTY', 'EEXIST'].includes(err.code) || !fs.existsSync(releaseIndex)) throw err; }
    const next = path.join(temp, 'entry.html');
    fs.writeFileSync(next, entry(html));
    fs.renameSync(next, index);
  } finally { fs.rmSync(temp, {recursive: true, force: true}); }
}

module.exports = { prepareWordCraftWeb, resolveWordCraftArchive, resolveCheckoutArchive };
if (require.main === module) {
  const [destination, archive, ...extra] = process.argv.slice(2);
  if (destination === '--archive' && !archive) {
    console.log(resolveWordCraftArchive());
    return;
  }
  assert.ok(destination && !extra.length, 'Usage: node wordcraft-web-assets.cjs <public/engines/wordcraft> [quill-release.zip]');
  prepareWordCraftWeb(destination, archive);
}
