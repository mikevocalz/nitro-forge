import test from 'node:test';
import assert from 'node:assert/strict';
import {
  captionStyles, copyShot, drawCaption, follow, noCaptions, pin, place, put, readSubtitles, splitCue, splitScript, splitShot,
  timeScript, wordTimes, writeSubtitles,
} from './splice-captions.ts';
import { locate, shot, clipGain, frameSize, length, withIds, duration } from './splice-project.ts';

const reel = () => ({ shots: [{ ...shot(0, 'A', 6), id: 'a' }, { ...shot(1, 'B', 4), id: 'b' }], soundtrack: null });
const cue = (id, start, end, text = id) => ({ id, text, start, end });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);
const spans = (cues, r) => place(cues, r).map(c => [c.id, Math.round(c.start * 1e4) / 1e4, Math.round(c.end * 1e4) / 1e4]);

test('Cues follow their shot through trims, reorders, hiding and copies', () => {
  const r = reel();
  const { cues } = put(noCaptions, r, cue('one', 1, 2), cue('over', 5, 7), cue('two', 8, 9));
  assert.deepEqual(spans(cues, r), [['one', 1, 2], ['over', 5, 7], ['two', 8, 9]]);

  const trimmed = { ...r, shots: [{ ...r.shots[0], start: 1.5 }, r.shots[1]] };
  assert.deepEqual(spans(cues, trimmed), [['one', 0, 0.5], ['over', 3.5, 5.5], ['two', 6.5, 7.5]]);
  // Trimmed out of sight, then pulled back.
  const gone = { ...r, shots: [{ ...r.shots[0], start: 3 }, r.shots[1]] };
  assert.deepEqual(spans(cues, gone).map(c => c[0]), ['over', 'two']);
  assert.deepEqual(spans(cues, r)[0], ['one', 1, 2]);

  assert.deepEqual(spans(cues, { ...r, shots: [r.shots[1], r.shots[0]] }), [['two', 2, 3], ['one', 5, 6], ['over', 9, 10]]);
  assert.deepEqual(spans(cues, { ...r, shots: [{ ...r.shots[0], hidden: true }, r.shots[1]] }), [['two', 2, 3]]);

  const copy = { ...r.shots[0], id: 'c' };
  assert.deepEqual(spans(copyShot(cues, 'a', 'c'), { ...r, shots: [r.shots[0], copy, r.shots[1]] }).map(c => c.slice(1)),
    [[1, 2], [5, 6], [7, 8], [11, 13], [14, 15]]);
});

test('Splitting a shot under a cue changes nothing on screen', () => {
  const r = reel();
  const { cues } = put(noCaptions, r, cue('one', 1, 3), cue('two', 4, 5));
  const shots = [{ ...r.shots[0], end: 2 }, { ...r.shots[0], id: 'c', start: 2 }, r.shots[1]];
  const cut = splitShot(cues, 'a', 'c', 2);
  assert.deepEqual(spans(cut, { ...r, shots }), spans(cues, r));
  assert.deepEqual(cut.map(c => c.on), ['a', 'c']);
});

test('Soundtrack cues move with the soundtrack and stay when it is removed', () => {
  const soundtrack = { duration: 8, start: 1, end: 7, offset: 2, gain: 1, fade: 0, mute: false };
  const r = { ...reel(), soundtrack };
  const captions = put({ ...noCaptions, follow: 'sound' }, r, cue('one', 3, 7));
  assert.equal(captions.cues[0].on, 'sound');
  assert.deepEqual(spans(captions.cues, { ...r, soundtrack: { ...soundtrack, offset: 3 } }), [['one', 4, 8]]);
  assert.deepEqual(spans(captions.cues, { ...r, shots: [r.shots[1], r.shots[0]] }), [['one', 3, 7]]);
  const without = { ...r, soundtrack: null };
  const kept = follow(captions, r, without, 'shots');
  assert.deepEqual(spans(kept.cues, without), [['one', 3, 7]]);
});

test('Overlapping cues are clipped and late ones are refused', () => {
  const r = reel();
  const { cues } = put(noCaptions, r, cue('one', 1, 4), cue('two', 3, 5));
  assert.deepEqual(spans(cues, r), [['one', 1, 3], ['two', 3, 5]]);
  assert.equal(pin(cue('late', 10, 11), r, 'shots'), undefined);
});

test('Splitting a cue divides the words by estimated time and refuses one word', () => {
  const [a, b] = splitCue(cue('one', 0, 4, 'first words then last words'), 2);
  assert.equal(a.text + ' ' + b.text, 'first words then last words');
  assert.equal(a.end, 2);
  assert.equal(b.start, 2);
  assert.equal(splitCue(cue('one', 0, 4, 'word'), 2), undefined);
  assert.equal(splitCue(cue('one', 0, 4, 'two words'), 0.1), undefined);
  const times = wordTimes(cue('one', 1, 3, 'a longer sentence.'));
  near(times.at(-1).end, 3);
  assert.ok(times[2].end - times[2].start > times[0].end - times[0].start);
});

