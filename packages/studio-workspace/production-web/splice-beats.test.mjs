import test from 'node:test';
import assert from 'node:assert/strict';
import { beatTimes, findBeats, findSpeech, toBeat, trimToBeats } from './splice-beats.ts';
import { duration, shot } from './splice-project.ts';

const rate = 8000;
const audio = (seconds, at) => {
  const data = Float32Array.from({ length: seconds * rate }, (_, i) => at(i / rate));
  return { numberOfChannels: 1, sampleRate: rate, length: data.length, getChannelData: () => data };
};
const noise = i => Math.sin(i * 12.9898) * 43758.5453 % 1;
const clicks = (bpm, phase, floor = 0.01) => t => {
  const into = (t - phase + 600 / bpm) % (60 / bpm);
  return Math.exp(-into * 40) * Math.sin(t * 2 * Math.PI * 110) * 0.8 + noise(t * rate) * floor;
};

test('Finds a steady tempo and its first beat', () => {
  for (const [bpm, phase] of [[104, 0], [128, 0.21], [90, 0.4], [140, 0.1]]) {
    const beat = findBeats(audio(30, clicks(bpm, phase)));
    assert.ok(beat, 'no beat at ' + bpm);
    assert.equal(beat.bpm, bpm);
    const gap = 60 / bpm, off = Math.abs(beat.phase - phase) % gap;
    assert.ok(Math.min(off, gap - off) < 0.03, `${bpm}: ${beat.phase} against ${phase}`);
  }
});

test('Reports nothing for silence, a held tone or noise', () => {
  assert.equal(findBeats(audio(10, () => 0)), undefined);
  assert.equal(findBeats(audio(10, t => Math.sin(t * 2000) * 0.5)), undefined);
  let seed = 7;
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647 - 0.5;
  assert.equal(findBeats(audio(10, random)), undefined);
});

test('Finds stretches of speech above the background', () => {
  const spoken = [[1, 2.2], [3.1, 5]];
  const speech = findSpeech(audio(6, t => (spoken.some(([a, b]) => t >= a && t < b) ? Math.sin(t * 900) * 0.4 : 0) + noise(t * rate) * 0.003), 0, 6);
  assert.equal(speech.length, 2);
  speech.forEach((s, i) => {
    assert.ok(Math.abs(s.start - spoken[i][0]) < 0.12 && Math.abs(s.end - spoken[i][1]) < 0.15);
  });
  assert.deepEqual(findSpeech(audio(2, () => 0), 0, 2), []);
  assert.equal(findSpeech(audio(2, t => Math.sin(t * 900) * 0.4), 0, 2).length, 1);
});

test('Beats, snapping and shot trims share one grid', () => {
  const track = { start: 1, end: 9, offset: 0.5, beat: { bpm: 120, phase: 0.25 } };
  const beats = beatTimes(track, 6);
  assert.deepEqual(beats.slice(0, 3), [0.75, 1.25, 1.75]);
  assert.ok(beats.at(-1) <= 6);
  assert.equal(toBeat(beats, 1.3), 1.25);
  assert.equal(toBeat(beats, 20), 20);
  assert.equal(toBeat(beats, 1.55, 1.6), 1.75);
  assert.equal(toBeat(beats, 1.3, 1.4), 1.3);

  const long = { start: 0, end: 60, offset: 0, beat: { bpm: 60, phase: 0 } };
  const shots = [{ ...shot(0, 'A', 6), end: 2.3 }, { ...shot(1, 'B', 3), hidden: true }, { ...shot(1, 'C', 3.4) }, { ...shot(1, 'D', 6), end: 1.9 }];
  const { shots: cut, changed } = trimToBeats(shots, long);
  assert.equal(changed, 3);
  assert.deepEqual(cut.map(s => Math.round(s.end * 1000) / 1000), [2, 3, 3, 2]);
  assert.equal(duration(cut), 7);
  assert.deepEqual(cut.map(s => s.start), [0, 0, 0, 0]);
});
