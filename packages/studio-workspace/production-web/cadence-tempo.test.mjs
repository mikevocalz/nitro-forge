import assert from 'node:assert/strict';
import test from 'node:test';
import { readTempo } from './cadence-tempo.web.ts';

test('tempo input accepts signed absolute BPM and rejects partial or out-of-range input', () => {
  assert.equal(readTempo('+132'), 132);
  assert.equal(readTempo('40'), 40);
  assert.equal(readTempo(' 240 '), 240);
  for (const raw of ['', '39', '241', '-104', '+', '1e2', '132bpm', '120.5', '120+1']) {
    assert.ok(Number.isNaN(readTempo(raw)), raw);
  }
});
