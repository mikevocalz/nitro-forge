import { duration, length, newId, snapFrame, type Project, type Shot, type Soundtrack } from './splice-project.ts';

/**
 * Captions are kept in the source seconds of what they sit on: a shot, or the
 * soundtrack. Trims, splits and moves then carry them along, and a cue that a trim
 * hides comes back when the trim is undone or pulled out again.
 */
export type Cue = {
  id: string;
  text: string;
  /** A shot id, or `sound`. */
  on: string;
  start: number;
  end: number;
  /** Seconds past the shot's cut, for a cue that runs into the next shot. */
  spill?: number;
};
export type Placed = { id: string; text: string; start: number; end: number };
export type CaptionStyle = {
  size: number;
  weight: 400 | 600 | 800;
  /** Middle of the text, as a percentage of the frame's height. */
  y: number;
  color: string;
  background: 'none' | 'plate' | 'outline';
  plate: string;
  highlight: 'off' | 'color' | 'plate';
  accent: string;
};
export type Captions = { cues: Cue[]; style: CaptionStyle; burn: boolean; follow: 'shots' | 'sound' };

export const captionStyles: Record<string, CaptionStyle> = {
  Clean: { size: 42, weight: 600, y: 86, color: '#ffffff', background: 'outline', plate: '#101216', highlight: 'off', accent: '#ffd166' },
  Plate: { size: 38, weight: 600, y: 87, color: '#ffffff', background: 'plate', plate: '#101216', highlight: 'off', accent: '#ffd166' },
  Follow: { size: 50, weight: 800, y: 80, color: '#ffffff', background: 'outline', plate: '#101216', highlight: 'color', accent: '#ffd166' },
  Marker: { size: 54, weight: 800, y: 74, color: '#ffffff', background: 'outline', plate: '#15213a', highlight: 'plate', accent: '#2f6bff' },
  Card: { size: 46, weight: 800, y: 50, color: '#14161a', background: 'plate', plate: '#f5f1e6', highlight: 'color', accent: '#c02f1d' },
  Quiet: { size: 30, weight: 400, y: 92, color: '#e6e8ee', background: 'none', plate: '#101216', highlight: 'off', accent: '#ffd166' },
};
export const noCaptions: Captions = { cues: [], style: captionStyles.Clean!, burn: true, follow: 'shots' };
export const shortest = 0.2;

type Reel = Pick<Project, 'shots' | 'soundtrack'>;
const near = 1e-6;

/** Every cue that shows, in sequence seconds, in order and never overlapping. */
export function place(cues: readonly Cue[], { shots, soundtrack }: Reel): Placed[] {
  const total = duration(shots);
  const at = new Map<string, { offset: number; shot: Shot }>();
  let offset = 0;
  for (const shot of shots) {
    if (shot.id && !shot.hidden) at.set(shot.id, { offset, shot });
    offset += length(shot);
  }
  const placed: Placed[] = [];
  for (const { id, text, on, start, end, spill = 0 } of cues) {
    const host = on === 'sound' ? soundtrack && { offset: soundtrack.offset, shot: soundtrack } : at.get(on);
    if (!host) continue;
    const { start: from, end: to } = host.shot;
    if (start >= to - near || end + spill <= from + near) continue;
    const a = host.offset + Math.max(start, from) - from;
    const b = Math.min(total, host.offset + Math.min(end, to) - from + spill);
    if (b - a > near) placed.push({ id, text, start: a, end: b });
  }
  placed.sort((a, b) => a.start - b.start);
  return placed.filter((cue, i) => {
    const next = placed[i + 1];
    if (next && cue.end > next.start) cue.end = next.start;
    return cue.end - cue.start > near;
  });
}

