import test from 'node:test';
import assert from 'node:assert/strict';
import { decodedPeaks } from './cadence-peaks.web.ts';

const channels = [
  [0, 0, 0.5, 0, 1],
  [-1, 0, 0, -0.75, 0],
];
const load = decodedPeaks({ length: 5, numberOfChannels: 2, getChannelData: (i) => channels[i] });
test('Stereo waveform preserves opposite channel transients and the final sample', async () => {
  assert.deepEqual(await load({ start: 0, end: 1 }, 2, new AbortController().signal), [
    { min: -1, max: 0.5 },
    { min: -0.75, max: 1 },
  ]);
  assert.deepEqual(await load({ start: 0.2, end: 0.8 }, 1, new AbortController().signal), [{ min: -0.75, max: 0.5 }]);
});
test('Aborted waveform requests stop before scanning the clip', async () => {
  await assert.rejects(load({ start: 0, end: 1 }, 2, AbortSignal.abort()), { name: 'AbortError' });
});
