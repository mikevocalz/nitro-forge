import assert from 'node:assert/strict';
import test from 'node:test';
import { cadenceShortcut, folioShortcut, spliceShortcut, type ProductionShortcutEvent } from './production-shortcuts.ts';

const key = (key: string, fields: Omit<ProductionShortcutEvent, 'key'> = {}): ProductionShortcutEvent => ({ key, ...fields });
const commandKeys = [{ ctrlKey: true }, { metaKey: true }];

test('Folio matches exact command modifiers and keeps normal page navigation', () => {
  for (const command of commandKeys) {
    assert.equal(folioShortcut(key('f', command)), 'find');
    assert.equal(folioShortcut(key('s', command)), 'save');
    assert.equal(folioShortcut(key('z', command)), 'undo');
    assert.equal(folioShortcut(key('Z', { ...command, shiftKey: true })), 'redo');
    for (const letter of ['f', 's']) {
      assert.equal(folioShortcut(key(letter, { ...command, shiftKey: true })), null);
      assert.equal(folioShortcut(key(letter, { ...command, repeat: true })), null);
    }
    assert.equal(folioShortcut(key('z', { ...command, altKey: true })), null);
  }
  assert.equal(folioShortcut(key('z', { ctrlKey: true, metaKey: true })), null);
  assert.equal(folioShortcut(key('ArrowLeft')), 'previous');
  assert.equal(folioShortcut(key('ArrowRight', { repeat: true })), 'next');
  assert.equal(folioShortcut(key('Escape')), 'escape');
  for (const mods of [{ shiftKey: true }, { altKey: true }, { ctrlKey: true }, { metaKey: true }]) {
    assert.equal(folioShortcut(key('ArrowRight', mods)), null);
    assert.equal(folioShortcut(key('Escape', mods)), null);
  }
});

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
  for (const shortcut of [cadenceShortcut, folioShortcut, spliceShortcut]) {
    for (const fields of [{ isComposing: true }, { defaultPrevented: true }]) {
      assert.equal(shortcut(key('z', { ctrlKey: true, ...fields })), null);
      assert.equal(shortcut(key(' ', { code: 'Space', ...fields })), null);
      assert.equal(shortcut(key('ArrowRight', fields)), null);
    }
  }
});