/** Attach a cue at a sequence time to whatever is under it. Undefined past the end of the reel. */
export function pin({ id, text, start, end }: Placed, { shots, soundtrack }: Reel, follow: Captions['follow']): Cue | undefined {
  const sound: Soundtrack | null = follow === 'sound' ? soundtrack : null;
  if (sound && start >= sound.offset - near && end <= sound.offset + sound.end - sound.start + near) {
    const shift = sound.start - sound.offset;
    return { id, text, on: 'sound', start: start + shift, end: end + shift };
  }
  let offset = 0;
  for (const shot of shots) {
    const next = offset + length(shot);
    if (!shot.hidden && shot.id && start < next - near) {
      const shift = shot.start - offset;
      const spill = Math.max(0, end - next);
      return { id, text, on: shot.id, start: start + shift, end: Math.min(end, next) + shift, ...(spill > near && { spill }) };
    }
    offset = next;
  }
  return undefined;
}

/** Write one cue back after an edit made in sequence time. Cues a trim hides stay as they are. */
export function put(captions: Captions, reel: Reel, ...edited: Placed[]): Captions {
  const ids = new Set(edited.map(e => e.id));
  const pinned = edited.flatMap(e => pin(e, reel, captions.follow) ?? []);
  return { ...captions, cues: [...captions.cues.filter(c => !ids.has(c.id)), ...pinned] };
}

/** Re-attach every showing cue where it stands now, for example when the soundtrack goes away. */
export function follow(captions: Captions, before: Reel, after: Reel, mode: Captions['follow']): Captions {
  return put({ ...captions, follow: mode }, after, ...place(captions.cues, before));
}

/** `id` was cut at source second `at`; the part after it is now `next`. */
export function splitShot(cues: readonly Cue[], id: string, next: string, at: number): Cue[] {
  return cues.map(cue => {
    if (cue.on !== id || cue.end + (cue.spill ?? 0) <= at) return cue;
    if (cue.start >= at) return { ...cue, on: next };
    return { ...cue, end: at, spill: cue.end - at + (cue.spill ?? 0) };
  });
}

export function copyShot(cues: readonly Cue[], id: string, next: string): Cue[] {
  // A cue that runs past the cut keeps doing so only once, from the copy.
  return cues.flatMap(cue => {
    if (cue.on !== id) return cue;
    const { spill: _, ...own } = cue;
    return [own, { ...cue, id: newId(), on: next }];
  });
}

const words = (text: string) => text.split(/\s+/).filter(Boolean);

/** Estimated from spelling: a word's share is its length plus a beat for the gap. */
export function wordTimes({ text, start, end }: Placed) {
  const list = words(text);
  const weights = list.map(w => w.length + 2 + (/[.,!?;:]$/.test(w) ? 3 : 0));
  const sum = weights.reduce((a, b) => a + b, 0);
  let at = start;
  return list.map((word, i) => {
    const from = at;
    at += (end - start) * weights[i]! / sum;
    return { word, start: from, end: at };
  });
}

export function splitCue(cue: Placed, time: number): [Placed, Placed] | undefined {
  const at = snapFrame(time);
  const timed = wordTimes(cue);
  if (at - cue.start < shortest || cue.end - at < shortest || timed.length < 2) return;
  const cut = Math.min(timed.length - 1, Math.max(1, timed.filter(w => (w.start + w.end) / 2 < at).length));
  const text = (part: typeof timed) => part.map(w => w.word).join(' ');
  return [
    { ...cue, end: at, text: text(timed.slice(0, cut)) },
    { id: newId(), start: at, end: cue.end, text: text(timed.slice(cut)) },
  ];
}

// --- Subtitle files ---------------------------------------------------------

const stamp = String.raw`(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})[.,](\d{1,3})`;
const timing = new RegExp(`^\\s*${stamp}\\s*-->\\s*${stamp}`);
const entities: Record<string, string> = { amp: '&', lt: '<', gt: '>', nbsp: ' ', lrm: '', rlm: '' };

