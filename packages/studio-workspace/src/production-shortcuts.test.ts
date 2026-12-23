import assert from 'node:assert/strict';
import test from 'node:test';
import { cadenceShortcut, spliceShortcut, type ProductionShortcutEvent } from './production-shortcuts.ts';

const key = (key: string, fields: Omit<ProductionShortcutEvent, 'key'> = {}): ProductionShortcutEvent => ({ key, ...fields });
const commandKeys = [{ ctrlKey: true }, { metaKey: true }];

test('Cadence matches fixed undo, redo and plain play shortcuts without reserving other commands', () => {
  for (const command of commandKeys) {
    assert.equal(cadenceShortcut(key('z', command)), 'undo');
    assert.equal(cadenceShortcut(key('Z', { ...command, shiftKey: true })), 'redo');
    assert.equal(cadenceShortcut(key('y', command)), 'redo');
    assert.equal(cadenceShortcut(key('Y', { ...command, shiftKey: true })), null);
  }
  assert.equal(cadenceShortcut(key('z', { ctrlKey: true, metaKey: true })), null);
  assert.equal(cadenceShortcut(key('z', { ctrlKey: true, altKey: true })), null);
  assert.equal(cadenceShortcut(key(' ', { code: 'Space' })), 'toggle');
  assert.equal(cadenceShortcut(key(' ', { code: 'Space', shiftKey: true })), null);
  assert.equal(cadenceShortcut(key(' ', { code: 'Space', repeat: true })), null);
  for (const navigation of ['Tab', 'F10', 'ArrowLeft', 'ArrowRight', 'Escape']) {
    assert.equal(cadenceShortcut(key(navigation)), null);
  }
});

test('Splice preserves deliberate frame stepping and rejects modified or held discrete commands', () => {
  assert.equal(spliceShortcut(key(' ', { code: 'Space' })), 'toggle');
  assert.equal(spliceShortcut(key('ArrowLeft')), 'previous-frame');
  assert.equal(spliceShortcut(key('ArrowRight', { repeat: true })), 'next-frame');
  assert.equal(spliceShortcut(key('s')), 'split');
  for (const mods of [{ shiftKey: true }, { altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
    assert.equal(spliceShortcut(key(' ', { code: 'Space', ...mods })), null);
    assert.equal(spliceShortcut(key('s', mods)), null);
    assert.equal(spliceShortcut(key('ArrowLeft', mods)), null);
    assert.equal(spliceShortcut(key('ArrowRight', mods)), null);
  }
  assert.equal(spliceShortcut(key(' ', { code: 'Space', repeat: true })), null);
  assert.equal(spliceShortcut(key('s', { repeat: true })), null);
  for (const mods of commandKeys) {
    assert.equal(spliceShortcut(key('z', mods)), 'undo');
    assert.equal(spliceShortcut(key('Z', { ...mods, shiftKey: true })), 'redo');
    assert.equal(spliceShortcut(key('s', mods)), null);
  }
  assert.equal(spliceShortcut(key('z', { ctrlKey: true, metaKey: true })), null);
  assert.equal(spliceShortcut(key('z', { ctrlKey: true, altKey: true })), null);
  for (const shortcut of [cadenceShortcut, spliceShortcut]) {
    for (const fields of [{ isComposing: true }, { defaultPrevented: true }]) {
      assert.equal(shortcut(key('z', { ctrlKey: true, ...fields })), null);
      assert.equal(shortcut(key(' ', { code: 'Space', ...fields })), null);
      assert.equal(shortcut(key('ArrowRight', fields)), null);
    }
  }
});
