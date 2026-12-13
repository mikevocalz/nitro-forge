import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../embedding/wordcraft-page.js', import.meta.url), 'utf8');
function page() {
  const window = new EventTarget();
  const canvas = new EventTarget();
  const messages = [];
  window.ReactNativeWebView = { postMessage: value => messages.push(JSON.parse(value)) };
  const commands = [];
  window.wordcraft = { execute: async (name, params) => { commands.push([name, { ...params }]); if (name === 'ui.dialog') return { dialog: params.name === 'font' ? 'font' : null }; } };
  runInNewContext(source, { window, document: Object.assign(new EventTarget(), { getElementById: () => canvas }), Event, CustomEvent, Uint8Array, btoa, atob });
  const app = (name, detail) => canvas.dispatchEvent(new CustomEvent('wordcraft:' + name, { detail }));
  app('ready', { appVersion: '0.20.2' });
  return { app, canvas, messages, commands, send: window.NitroQuillWordCraft.send };
}

test('DOCX bytes are retained while a write is unacknowledged, including after upstream marks its own document clean', async () => {
  const { app, messages, send } = page();
  app('dirty', { dirty: true });
  await send({ type: 'save', id: 'r1' });
  app('save', { name: 'Draft.docx', saveAs: false, bytes: Uint8Array.of(0, 0xff, 0xfe).buffer });
  app('dirty', { dirty: false });
  const file = messages.find(e => e.type === 'file');
  assert.deepEqual(file, { type: 'file', id: 'r1', name: 'Draft.docx', saveAs: false, base64: 'AP/+' });
  assert.equal(messages.filter(e => e.type === 'dirty').at(-1).dirty, true);
  await send({ type: 'open', id: 'r2', name: 'Other.docx', base64: 'AAA=' });
  assert.equal(messages.at(-1).type, 'error');
  await send({ type: 'retry', id: 'r1' });
  assert.deepEqual(messages.at(-1), file);
  await send({ type: 'ack', id: 'r1' });
  assert.equal(messages.at(-1).dirty, false);
});

test('exports keep separate receipts and open sends exactly the supplied document bytes', async () => {
  const { app, canvas, messages, send } = page();
  let opened;
  canvas.addEventListener('wordcraft:open', e => { opened = e.detail; });
  await send({ type: 'open', id: 'r1', name: 'Original.odt', base64: 'AP/+' });
  assert.equal(opened.name, 'Original.odt');
  assert.deepEqual([...opened.bytes], [0, 255, 254]);
  for (const name of ['Original.odt', 'Copy.pdf']) app('save', { name, bytes: opened.bytes.buffer, saveAs: false });
  const files = messages.filter(e => e.type === 'file');
  assert.notEqual(files[0].id, files[1].id);
  await send({ type: 'ack', id: files[0].id });
  assert.equal(messages.filter(e => e.type === 'dirty').at(-1).dirty, true);
  await send({ type: 'ack', id: files[1].id });
  assert.equal(messages.at(-1).dirty, false);
});

test('ribbon navigation uses the tab command while preserving an unsaved document', async () => {
  const { app, commands, messages, send } = page();
  app('dirty', { dirty: true });
  await send({ type: 'ribbon', id: 'r1', tab: 'Review' });
  assert.deepEqual(commands, [['ui.tab', { tab: 'Review' }]]);
  assert.deepEqual(messages.at(-1), { type: 'dispatched', id: 'r1' });
  assert.equal(messages.filter(e => e.type === 'dirty').at(-1).dirty, true);
  assert.equal(messages.filter(e => e.type === 'file').length, 0);
});

test('document tools acknowledge an opened dialog and report an unavailable selection', async () => {
  const { commands, messages, send } = page();
  await send({ type: 'tool', id: 'font-1', tool: 'font' });
  assert.deepEqual(commands[0], ['ui.dialog', { name: 'font' }]);
  assert.deepEqual(messages.at(-1), { type: 'dispatched', id: 'font-1' });
  await send({ type: 'tool', id: 'table-1', tool: 'insertTable' });
  assert.equal(messages.at(-1).type, 'error');
  assert.equal(messages.at(-1).id, 'table-1');
  assert.match(messages.at(-1).message, /unavailable/);
});
