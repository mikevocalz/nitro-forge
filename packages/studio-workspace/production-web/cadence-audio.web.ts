import { renderNotes, type Note } from './cadence-midi.web';
export const projectBpm = 104;
export const beat = 60 / projectBpm;
const colors = ['#62c6f9', '#77dfc1', '#ffc573', '#b598ff', '#f998ae', '#81d8ed'];
export type Track = {
  bpm?: number;
  stem?: number;
  notes?: Note[];
  name: string;
  color: string;
  start: number;
  level: number;
  pan: number;
  mute: boolean;
  solo: boolean;
  audio: AudioBuffer;
};

export function track(name: string, audio: AudioBuffer, index: number, start = 0): Track {
  return { name, audio, start, level: 75, pan: 0, color: colors[index % colors.length]!, mute: false, solo: false };
}

// Six original stems synthesized locally. The timeline displays these same samples.
export function session(bpm = projectBpm) {
  const beat = 60 / bpm;
  let seed = 82;
  const sine = (frequency: number, time: number) => Math.sin(Math.PI * 2 * frequency * time);
  return ['Low kick', 'Paper hats', 'Rim & clap', 'Sub bass', 'Velvet keys', 'Glass bells'].map((name, index) => {
    const start = [0, 4, 8, 0, 4, 16][index]!;
    const rate = 22050;
    const audio = new AudioBuffer({
      sampleRate: rate,
      length: Math.round((32 - start) * beat * rate),
      numberOfChannels: 1,
    });
    const samples = audio.getChannelData(0);
    for (let i = 0; i < samples.length; i++) {
      const b = i / rate / beat + start;
      const t = (b % 1) * beat,
        h = (b % 0.5) * beat,
        bar = (b % 4) * beat;
      const f = [110, 87.307, 130.813, 98][Math.floor(b / 4) % 4]!;
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const noise = seed / 2147483648;
      let v = 0;
      switch (index) {
        case 0:
          v = 0.48 * sine(50 + 95 * Math.exp(-t * 25), t) * Math.exp(-10 * t);
          break;
        case 1:
          v = (t > 0.5 * beat ? 0.17 : 0.06) * noise * Math.exp(-55 * h);
          break;
        case 2:
          v = Math.floor(b) % 2 ? 0.29 * (noise + 0.25 * sine(218, t)) * Math.exp(-23 * t) : 0;
          break;
        case 3:
          v = 0.25 * sine(f / 2, t) * (1 - Math.exp(-50 * t)) * Math.exp(-4 * t);
          break;
        case 4:
          v =
            0.085 *
            (sine(f * 2, bar) + sine(f * 3, bar) + sine(f * (Math.floor(b / 4) % 4 === 0 ? 2.378 : 2.52), bar)) *
            (1 - Math.exp(-20 * bar)) *
            Math.exp(-1.7 * bar);
          break;
        case 5:
          v = 0.12 * sine(f * [4, 6, 8, 6, 4, 6, 8, 12][Math.floor(b * 2) % 8]!, h) * Math.exp(-12 * h);
          break;
      }
      samples[i] = v * Math.min(1, (samples.length - i) / 320);
    }
    return { ...track(name, audio, index, start), stem: index, bpm };
  });
}

export function retime(tracks: Track[], bpm: number) {
  const stems = tracks.some((t) => t.stem !== undefined) ? session(bpm) : [];
  return tracks.map((t) => ({
    ...t,
    bpm,
    audio: t.notes ? renderNotes(t.notes, bpm) : t.stem === undefined ? t.audio : stems[t.stem]!.audio,
  }));
}

export function mix(ctx: BaseAudioContext, tracks: Track[], offset: number) {
  const beat = 60 / (tracks[0]?.bpm ?? projectBpm);
  const anchor = ctx.currentTime;
  const nodes = tracks.map((t) => {
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      pan = ctx.createStereoPanner();
    source.buffer = t.audio;
    source.connect(gain).connect(pan).connect(ctx.destination);
    const delay = t.start * beat - offset;
    const started = delay + t.audio.duration > 0;
    if (started) source.start(anchor + Math.max(delay, 0), Math.max(0, -delay));
    return { source, gain, pan, started };
  });
  function update(list: Track[]) {
    const solo = list.some((t) => t.solo);
    list.forEach((t, i) => {
      const node = nodes[i];
      if (!node) return;
      node.gain.gain.value = t.mute || (solo && !t.solo) ? 0 : t.level / 100;
      node.pan.pan.value = t.pan / 100;
    });
  }
  update(tracks);
  return {
    anchor,
    update,
    stop: () =>
      nodes.forEach((n) => {
        if (n.started) n.source.stop();
        n.source.disconnect();
      }),
  };
}

export async function renderWav(tracks: Track[], duration: number) {
  const rate = 44100;
  const ctx = new OfflineAudioContext(2, Math.ceil(rate * duration), rate);
  mix(ctx, tracks, 0);
  const audio = await ctx.startRendering();
  const bytes = new ArrayBuffer(44 + audio.length * 4),
    data = new DataView(bytes);
  function tag(i: number, s: string) {
    for (const c of s) data.setUint8(i++, c.charCodeAt(0));
  }
  tag(0, 'RIFF');
  data.setUint32(4, bytes.byteLength - 8, true);
  tag(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, 2, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * 4, true);
  data.setUint16(32, 4, true);
  data.setUint16(34, 16, true);
  tag(36, 'data');
  data.setUint32(40, bytes.byteLength - 44, true);
  for (let ch = 0; ch < 2; ch++) {
    const samples = audio.getChannelData(ch);
    for (let i = 0; i < samples.length; i++)
      data.setInt16(44 + 4 * i + ch * 2, 32767 * Math.max(-1, Math.min(1, samples[i]!)), true);
  }
  return new File([bytes], 'Night transit.wav', { type: 'audio/wav' });
}

export async function bounce(tracks: Track[], duration: number) {
  const file = await renderWav(tracks, duration);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = 'Night transit.wav';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// IndexedDB stores each clip's decoded channels along with the mix.
export async function openSession() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('nf.cadence.mix', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('mix');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  type Saved = Omit<Track, 'audio'> & { channels: Float32Array[]; rate: number };
  return {
    read: () =>
      new Promise<Track[] | undefined>((resolve, reject) => {
        const req = db.transaction('mix').objectStore('mix').get('current');
        req.onerror = () => reject(req.error);
        req.onsuccess = () => {
          try {
            resolve(
              (req.result as Saved[] | undefined)?.map(({ channels, rate, ...t }) => {
                const audio = new AudioBuffer({
                  length: channels[0]!.length,
                  numberOfChannels: channels.length,
                  sampleRate: rate,
                });
                channels.forEach((samples, i) => audio.getChannelData(i).set(samples));
                return { ...t, audio };
              }),
            );
          } catch (e) {
            reject(e);
          }
        };
      }),
    save: (list: Track[]) =>
      new Promise<void>((resolve, reject) => {
        const tx = db.transaction('mix', 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.objectStore('mix').put(
          list.map(({ audio, ...t }) => ({
            ...t,
            rate: audio.sampleRate,
            channels: Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i)),
          })),
          'current',
        );
      }),
    close: () => db.close(),
  };
}
