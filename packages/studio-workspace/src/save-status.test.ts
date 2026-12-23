import assert from 'node:assert/strict';
import { test } from 'node:test';
import { saveText } from './save-status.ts';

test('every studio says the same thing about saving', () => {
  const at = new Date(2026, 0, 2, 7, 42);
  assert.match(saveText('Saved locally', at), /^Saved 0?7:42/);
  assert.equal(saveText('Saved in browser', at), saveText('Saved locally', at));
  assert.equal(saveText('Ready'), '');
  assert.equal(saveText('Save failed'), 'Not saved');
  assert.equal(saveText('Saving…'), 'Saving…');
});