/** Reads SRT and WebVTT. Styling, positions and speaker tags are dropped; the words stay. */
export function readSubtitles(source: string): Placed[] {
  const out: Placed[] = [];
  const blocks = source.replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split(/\n[ \t]*\n+/);
  const vtt = /^WEBVTT/.test(source.replace(/^\uFEFF/, ''));
  for (const block of blocks) {
    const lines = block.split('\n');
    const line = lines.findIndex(l => timing.test(l));
    if (line < 0 || (vtt && /^\s*(NOTE|STYLE|REGION)\b/.test(lines[0]!))) continue;
    const m = timing.exec(lines[line]!)!;
    const seconds = (i: number) =>
      Number(m[i] ?? 0) * 3600 + Number(m[i + 1]) * 60 + Number(m[i + 2]) + Number(m[i + 3]!.padEnd(3, '0')) / 1000;
    const start = seconds(1), end = seconds(5);
    const text = lines.slice(line + 1).join('\n')
      .replace(/<\/?[a-z\d][^>\n]*>/gi, '').replace(/\{\\[^}]*\}/g, '')
      .replace(/&(\w+);/g, (all, name: string) => vtt ? entities[name] ?? all : all).trim();
    if (text && end > start) out.push({ id: newId(), text, start, end });
  }
  return out.sort((a, b) => a.start - b.start);
}

function code(t: number, mark: ',' | '.') {
  const ms = Math.round(t * 1000);
  const pad = (n: number, size = 2) => String(Math.floor(n)).padStart(size, '0');
  return `${pad(ms / 3600000)}:${pad(ms / 60000 % 60)}:${pad(ms / 1000 % 60)}${mark}${pad(ms % 1000, 3)}`;
}

export function writeSubtitles(cues: readonly Placed[], kind: 'srt' | 'vtt') {
  // A blank line ends a cue in both formats, so none may sit inside one.
  const body = cues.filter(c => c.text.trim()).map(({ text, start, end }, i) => {
    const clean = text.trim().replace(/\n\s*\n+/g, '\n');
    return kind === 'srt'
      ? `${i + 1}\n${code(start, ',')} --> ${code(end, ',')}\n${clean}\n`
      : `${code(start, '.')} --> ${code(end, '.')}\n${clean.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')}\n`;
  });
  return (kind === 'vtt' ? 'WEBVTT\n\n' : '') + body.join('\n');
}

// --- Timing a script --------------------------------------------------------

/** Sentences first, then clauses, then words, so that no caption is longer than `limit`. */
export function splitScript(script: string, limit: number): string[] {
  const pack = (parts: string[], next: (part: string) => string[]) => {
    const out: string[] = [];
    let line = '';
    for (const part of parts) {
      const joined = line ? line + ' ' + part : part;
      if (joined.length <= limit) { line = joined; continue; }
      if (line) out.push(line);
      line = '';
      if (part.length <= limit) line = part;
      else out.push(...next(part));
    }
    return line ? [...out, line] : out;
  };
  const clauses = (sentence: string) =>
    pack(sentence.split(/(?<=[,;:])\s+/), clause => pack(words(clause), word => [word]));
  return script.split(/\n+/).map(l => l.trim().replace(/\s+/g, ' ')).filter(Boolean).flatMap(line =>
    line.split(/(?<=[.!?…])\s+/).flatMap(s => s.length <= limit ? s : clauses(s)));
}

export type Span = { start: number; end: number };

