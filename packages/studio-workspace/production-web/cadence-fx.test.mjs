import assert from 'node:assert/strict';
import { test } from 'node:test';
import { autoAt, compress, flat, loudness, masterSettings, placePoint, simple, sounds, tail } from './cadence-fx.ts';

test('automation holds at the ends and is straight in between', () => {
  const points = [{ beat: 4, value: 20 }, { beat: 8, value: 100 }];
  assert.deepEqual([0, 4, 6, 8, 40].map((b) => autoAt(points, b)), [20, 20, 60, 100, 100]);
});
test('points stay in order and in range', () => {
  const two = [{ beat: 4, value: 20 }, { beat: 8, value: 100 }];
  assert.deepEqual(placePoint(two, undefined, 6, 400, 'level'), { points: [two[0], { beat: 6, value: 100 }, two[1]], index: 1 });
  assert.equal(placePoint(two, 0, 50, 10, 'level').points[0].beat, 7.9375);
  assert.equal(placePoint(two, undefined, 8, 5, 'level').points.length, 2);
  assert.equal(placePoint([], undefined, -3, -999, 'pan').points[0].value, -100);
});
test('simple controls read back what they set', () => {
  for (const v of [0, 25, 60, 100]) for (const c of Object.values(simple)) assert.equal(c.get(c.set(flat, v)), v);
  assert.equal(simple.tone.get(simple.tone.set(flat, -70)), -70);
  assert.equal(simple.punch.set(flat, 0).comp.on, false);
});
test('the compressor curve bends at the threshold and settles at the ratio', () => {
  const c = { ...flat.comp, thresholdDb: -30, ratio: 4, kneeDb: 6 };
  assert.ok(Math.abs(compress(c, -50) + 50) < 1e-9);
  const slope = compress(c, -5) - compress(c, -15);
  assert.ok(Math.abs(slope - 2.5) < 1e-6);
  for (const s of sounds) assert.ok(s.fx.comp.makeupDb >= 0);
});
test('loudness follows the BS.1770 reference tones', () => {
  const rate = 48000, tone = (db, seconds = 4) => Float32Array.from({ length: rate * seconds }, (_, i) => 10 ** (db / 20) * Math.sin((2 * Math.PI * 997 * i) / rate));
  // EBU Tech 3341 case 1: a stereo 1 kHz sine at -23 dBFS reads -23 LUFS.
  assert.ok(Math.abs(loudness([tone(-23), tone(-23)], rate) + 23) < 0.1);
  assert.ok(Math.abs(loudness([tone(0)], rate) + 3.01) < 0.1);
  assert.equal(loudness([new Float32Array(rate)], rate), -Infinity);
  // The relative gate ignores a long quiet passage.
  const quiet = new Float32Array(rate * 12); quiet.set(tone(-20, 4)); quiet.set(tone(-50, 8), rate * 4);
  assert.ok(Math.abs(loudness([quiet, quiet], rate) + 20) < 0.3);
});
test('mastering at zero intensity adds nothing', () => {
  const s = masterSettings({ style: 'Loud', amount: 0, gainDb: 0 });
  assert.deepEqual([s.low, s.high, s.width, s.gainDb, s.comp.ratio], [0, 0, 1, 0, 1]);
  assert.equal(tail([{ fx: flat }, {}]), 0);
});
