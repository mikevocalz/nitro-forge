// Standard MIDI 0/1 PPQ files become one rendered audio stem. Instruments and
// controllers are intentionally outside this note-only import.
export class MidiError extends Error {}
type Event = { tick: number; tempo: number } | { tick: number; key: number; velocity: number };
export type Note = { start: number; end: number; pitch: number; velocity: number };

export function midiNotes(bytes: Uint8Array, projectBpm: number): Note[] {
  if (bytes.length > 4 * 1024 * 1024) throw new MidiError('Choose a MIDI file up to 4 MB.');
  const malformed = () => new MidiError('This MIDI file contains missing or invalid data.');
  let cursor = 0,
    limit = bytes.length;
  function read(count: number) {
    if (cursor + count > limit) throw malformed();
    let n = 0;
    while (count-- > 0) n = n * 256 + bytes[cursor++]!;
    return n;
  }
  function variable() {
    let n = 0;
    for (let i = 0; i < 4; i++) {
      const b = read(1);
      n = n * 128 + (b & 127);
      if (b < 128) return n;
    }
    throw malformed();
  }
  if (read(4) !== 0x4d546864 || read(4) !== 6) throw malformed();
  const format = read(2),
    tracks = read(2),
    ppq = read(2);
  if (format > 1 || ppq === 0 || ppq >= 32768 || tracks === 0 || tracks > 256 || (!format && tracks !== 1))
    throw new MidiError('Choose a format 0 or 1 MIDI file with beat timing and up to 256 tracks.');
  const events: Event[] = [];
  let count = 0;
  for (let id = 0; id < tracks; id++) {
    limit = bytes.length;
    if (read(4) !== 0x4d54726b) throw malformed();
    const size = read(4);
    limit = cursor + size;
    if (limit > bytes.length) throw malformed();
    let tick = 0,
      running = 0,
      ended = false;
    while (cursor < limit) {
      if (++count > 60000) throw new MidiError('Choose a MIDI file with up to 60,000 events.');
      tick += variable();
      let status = read(1);
      if (status < 128) {
        if (!running) throw malformed();
        status = running;
        cursor--;
      }
      running = status < 240 ? status : 0;
      if (status === 255) {
        const kind = read(1),
          length = variable();
        if (kind === 81) {
          if (length !== 3) throw malformed();
          const micros = read(3);
          if (!micros) throw malformed();
          events.push({ tick, tempo: micros / 1e6 });
        } else {
          cursor += length;
          if (cursor > limit) throw malformed();
          if (kind === 47) {
            if (length || cursor !== limit) throw malformed();
            ended = true;
          }
        }
        continue;
      }
      if (status >= 240) throw new MidiError('System messages are unsupported. Export MIDI without SysEx.');
      const kind = status >> 4;
      const pitch = read(1),
        velocity = kind === 12 || kind === 13 ? 0 : read(1);
      if (pitch > 127 || velocity > 127) throw malformed();
      if (kind === 8 || kind === 9)
        events.push({ tick, key: (id * 16 + (status & 15)) * 128 + pitch, velocity: kind === 9 ? velocity : 0 });
    }
    if (!ended) throw malformed();
  }
  if (cursor !== bytes.length || !Number.isFinite(projectBpm) || projectBpm <= 0) throw malformed();
  const pending = new Map<number, Note[]>();
  const notes: Note[] = [];
  let seconds = 0,
    last = 0,
    tempo = 60 / projectBpm,
    total = 0;
  for (const event of events.sort((a, b) => a.tick - b.tick)) {
    seconds += ((event.tick - last) * tempo) / ppq;
    last = event.tick;
    if ('tempo' in event) {
      tempo = event.tempo;
      continue;
    }
    if (seconds > 300) throw new MidiError('Choose a MIDI arrangement up to 5 minutes long.');
    const queue = pending.get(event.key) ?? [];
    if (event.velocity) {
      if (queue.length >= 64) throw new MidiError('Too many overlapping MIDI notes.');
      queue.push({ start: seconds, end: seconds, pitch: event.key % 128, velocity: event.velocity });
      pending.set(event.key, queue);
    } else {
      const note = queue.shift();
      if (note && seconds > note.start) {
        note.end = seconds;
        total += note.end - note.start;
        if (total > 2400) throw new MidiError('Reduce MIDI polyphony before importing.');
        notes.push(note);
      }
    }
  }
  if ([...pending.values()].some((q) => q.length)) throw new MidiError('Some MIDI notes have no matching note-off.');
  if (!notes.length) throw new MidiError('No playable MIDI notes found.');
  return notes;
}

// Piano roll coordinates are beats so changing BPM never changes pitch.
export function pianoNotes(bytes: Uint8Array, bpm: number) {
  const grid = (time:number) => Math.round(time*bpm/60*1e9)/1e9;
  return midiNotes(bytes, bpm).map((n) => ({ ...n, start: grid(n.start), end: grid(n.end) }));
}

export function renderMidi(bytes: Uint8Array, bpm: number) {
  return renderNotes(pianoNotes(bytes, bpm), bpm);
}

export function renderNotes(grid: Note[], bpm: number) {
  const notes = grid.map((n) => ({ ...n, start: (n.start * 60) / bpm, end: (n.end * 60) / bpm }));
  const end = notes.reduce((v, n) => Math.max(v, n.end), 0);
  if (end > 300 || notes.reduce((sum, n) => sum + n.end - n.start, 0) > 2400)
    throw new MidiError('These notes exceed the five-minute or polyphony limit at this tempo.');

  const rate = 44100;
  const audio = new AudioBuffer({
    length: Math.max(1, Math.ceil(end * rate)),
    sampleRate: rate,
    numberOfChannels: 1,
  });
  const samples = audio.getChannelData(0);
  for (const note of notes) {
    const phase = (2 * Math.PI * 440 * 2 ** ((note.pitch - 69) / 12)) / rate;
    const from = Math.round(note.start * rate),
      to = Math.round(note.end * rate);
    for (let i = from; i < to; i++) {
      const envelope = Math.min(1, (i - from) / 180, (to - i) / 450);
      samples[i] = samples[i]! + ((0.17 * note.velocity) / 127) * envelope * Math.sin((i - from) * phase);
    }
  }
  return audio;
}
