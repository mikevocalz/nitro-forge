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

test('Sustain lasts to pedal-up across tempo changes, isolated by track and channel', () => {
  const tempo = [96, 255, 81, 3, 7, 161, 32];
  const part = [
    0, 0xb0, 64, 64,
    0, 0x90, 60, 80,
    0, 0x91, 60, 90,
    48, 0x80, 60, 20,
    0, 0x91, 60, 0,
    48, 0x90, 60, 100,
    48, 60, 0,
    48, 0xb0, 64, 63,
  ];
  const notes = midiNotes(file(tempo, part, [0, 0x90, 60, 70, 48, 60, 0]), 60);
  assert.deepEqual(notes.map(n => [n.velocity, n.start, n.end]), [
    [90, 0, 0.5], [70, 0, 0.5], [80, 0, 1.5], [100, 1, 1.5],
  ]);
});

test('Overlapping strikes pair in order, including release at the track boundary', () => {
  const part = [0, 0x90, 60, 70, 24, 60, 80, 24, 60, 0, 48, 0x80, 60, 64];
  assert.deepEqual(pianoNotes(file(part), 120).map(n => [n.velocity, n.start, n.end]),
    [[70, 0, 0.5], [80, 0.25, 1]]);
  const held = file([0, 0xb0, 64, 127, ...note, 48, 0xc0, 0], [0, 0x90, 65, 80, 0x81, 64, 65, 0]);
  assert.equal(pianoNotes(held, 120).find(n => n.pitch === 60).end, 1.5);
});

test('MIDI panic, reset and all-notes-off preserve held keys and silence deadlines', () => {
  const start = [0, 0xb0, 64, 127, 0, 0x90, 60, 99, 0, 62, 100];
  const control = [48, 0xb0, 123, 0, 48, 64, 0];
  assert.deepEqual(pianoNotes(file([...start, ...control]), 60).map(n => n.end), [1, 1]);
  const panic = [24, 0x80, 60, 0, 24, 0xb0, 120, 0, 48, 64, 0];
  assert.deepEqual(pianoNotes(file([...start, ...panic]), 60).map(n => n.end), [0.5, 0.5]);
  const reset = [24, 0x80, 60, 0, 24, 0xb0, 121, 0, 48, 0x80, 62, 0];
  assert.deepEqual(pianoNotes(file([...start, ...reset]), 60).map(n => n.end), [0.5, 1]);
});

test('Accept trailing line breaks only after every declared track has passed validation', () => {
  const clean = file(note);
  assert.deepEqual(midiNotes(Uint8Array.from([...clean, 10, 10]), 104), midiNotes(clean, 104));
  assert.throws(() => midiNotes(Uint8Array.from([...clean, 77, 84, 114, 107]), 104), MidiError);
  assert.throws(() => midiNotes(file(note, [0, 144, 64, 90]), 104), /note-off/);
  assert.throws(() => midiNotes(file(note, [0, 144, 64, 90, 0, 64, 0]), 104), /short/);
});
