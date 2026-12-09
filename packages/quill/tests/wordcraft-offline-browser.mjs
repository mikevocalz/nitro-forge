// Usage: node packages/quill/tests/wordcraft-offline-browser.mjs <prepared-index.html>
// Use the same Playwright installation as the web studio acceptance suite.
import assert from 'node:assert/strict';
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
try {
  const context = await browser.newContext({ offline: true, viewport: { width: 1180, height: 820 } });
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
  await first.evaluate(() => window.NitroQuillWordCraft.send({ type: 'ribbon', tab: 'Review', id: 'select-review' }));
  assert.ok(await first.evaluate(() => window.receipts.some(e => e.id === 'select-review' && e.type === 'dispatched')));
  assert.equal(await first.evaluate(async () => (await window.wordcraft.uiInspect({})).ui.tab), 'Review');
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
  if (process.env.WORDCRAFT_SCREENSHOT) await second.screenshot({ path: process.env.WORDCRAFT_SCREENSHOT });
  assert.deepEqual(network, [], 'The offline editor attempted an HTTP request.');
  console.log('Offline WordCraft opened the saved DOCX in a fresh session.');
} finally { await browser.close(); }
