import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { createCore } from '../embedding/core.web.ts';
import { project, page, layer } from '../embedding/model.ts';

const bytes = readFileSync(new URL('../../../tooling/vendor/prism/core.wasm', import.meta.url));
const url = 'data:application/wasm;base64,' + bytes.toString('base64');
const initial = project('Layers', [page()]);
const png = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
const scene = project('色彩', [page({ layers: [layer('image', { src: png }), layer('rect'), layer('text', { text: 'Éditions' })] })]);

test('the shipped WASM preserves images through undo, redo and project replacement', async () => {
  const editor = await createCore(url, initial);
  editor.commit('Place photo', scene);
  assert.deepEqual(editor.state, scene);
  assert.notEqual(editor.state, scene);
  assert.ok(Object.isFrozen(editor.state.pages[0].layers[0]));
  editor.undo();
  assert.equal(editor.undoLabel, '');
  assert.equal(editor.redoLabel, 'Place photo');
  assert.deepEqual(editor.state, initial);
  editor.redo();
  assert.equal(editor.undoLabel, 'Place photo');
  assert.deepEqual(editor.state, scene);
  const second = await createCore(url, scene);
  editor.reset(initial);
  assert.deepEqual(second.state, scene);
  assert.equal(editor.undoLabel, '');
});

test('a transparent Pixel layer needs no image data until painted', async () => {
  const blank = project('Untitled', [page({ layers: [layer('image', { fill: 'none' })] })]);
  const editor = await createCore(url, blank);
  const painted = structuredClone(blank);
  painted.pages[0].layers[0].src = png;
  editor.commit('Brush stroke', painted);
  assert.equal(editor.state.pages[0].layers[0].src, png);
  editor.undo();
  assert.deepEqual(editor.state, blank);
  editor.redo();
  assert.deepEqual(editor.state, painted);
});

test('a mask travels like an image and survives undo', async () => {
  const editor = await createCore(url, initial);
  const masked = project('Masked', [page({ layers: [
    layer('image', { src: png, mask: png }),
    layer('adjust', { adjust: { type: 'invert', values: {} }, mask: png }),
  ] })]);
  editor.commit('Mask', masked);
  assert.deepEqual(editor.state, masked);
  editor.undo();
  editor.redo();
  assert.deepEqual(editor.state, masked);
  assert.throws(() => editor.commit('Bad', project('x', [page({ layers: [layer('rect', { mask: png })] })])));
});

test('bad project input leaves state and redo intact', async () => {
  const editor = await createCore(url, initial);
  editor.commit('Place photo', scene);
  editor.undo();
  for (const src of ['https://example.test', 'data:image/svg+xml;base64,YWJj', 'data:image/png;base64,YWJj', png.replace('AAAAEAAAAB', 'AA//EAAAAB')]) {
    const bad = project('bad', [page({ layers: [layer('image', { src })] })]);
    assert.throws(() => editor.reset(bad));
  }
  for (const props of [{ fill: 'url(https://example.test)' }, { fontFamily: 'x; y' }, { opacity: NaN }, { src: 1 }]) {
    const bad = project('bad', [page({ layers: [layer('text', props)] })]);
    assert.throws(() => editor.commit('test', bad));
  }
  assert.deepEqual(editor.state, initial);
  editor.redo();
  assert.deepEqual(editor.state, scene);
});

test('the same image can be deleted, moved and reinserted', async () => {
  const editor = await createCore(url, scene);
  for (let i=0; i<60; i++) {
    const changed = structuredClone(editor.state);
    changed.pages[0].layers[0].x = i+1;
    editor.commit('Move', changed);
  }
  for (let i=0; i<60; i++) editor.undo();
  assert.equal(editor.state.pages[0].layers[0].x, 10);
  assert.equal(editor.state.pages[0].layers[0].src, png);
  editor.commit('Remove', initial);
  assert.equal(editor.redoLabel, '');
  editor.commit('Reinsert', scene);
  assert.deepEqual(editor.state, scene);
});
