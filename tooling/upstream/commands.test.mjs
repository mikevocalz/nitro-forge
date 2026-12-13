import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { verifyCommands } from './commands.mjs';

for (const [studio, source] of Object.entries({ quill: 'wordcraft', tally: 'gridcraft', pitch: 'deckcraft' })) {
  test(studio + ' flags added or removed commands and does not execute IDs', async t => {
    const original = { ...process.env };
    t.after(() => { process.env = original; });
    process.env = { FORGE_VERIFY_EDITOR: studio };
    const ids = readFileSync(new URL('./commands/' + studio + '.txt', import.meta.url), 'utf8').trim().split('\n');
    const frame = rows => ({ evaluate: async (_, name) => { assert.equal(name, source); return rows; } });
    await verifyCommands(frame([...ids].reverse()), studio);
    await assert.rejects(verifyCommands(frame([...ids, 'fixture.new']), studio), /Unexpected command drift/);
    await assert.rejects(verifyCommands(frame(ids.filter(id => id !== 'file.save')), studio), /file.save/);
    await assert.rejects(verifyCommands(frame([...ids, 'invalid\\ncommand']), studio));
  });
}
