import assert from 'node:assert/strict';
import test from 'node:test';
import { midiNotes, MidiError } from './cadence-midi.web.ts';

const end = [0, 255, 47, 0];
const note = [0, 144, 60, 100, 96, 60, 0];
function file(...tracks) {
  return Uint8Array.from([
    77,
    84,
    104,
    100,
    0,
    0,
    0,
    6,
    0,
    tracks.length > 1 ? 1 : 0,
    0,
    tracks.length,
    0,
    96,
    ...tracks.flatMap((t) => [77, 84, 114, 107, 0, 0, 0, t.length + 4, ...t, ...end]),
  ]);
}
test('No tempo metadata uses project BPM, including running-status note-off', () => {
  for (const bpm of [104, 88, 128]) assert.equal(midiNotes(file(note), bpm)[0].end, 60 / bpm);
});
test('Tempo change on conductor track integrates elapsed time using both tempos', () => {
  const events = [48, 255, 81, 3, 7, 161, 32];
  assert.equal(midiNotes(file(events, note), 60)[0].end, 0.75);
  events[0] = 0;
  assert.equal(midiNotes(file(events, note), 60)[0].end, 0.5);
});
test('Reject malformed or unsupported MIDI', () => {
  const smpte = file(note);
  smpte[12] = 255;
  const asynchronous = file(note);
  asynchronous[9] = 2;
  for (const bad of [
    smpte,
    asynchronous,
    file([]),
    file([0, 144, 60, 80]),
    file([0, 240, 0]),
    file([0, 255, 81, 3, 0, 0, 0, ...note]),
    file(note).slice(0, -1),
  ]) {
    assert.throws(() => midiNotes(bad, 104), MidiError);
  }
});

import { pianoNotes } from './cadence-midi.web.ts';
test('Piano roll follows project tempo and retains tempo-map proportions', () => {
  for (const bpm of [40, 104, 170, 240]) assert.equal(pianoNotes(file(note), bpm)[0].end, 1);
  assert.equal(pianoNotes(file([48, 255, 81, 3, 7, 161, 32], note), 60)[0].end, 0.75);
});