test('SRT and WebVTT survive a round trip', () => {
  const srt = '\uFEFF1\r\n00:00:01,500 --> 00:00:03,250\r\n<i>Two</i> lines\r\n& more\r\n\r\n2\r\n01:00:04,000 --> 01:00:05,000\r\n{\\an8}Up < here\r\n';
  const cues = readSubtitles(srt);
  assert.deepEqual(cues.map(({ id: _, ...c }) => c), [
    { text: 'Two lines\n& more', start: 1.5, end: 3.25 }, { text: 'Up < here', start: 3604, end: 3605 },
  ]);
  assert.equal(writeSubtitles(cues, 'srt'), '1\n00:00:01,500 --> 00:00:03,250\nTwo lines\n& more\n\n2\n01:00:04,000 --> 01:00:05,000\nUp < here\n');
  const vtt = writeSubtitles(cues, 'vtt');
  assert.ok(vtt.startsWith('WEBVTT\n\n00:00:01.500 --> 00:00:03.250\nTwo lines\n&amp; more\n'));
  const again = c => c.map(({ id: _, ...rest }) => rest);
  assert.deepEqual(again(readSubtitles(vtt)), again(cues));
  assert.deepEqual(again(readSubtitles('WEBVTT - x\n\nSTYLE\n::cue { color: red }\n\nNOTE 00:01.000 --> 00:02.000\nno\n\nid\n00:02.000 --> 00:03.000 align:start line:0\n<v Ann>Hi\n')),
    [{ text: 'Hi', start: 2, end: 3 }]);
  assert.deepEqual(readSubtitles('not subtitles'), []);
});

test('A script fills the speech, breaks in pauses and keeps every word', () => {
  const script = 'One short line. Another line that is about as long.\nA very long sentence that goes on, with a comma, and has to be split into several captions to be read.';
  const lines = splitScript(script, 40);
  assert.ok(lines.every(l => l.length <= 40));
  assert.equal(lines.join(' '), script.replace('\n', ' '));
  const cues = timeScript(['aaaaaaaaaa', 'bbbbbbbbbb'], [{ start: 1, end: 3 }, { start: 5, end: 7.4 }]);
  assert.deepEqual(cues.map(c => [c.start, c.end]), [[1, 3], [5, 7.4]]);
  assert.deepEqual(timeScript(['x'], []), []);
});

test('Captions wrap inside the frame and colour only the word being said', () => {
  const calls = [];
  const c = { canvas: { width: 720, height: 1280 }, measureText: t => ({ width: t.length * 20 }), roundRect() {}, beginPath() {}, fill() {}, save() {}, restore() {}, strokeText() {} };
  c.fillText = (text, x, y) => calls.push([text, x, y, c.fillStyle]);
  const text = 'several words that cannot fit on one row of a phone';
  drawCaption(c, [cue('one', 0, 10, text)], 0.1, captionStyles.Follow, 1);
  assert.equal(calls.map(q => q[0]).join(' '), text);
  assert.ok(new Set(calls.map(q => q[2])).size > 1);
  assert.ok(calls.every(q => q[1] >= 0 && q[1] + q[0].length * 20 <= 720));
  assert.deepEqual(calls.filter(q => q[3] === captionStyles.Follow.accent).map(q => q[0]), ['several']);
  calls.length = 0;
  drawCaption(c, [cue('one', 0, 10, text)], 10.1, captionStyles.Follow, 1);
  assert.equal(calls.length, 0);
});

test('Hidden shots take no time and are skipped, also at the end', () => {
  const { shots } = reel();
  shots[1].hidden = true;
  assert.equal(length(shots[1]), 0);
  assert.equal(duration(shots), 6);
  assert.equal(locate(shots, 99).index, 0);
  assert.equal(locate(shots.map(s => ({ ...s, hidden: true })), 0), undefined);
});

test('Old and copied shots get their own ids', () => {
  const list = withIds([shot(0, 'A', 1), { ...shot(0, 'A', 1), id: 'x' }, { ...shot(0, 'A', 1), id: 'x' }]);
  assert.equal(new Set(list.map(s => s.id)).size, 3);
  assert.equal(list[1].id, 'x');
});

test('Clip volume follows keys and fades that share a short cut', () => {
  const s = { ...shot(0, 'A', 10), start: 2, end: 6, gain: 0.8, fadeIn: 1, fadeOut: 2 };
  assert.equal(clipGain(s, 2), 0);
  near(clipGain(s, 2.5), 0.4);
  near(clipGain(s, 3.5), 0.8);
  near(clipGain(s, 5), 0.4);
  near(clipGain({ ...s, fadeIn: 0, fadeOut: 0, volume: [{ at: 3, gain: 1 }, { at: 5, gain: 0 }] }, 4), 0.5);
  near(clipGain({ ...s, end: 3.5 }, 2.5), 0.8);
});

test('Frame sizes keep the short side and stay even', () => {
  assert.deepEqual(['16:9', '9:16', '1:1', '4:5'].map(a => Object.values(frameSize(a, 1080))),
    [[1920, 1080], [1080, 1920], [1080, 1080], [1080, 1350]]);
});
