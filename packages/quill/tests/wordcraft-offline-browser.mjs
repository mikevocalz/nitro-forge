// Usage: node packages/quill/tests/wordcraft-offline-browser.mjs <prepared-index.html>
// Use the same Playwright installation as the web studio acceptance suite.
import assert from 'node:assert/strict';
import { WORDCRAFT_RELEASE } from '../embedding/wordcraft-assets.mjs';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';

const { chromium } = createRequire(new URL('../../../apps/studio-preview/package.json', import.meta.url))('playwright');
assert.ok(process.argv[2], 'Pass the index.html produced by wordcraft-assets.mjs.');
const url = pathToFileURL(resolve(process.argv[2])).href;
const browser = await chromium.launch({
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const network = [];
async function until(check, description) {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    const result = await check();
    if (result) return result;
    await delay(100);
  }
  throw new Error('Timed out ' + description);
}
// The 1440px canvas has a 24px avatar centred at (1411.5, 15.5). Sample its
// fill two pixels below the top edge, where the original circular avatar narrows.
async function checkAvatar(page) {
  const capture = await page.screenshot({ clip: { x: 1398, y: 0, width: 35, height: 32 } });
  const colors = await page.evaluate(async bytes => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    bitmap.close();
    const rgb = (x, y) => Array.from(ctx.getImageData(x, y, 1, 1).data.slice(0, 3));
    return { fill: rgb(14, 6), left: rgb(4, 6), right: rgb(23, 6), corner: rgb(1, 4), outside: rgb(30, 6) };
  }, [...capture]);
  assert.notDeepEqual(colors.fill, colors.outside, 'avatar must have a visible fill');
  assert.deepEqual(colors.corner, colors.outside, 'the outermost avatar corner should stay rounded');
  assert.deepEqual(colors.left, colors.fill, 'avatar top-left corner should have a 4px radius');
  assert.deepEqual(colors.right, colors.fill, 'avatar top-right corner should have a 4px radius');
}

