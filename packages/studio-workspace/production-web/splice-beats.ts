import { duration, length, type Shot, type Soundtrack } from './splice-project.ts';

type Audio = Pick<AudioBuffer, 'numberOfChannels' | 'sampleRate' | 'length' | 'getChannelData'>;

/** Mean level per frame, in decibels. */
function levels(audio: Audio, start: number, end: number, frame: number) {
  const channels = Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i));
  const size = Math.max(1, Math.round(frame * audio.sampleRate));
  const first = Math.max(0, Math.floor(start * audio.sampleRate));
  const count = Math.max(0, Math.floor((Math.min(audio.length, end * audio.sampleRate) - first) / size));
  return Float32Array.from({ length: count }, (_, i) => {
    let sum = 0;
    for (const samples of channels)
      for (let j = first + i * size; j < first + (i + 1) * size; j++) sum += samples[j]! ** 2;
    return 10 * Math.log10(sum / (size * channels.length) + 1e-12);
  });
}

/**
 * Stretches louder than the background, in source seconds. This is level, not
 * speech recognition: music under a voice reads as one long stretch.
 */
export function findSpeech(audio: Audio, start: number, end: number) {
  const frame = 0.02;
  const db = levels(audio, start, end, frame);
  if (!db.length) return [];
  const sorted = db.slice().sort();
  const peak = sorted[Math.floor(sorted.length * 0.98)]!, floor = sorted[Math.floor(sorted.length * 0.1)]!;
  if (peak < -55) return [];
  const gate = Math.min(peak - 12, Math.max(floor + 8, peak - 38));
  const spans: { start: number; end: number }[] = [];
  db.forEach((level, i) => {
    if (level < gate) return;
    const at = start + i * frame, last = spans.at(-1);
    // Gaps between syllables and short words are not pauses.
    if (last && at - last.end < 0.3) last.end = at + frame;
    else spans.push({ start: at, end: at + frame });
  });
  return spans.filter(s => s.end - s.start >= 0.12)
    .map(s => ({ start: Math.max(start, s.start - 0.05), end: Math.min(end, s.end + 0.1) }));
}

/**
 * One steady tempo and its first beat. Rises in level mark the onsets, their
 * autocorrelation proposes tempos, and a comb over the whole track settles both.
 */
