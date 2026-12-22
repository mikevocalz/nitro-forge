import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  restoreWordCraftChrome, seedWordCraftConfig, WORDCRAFT_CONFIG_KEY, WORDCRAFT_HOST_SETTINGS,
} from '../embedding/wordcraft-config.ts';

const legacy = { ...WORDCRAFT_HOST_SETTINGS, miniToolbar: false };
const defaults = { ribbonCollapsed: false, quickAccessToolbar: true, showDiscord: true, miniToolbar: true };

function profile(config) {
  const values = new Map(config ? [[WORDCRAFT_CONFIG_KEY, config]] : []);
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
}

test('restores the exact legacy settings before boot while retaining document, theme and nested options', () => {
  const initial = 'schema_version = 1\r\ntheme = "dark"\r\nrecent = ["handbook.docx"]\r\nminiToolbar = true # tools\r\n\r\n[ribbon]\r\nminiToolbar = false\r\n';
  const storage = profile(seedWordCraftConfig(initial, legacy));
  restoreWordCraftChrome(storage);
  assert.equal(storage.getItem(WORDCRAFT_CONFIG_KEY), seedWordCraftConfig(initial, defaults));
});

test('starts with the complete ribbon and preserves later customizations', () => {
  const fresh = seedWordCraftConfig(null, { ribbonCollapsed: false, quickAccessToolbar: true, showDiscord: false });
  for (const initial of [null, seedWordCraftConfig(null, { ...legacy, quickAccessToolbar: true })]) {
    const storage = profile(initial);
    restoreWordCraftChrome(storage);
    assert.equal(storage.getItem(WORDCRAFT_CONFIG_KEY), initial ?? fresh);
    const customized = seedWordCraftConfig(initial, legacy);
    storage.setItem(WORDCRAFT_CONFIG_KEY, customized);
    restoreWordCraftChrome(storage);
    assert.equal(storage.getItem(WORDCRAFT_CONFIG_KEY), customized);
  }
});

test('storage restrictions do not prevent startup, and a failed config write can be retried', () => {
  restoreWordCraftChrome(null);
  restoreWordCraftChrome({ getItem() { throw new Error('Disabled'); } });
  const initial = seedWordCraftConfig(null, legacy);
  const storage = profile(initial);
  restoreWordCraftChrome({ ...storage, setItem() { throw new Error('Unavailable'); } });
  restoreWordCraftChrome(storage);
  assert.equal(storage.getItem(WORDCRAFT_CONFIG_KEY), seedWordCraftConfig(initial, defaults));
});
