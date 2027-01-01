import test from 'node:test';
import assert from 'node:assert/strict';
import { REEL_FPS, shot, shotCutAt, snapFrame } from './splice-project.ts';
import { splitCue, splitShot, place, put, noCaptions } from './splice-captions.ts';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} != ${b}`);

test('Cuts use the sequence frame grid even when source in and shot offset are off-grid', () => {
  const first = { ...shot(0, 'A', 8), id: 'a', end: 1.017 };
  const second = { ...shot(1, 'B', 8), id: 'b', start: 0.113 };
  const offset = first.end;
  const time = 3.517;
  assert.equal(REEL_FPS, 30);
  near(snapFrame(time), 106 / 30);
  const cut = shotCutAt(second, offset, time);
  near(cut - second.start + offset, 106 / 30);
  const reel = { shots: [first, second], soundtrack: null };
  const captions = put(noCaptions, reel, { id: 'cue', text: 'words across the cut', start: 3, end: 4 });
  const shots = [first, { ...second, end: cut }, { ...second, id: 'c', start: cut }];
  const moved = splitShot(captions.cues, 'b', 'c', cut);
  const before = place(captions.cues, reel)[0];
  const after = place(moved, { ...reel, shots })[0];
  near(after.start, before.start);
  near(after.end, before.end);
});

test('Caption splits share the output frame and reject a cut that rounds onto an edge', () => {
  const cue = { id: 'c', text: 'first words then last words', start: 0, end: 5 };
  const [left, right] = splitCue(cue, 3.517);
  near(left.end, 106 / 30);
  near(right.start, left.end);
  assert.equal(left.text + ' ' + right.text, cue.text);
  assert.equal(splitCue(cue, 0.18), undefined);
  assert.equal(splitCue(cue, 4.82), undefined);
});