export function findBeats(audio: Audio): { bpm: number; phase: number } | undefined {
  const hop = 0.01;
  const db = levels(audio, 0, Math.min(300, audio.length / audio.sampleRate), hop);
  const n = db.length;
  if (n < 300) return;
  const peak = db.reduce((a, b) => Math.max(a, b), -120);
  if (peak < -55) return;
  // Compare with the quietest of the last few frames. Ignore rises far below the peak,
  // and ripples of a few decibels that any held note has.
  const onset = new Float32Array(n);
  for (let i = 1; i < n; i++) {
    const before = Math.min(db[i - 1]!, db[Math.max(0, i - 2)]!, db[Math.max(0, i - 3)]!);
    onset[i] = Math.max(0, Math.max(db[i]!, peak - 40) - Math.max(before, peak - 40) - 4);
  }
  const mean = onset.reduce((a, b) => a + b, 0) / n;
  if (mean < 0.02) return;
  for (let i = 0; i < n; i++) onset[i] = Math.max(0, onset[i]! - mean);
  const power = onset.reduce((a, b) => a + b * b, 0);
  const score = (lag: number) => {
    let sum = 0;
    for (let i = lag; i < n; i++) sum += onset[i]! * (onset[i - lag]! + 0.5 * (onset[i - lag - 1] ?? 0) + 0.5 * (onset[i - lag + 1] ?? 0));
    // Listeners settle near 120 when a rhythm also fits half or double.
    return sum / power * Math.exp(-0.5 * (Math.log2(60 / (lag * hop) / 120) / 0.9) ** 2);
  };
  const lags = Array.from({ length: 101 - 30 }, (_, i) => i + 30).map(lag => ({ lag, score: score(lag) }));
  const top = lags.filter((l, i) => l.score >= (lags[i - 1]?.score ?? 0) && l.score >= (lags[i + 1]?.score ?? 0))
    .sort((a, b) => b.score - a.score).slice(0, 3);
  if (!top[0] || top[0].score < 0.12) return;
  const at = (t: number) => {
    const i = Math.floor(t);
    return (onset[i] ?? 0) * (1 - t + i) + (onset[i + 1] ?? 0) * (t - i);
  };
  let best = { bpm: 0, phase: 0, score: 0 };
  const comb = (period: number, phase: number, prior: number) => {
    let sum = 0, beats = 0;
    for (let t = phase; t < n - 1; t += period, beats++) sum += at(t);
    const value = sum / beats * prior;
    if (value > best.score) best = { bpm: 60 / (period * hop), phase: phase * hop, score: value };
  };
  for (const { lag, score: prior } of top) {
    // The error of one hop per beat adds up, so step finely enough for the last beat.
    const step = Math.max(0.002, 0.5 * lag / n);
    for (let period = lag - 1; period <= lag + 1; period += step)
      for (let phase = 0; phase < period; phase += 1) comb(period, phase, prior);
  }
  const { bpm, phase } = best;
  // Whole tempos are far more likely than one a few hundredths away.
  const whole = Math.round(bpm);
  if (Math.abs(bpm - whole) > 0.15 && Math.abs(bpm - whole) * n * hop / 60 > 0.25) return { bpm: Math.round(bpm * 100) / 100, phase };
  best.score = 0;
  for (let p = 0; p < 6000 / whole; p += 0.5) comb(6000 / whole, p, 1);
  return { bpm: whole, phase: best.phase };
}

/** Beats in sequence seconds, only where the soundtrack plays. */
export function beatTimes(track: Soundtrack | null, total: number): number[] {
  if (!track?.beat) return [];
  const { bpm, phase } = track.beat;
  const gap = 60 / bpm, end = Math.min(total, track.offset + track.end - track.start);
  if (!(gap > 0.1)) return [];
  const out: number[] = [];
  for (let i = Math.ceil((track.start - phase) / gap - 1e-6); ; i++) {
    const at = track.offset + phase + i * gap - track.start;
    if (at > end + 1e-6) return out;
    if (at >= 0) out.push(at);
  }
}

/** The nearest beat, or the same time when no beat is within half a gap. */
export function toBeat(beats: readonly number[], time: number, low = 0, high = Infinity) {
  let best = time, distance = Infinity;
  const reach = beats.length > 1 ? (beats[1]! - beats[0]!) * 0.501 : 0;
  for (const beat of beats) {
    const d = Math.abs(beat - time);
    if (d < distance && d <= reach && beat >= low && beat <= high) { best = beat; distance = d; }
  }
  return best;
}

/** Move every cut to a beat by changing out-points only. Shots with no beat in reach keep theirs. */
export function trimToBeats(shots: Shot[], track: Soundtrack) {
  let at = 0, changed = 0;
  // Longer shots move later cuts, so look for beats past the current end.
  const beats = beatTimes(track, duration(shots) * 2 + 60);
  const list = shots.map(s => {
    if (s.hidden) return s;
    const from = at, cut = at + length(s), last = from + s.duration - s.start;
    const near = beats.filter(b => b >= from + 0.2 && b <= last + 1e-6)
      .reduce((best, b) => Math.abs(b - cut) < Math.abs(best - cut) ? b : best, Infinity);
    const gap = 60 / track.beat!.bpm;
    if (Math.abs(near - cut) > gap * 1.001) { at = cut; return s; }
    at = near;
    if (Math.abs(near - cut) < 1e-4) return s;
    changed++;
    return { ...s, end: Math.min(s.duration, s.start + near - from) };
  });
  return { shots: list, changed };
}