try {
  const context = await browser.newContext({ offline: true, viewport: { width: 1440, height: 920 } });
  context.on('request', req => { if (/^https?:/.test(req.url())) network.push(req.url()); });
  await context.addInitScript(() => {
    window.receipts = [];
    window.ReactNativeWebView = { postMessage: json => window.receipts.push(JSON.parse(json)) };
  });
  async function launchEditor() {
    const page = await context.newPage();
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
    const startup = await until(() => page.evaluate(() => window.receipts.find(e => ['ready', 'error'].includes(e.type))), 'starting WordCraft');
    assert.equal(startup.type, 'ready', startup.message);
    assert.ok(startup.appVersion);
    return page;
  }
  const first = await launchEditor();
  const text = 'Quill offline DOCX round trip';
  await first.evaluate(async text => {
    await window.wordcraft.execute('file.new', {});
    await window.wordcraft.execute('text.insert', { text });
  }, text);
  await until(() => first.evaluate(() => window.receipts.some(e => e.type === 'dirty' && e.dirty)), 'waiting for local edit');
  await first.evaluate(async () => {
    await window.wordcraft.execute('ui.tab', { tab: 'Home' });
    await window.wordcraft.execute('select.all', {});
  });
  await first.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await checkAvatar(first);
  // A fresh profile lists Inter and then JetBrains Mono under All Fonts.
  const canvas = first.locator('canvas');
  await canvas.click({ position: { x: 303, y: 85 } });
  await canvas.click({ position: { x: 230, y: 176 } });
  await until(() => first.evaluate(async () => (await window.wordcraft.execute('format.state', {})).font === 'JetBrains Mono'),
    'applying JetBrains Mono through the ribbon font picker');
  await first.evaluate(() => window.NitroQuillWordCraft.watchRibbon(true));
  // Direct page commands use the same path as a click inside the canvas.
  await first.evaluate(() => window.wordcraft.execute('ui.tab', { tab: 'Layout' }));
  await until(() => first.evaluate(() => window.receipts.some(e => e.type === 'ribbonState' && e.tab === 'Layout')), 'syncing the native ribbon picker with the canvas');
  await first.evaluate(() => window.NitroQuillWordCraft.send({ type: 'ribbon', tab: 'Review', id: 'select-review' }));
  assert.ok(await first.evaluate(() => window.receipts.some(e => e.id === 'select-review' && e.type === 'dispatched')));
  assert.equal(await first.evaluate(async () => (await window.wordcraft.uiInspect({})).ui.tab), 'Review');
  await first.evaluate(() => window.NitroQuillWordCraft.send({ type: 'tool', tool: 'insertTable', id: 'table-dialog' }));
  assert.ok(await first.evaluate(() => window.receipts.some(e => e.id === 'table-dialog' && e.type === 'dispatched')));
  await first.evaluate(() => window.wordcraft.execute('ui.closeDialog', {}));
  await first.evaluate(() => window.NitroQuillWordCraft.send({ type: 'save', id: 'save-1' }));
  const file = await until(() => first.evaluate(() => window.receipts.find(e => e.type === 'file')), 'exporting DOCX');
  assert.match(file.name, /\.docx$/i);
  assert.equal(Buffer.from(file.base64, 'base64').readUInt32LE(0), 0x04034b50);
  await first.evaluate(() => window.NitroQuillWordCraft.send({ type: 'open', id: 'blocked', name: 'Closed.docx', base64: '' }));
  assert.ok(await first.evaluate(() => window.receipts.some(e => e.type === 'error' && e.id === 'blocked')));
  await first.evaluate(id => window.NitroQuillWordCraft.send({ type: 'ack', id }), file.id);
  await until(() => first.evaluate(() => window.receipts.filter(e => e.type === 'dirty').at(-1)?.dirty === false), 'confirming save');
  await first.close();

  const second = await launchEditor();
  await second.evaluate(({ name, base64 }) => window.NitroQuillWordCraft.send({ type: 'open', id: 'reopen', name, base64 }), file);
  await until(() => second.evaluate(async expected => {
    try {
      const doc = await window.wordcraft.docInspect({});
      return doc.pages > 0 && doc.blocks.some(block => block.text === expected);
    } catch { return false; } // File intake is asynchronous.
  }, text), 'reading DOCX in a fresh WordCraft session');
  const reopenedFont = await second.evaluate(async () => {
    await window.wordcraft.execute('select.all', {});
    const state = await window.wordcraft.execute('format.state', {});
    await window.wordcraft.execute('select.collapse', { end: true });
    return state.font;
  });
  assert.equal(reopenedFont, 'JetBrains Mono', 'the selected ribbon font should persist in DOCX');
  if (process.env.WORDCRAFT_SCREENSHOT) await second.screenshot({ path: process.env.WORDCRAFT_SCREENSHOT });
  // 0.21 introduced the Normal template commands. Exercise their effects in
  // this disposable profile, including the scope of a reset on open documents.
  if (WORDCRAFT_RELEASE.version !== '0.20.2') {
    const { initial, saved, reset, retained, cleared } = await second.evaluate(async () => {
      const execute = (id, params = {}) => window.wordcraft.execute(id, params);
      const snapshot = async () => {
        const { font, size } = await execute('format.state');
        const { anchor } = await execute('document.selection');
        const { resolved } = await execute('document.paragraph', { path: anchor.path });
        const { landscape } = await execute('layout.section');
        const styles = await execute('styles.list');
        return { font, size, spaceAfter: resolved.spaceAfter, landscape,
          hasCustomStyle: styles.some(entry => entry.name === 'Quill Test Callout') };
      };
      await execute('file.new');
      const initial = await snapshot();
      await execute('format.setDefault', { props: { font: 'JetBrains Mono', size: 17 }, scope: 'new' });
      await execute('para.setDefault', { props: { spaceAfter: 26 }, scope: 'new' });
      await execute('layout.orientation', { value: 'landscape' });
      await execute('layout.setDefault', { scope: 'new' });
      await execute('styles.create', { name: 'Quill Test Callout', basedOn: 'Normal' });
      await execute('styles.setDefault', { style: 'Quill Test Callout', scope: 'new' });
      await execute('file.new');
      const saved = await snapshot();
      const { reset } = await execute('defaults.reset');
      const retained = await snapshot();
      await execute('file.new');
      return { initial, saved, reset, retained, cleared: await snapshot() };
    });
    assert.deepEqual(saved, { font: 'JetBrains Mono', size: 17, spaceAfter: 26, landscape: true, hasCustomStyle: true });
    assert.equal(reset, true);
    assert.deepEqual(retained, saved, 'Reset changed the open document');
    assert.deepEqual(cleared, initial, 'Reset left custom defaults on new documents');
    console.log('Verified font, paragraph, page and style defaults and reset in the offline editor.');
  }
  assert.deepEqual(network, [], 'The offline editor attempted an HTTP request.');
  console.log('Offline WordCraft opened the saved DOCX in a fresh session.');
} finally { await browser.close(); }