/** Lay lines over the stretches of speech in proportion to their length. */
export function timeScript(lines: readonly string[], speech: readonly Span[]): Placed[] {
  const total = speech.reduce((n, s) => n + s.end - s.start, 0);
  const weights = lines.map(l => l.length + 4);
  const sum = weights.reduce((a, b) => a + b, 0);
  if (!lines.length || total <= 0) return [];
  // Where each pause falls on a clock that runs only while someone speaks.
  const pauses: number[] = [];
  let spoken = 0;
  for (const s of speech) pauses.push(spoken += s.end - s.start);
  const cuts = [0];
  let at = 0;
  weights.forEach((w, i) => {
    const size = total * w / sum;
    at += size;
    // A sentence break close to a pause belongs in it.
    const reach = Math.min(size, total * (weights[i + 1] ?? w) / sum) * 0.4;
    const pause = pauses.reduce((best, p) => Math.abs(p - at) < Math.abs(best - at) ? p : best, Infinity);
    cuts.push(i === lines.length - 1 ? total : Math.abs(pause - at) <= reach ? pause : at);
  });
  const clock = (t: number, opening: boolean) => {
    let base = 0;
    for (const [i, s] of speech.entries()) {
      const size = s.end - s.start;
      if (opening ? t < base + size - near : t <= base + size + near) return s.start + Math.max(0, t - base);
      if (i === speech.length - 1) return s.end;
      base += size;
    }
    return 0;
  };
  return lines.map((text, i) => ({ id: newId(), text, start: clock(cuts[i]!, true), end: clock(cuts[i + 1]!, false) }))
    .filter(c => c.end > c.start);
}

// --- Drawing ----------------------------------------------------------------

function wrap(c: CanvasRenderingContext2D, text: string, width: number) {
  const rows: string[][] = [];
  for (const line of text.split('\n')) {
    let row: string[] = [];
    for (const word of words(line)) {
      if (row.length && c.measureText([...row, word].join(' ')).width > width) {
        rows.push(row);
        row = [];
      }
      row.push(word);
    }
    if (row.length) rows.push(row);
  }
  return rows;
}

const plate = (c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) => {
  c.beginPath();
  c.roundRect(x, y, w, h, r);
  c.fill();
};

/** The monitor, stills and both exports draw captions here. `unit` scales type to the frame. */
export function drawCaption(c: CanvasRenderingContext2D, cues: readonly Placed[], time: number, style: CaptionStyle, unit: number) {
  const cue = cues.find(q => time >= q.start - near && time < q.end - near);
  if (!cue?.text.trim()) return;
  const { width, height } = c.canvas;
  const size = style.size * unit, line = size * 1.24, pad = size * 0.32;
  c.save();
  c.font = `${style.weight} ${size}px system-ui`;
  c.textAlign = 'left';
  c.textBaseline = 'middle';
  c.lineJoin = 'round';
  // Vertical posts have app buttons down the side, so leave the same room both ways.
  const rows = wrap(c, cue.text, width * (width / height < 0.7 ? 0.72 : 0.86));
  const block = rows.length * line;
  const top = Math.min(height - block - pad, Math.max(pad, height * style.y / 100 - block / 2));
  const active = style.highlight === 'off' ? -1 : wordTimes(cue).filter(w => time >= w.start - near).length - 1;
  const space = c.measureText(' ').width;
  let index = 0;
  rows.forEach((row, r) => {
    const full = c.measureText(row.join(' ')).width;
    const middle = top + line * (r + 0.5);
    let x = (width - full) / 2;
    if (style.background === 'plate') {
      c.fillStyle = style.plate;
      plate(c, x - pad, middle - line / 2 - (r ? 0 : pad * 0.4), full + pad * 2,
        line + (r ? 0 : pad * 0.4) + (r === rows.length - 1 ? pad * 0.4 : 0), 6 * unit);
    }
    for (const word of row) {
      const w = c.measureText(word).width;
      const on = index++ === active;
      if (on && style.highlight === 'plate') {
        c.fillStyle = style.accent;
        plate(c, x - space * 0.6, middle - line * 0.48, w + space * 1.2, line * 0.96, 6 * unit);
      } else if (style.background === 'outline') {
        c.strokeStyle = style.plate;
        c.lineWidth = size * 0.16;
        c.strokeText(word, x, middle);
      }
      c.fillStyle = on && style.highlight === 'color' ? style.accent : style.color;
      c.fillText(word, x, middle);
      x += w + space;
    }
  });
  c.restore();
}
