import { renderNotes, type Note } from './cadence-midi.web';
import { tail, type Automation, type Fx, type Master } from './cadence-fx';
import { prepare } from './cadence-compressor.web';
import { automate, masterChain, trackChain } from './cadence-chain.web';
import { crc32 } from '../src/rgba-png';
export const projectBpm = 104;
export const beat = 60 / projectBpm;
const colors = ['#62c6f9', '#77dfc1', '#ffc573', '#b598ff', '#f998ae', '#81d8ed'];
export const busNames = ['Bus A', 'Bus B', 'Bus C', 'Bus D'] as const;
export type Bus = { name: (typeof busNames)[number]; level: number; pan: number; mute: boolean };
export type Track = {
  // Members share one immutable strip, so history, storage and single-track
  // stem renders always include the matching bus settings. Absent = master.
  output?: Bus | undefined;
  bpm?: number;
  // Every track carries the same master, as it does the tempo. Absent = no mastering.
  master?: Master | undefined;
  fx?: Fx | undefined;
  auto?: Automation | undefined;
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

const rate = 44100;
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

/** Call `prepare` on the context first. */
export function mix(ctx: BaseAudioContext, tracks: Track[], offset: number, bpm = tracks[0]?.bpm ?? projectBpm, mastered = true) {
  const beat = 60 / bpm;
  const live = ctx instanceof AudioContext;
  const settings = mastered ? tracks[0]?.master : undefined;
  const master = settings && masterChain(ctx, settings);
  const chains = tracks.map((t) => trackChain(ctx, t.fx, t.audio.numberOfChannels));
  // The limiter looks ahead, so the whole mix comes out this much later.
  const latency = master?.delay ?? 0;
  const now = ctx.currentTime, anchor = now + latency;
  const out = master?.input ?? ctx.destination;
  master?.output.connect(ctx.destination);
  function meter(node: AudioNode, channel?: number) {
    if (!live) return;
    const tap = ctx.createAnalyser();
    tap.fftSize = 2048;
    if (channel === undefined) node.connect(tap);
    else {
      const split = ctx.createChannelSplitter(2);
      node.connect(split).connect(tap, channel);
    }
    return tap;
  }
  // Direct tracks and buses meet here before the speakers, for the output meters.
  const sum = live ? ctx.createGain() : undefined;
  if (sum) {
    sum.channelCount = 2;
    sum.channelCountMode = 'explicit';
  }
  const buses = new Map<Bus['name'], { gain: GainNode; pan: StereoPannerNode; meter: AnalyserNode | undefined }>();
  function destination(bus?: Bus): AudioNode {
    if (!bus) return sum ?? out;
    let strip = buses.get(bus.name);
    if (!strip) {
      const pan = ctx.createStereoPanner();
      strip = { gain: ctx.createGain(), pan, meter: meter(pan) };
      strip.gain.connect(strip.pan).connect(sum ?? out);
      buses.set(bus.name, strip);
    }
    strip.gain.gain.value = bus.mute ? 0 : bus.level / 100;
    strip.pan.pan.value = bus.pan / 100;
    return strip.gain;
  }
  sum?.connect(out);
  const output = master?.output ?? sum;
  const outputs = output ? [meter(output, 0), meter(output, 1)] : [];
  const nodes = tracks.map((t, i) => {
    const chain = chains[i]!;
    const source = ctx.createBufferSource(),
      gain = ctx.createGain(),
      ride = ctx.createGain(),
      pan = ctx.createStereoPanner();
    source.buffer = t.audio;
    const output = destination(t.output);
    source.connect(chain.input);
    chain.output.connect(ride).connect(gain).connect(pan).connect(output);
    const delay = t.start * beat - offset;
    const started = delay + t.audio.duration > 0;
    if (started) source.start(now + Math.max(delay, 0), Math.max(0, -delay));
    return { source, chain, gain, ride, pan, started, output, auto: undefined as Automation | undefined, meter: meter(pan) };
  });
  function update(list: Track[]) {
    const solo = list.some((t) => t.solo);
    const zero = now - offset;
    if (list[0]?.master) master?.update(list[0].master);
    list.forEach((t, i) => {
      const node = nodes[i];
      if (!node) return;
      const output = destination(t.output);
      if (node.output !== output) {
        node.pan.disconnect(node.output);
        node.pan.connect(output);
        node.output = output;
      }
      node.chain.update(t.fx);
      node.gain.gain.value = t.mute || (solo && !t.solo) ? 0 : t.level / 100;
      if (node.auto?.level !== t.auto?.level) automate(ctx, node.ride.gain, t.auto?.level, 0.01, 1, zero, beat);
      if (node.auto?.pan !== t.auto?.pan) automate(ctx, node.pan.pan, t.auto?.pan, 0.01, t.pan / 100, zero, beat);
      else if (!t.auto?.pan?.length) node.pan.pan.value = t.pan / 100;
      node.auto = t.auto;
    });
  }
  update(tracks);
  return {
    anchor,
    latency,
    update,
    outputs,
    reduction: master?.reduction,
    strip: (i: number) => nodes[i] && { meter: nodes[i].meter, reduction: nodes[i].chain.reduction },
    bus: (name: Bus['name']) => buses.get(name)?.meter,
    stop: () => {
      nodes.forEach((n) => {
        if (n.started) n.source.stop();
        n.source.disconnect();
        n.chain.disconnect();
        n.pan.disconnect();
      });
      buses.forEach(({ pan }) => pan.disconnect());
      sum?.disconnect();
      master?.output.disconnect();
    },
  };
}

// The limiter's look-ahead comes off the front, so exports still start on beat one.
async function render(tracks: Track[], duration: number, bpm = tracks[0]?.bpm ?? projectBpm, mastered = true) {
  const frames = Math.ceil(rate * duration), pad = 1024;
  const ctx = new OfflineAudioContext(2, frames + pad, rate);
  await prepare(ctx);
  const skip = Math.round(mix(ctx, tracks, 0, bpm, mastered).latency * rate);
  const audio = await ctx.startRendering();
  return [0, 1].map((c) => audio.getChannelData(c).subarray(skip, skip + frames));
}
/** The finished mix as samples, with room for reverb to die away. */
export const renderMix = (tracks: Track[], duration: number) => render(tracks, duration + tail(tracks));

export type WavChannels = 'stereo' | 'mono' | 'left' | 'right';

export async function renderWav(tracks: Track[], duration: number, layout: WavChannels = 'stereo') {
  const [left, right] = (await renderMix(tracks, duration)) as [Float32Array, Float32Array];
  const channels = layout === 'stereo' ? 2 : 1;
  const frameBytes = channels * 2;
  const bytes = new ArrayBuffer(44 + left.length * frameBytes),
    data = new DataView(bytes);
  function tag(i: number, s: string) {
    for (const c of s) data.setUint8(i++, c.charCodeAt(0));
  }
  tag(0, 'RIFF');
  data.setUint32(4, bytes.byteLength - 8, true);
  tag(8, 'WAVEfmt ');
  data.setUint32(16, 16, true);
  data.setUint16(20, 1, true);
  data.setUint16(22, channels, true);
  data.setUint32(24, rate, true);
  data.setUint32(28, rate * frameBytes, true);
  data.setUint16(32, frameBytes, true);
  data.setUint16(34, 16, true);
  tag(36, 'data');
  data.setUint32(40, bytes.byteLength - 44, true);
  for (let i = 0; i < left.length; i++) {
    if (layout === 'stereo') {
      data.setInt16(44 + frameBytes * i, 32767 * Math.max(-1, Math.min(1, left[i]!)), true);
      data.setInt16(46 + frameBytes * i, 32767 * Math.max(-1, Math.min(1, right[i]!)), true);
    } else {
      const sample = layout === 'left' ? left[i]! : layout === 'right' ? right[i]! : (left[i]! + right[i]!) / 2;
      data.setInt16(44 + frameBytes * i, 32767 * Math.max(-1, Math.min(1, sample)), true);
    }
  }
  return new File([bytes], 'Night transit.wav', { type: 'audio/wav' });
}

export async function bounce(tracks: Track[], duration: number, layout: WavChannels = 'stereo') {
  const file = await renderWav(tracks, duration, layout);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = 'Night transit.wav';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

export class MixConflict extends Error {}

// IndexedDB stores each clip's decoded channels along with the mix.
export async function openSession() {
  const db = await new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('nf.cadence.mix', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('mix');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  // Keep the existing track array compatible with Splice's mix importer.
  // The revision lives alongside it and is absent on pre-revision sessions.
  let revision: number | undefined;
  type Saved = Omit<Track, 'audio'> & { channels: Float32Array[]; rate: number };
  return {
    read: () =>
      new Promise<Track[] | undefined>((resolve, reject) => {
        const tx = db.transaction('mix');
        const store = tx.objectStore('mix');
        const req = store.get('current');
        const version = store.get('revision');
        tx.onabort = () => reject(tx.error);
        tx.oncomplete = () => {
          try {
            revision = version.result;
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
        const store = tx.objectStore('mix');
        const version = store.get('revision');
        let next: number;
        tx.oncomplete = () => {
          revision = next;
          resolve();
        };
        tx.onabort = () => reject(tx.error);
        version.onsuccess = () => {
          if (version.result !== revision) {
            reject(new MixConflict());
            tx.abort();
            return;
          }
          next = (revision ?? 0) + 1;
          try {
            store.put(
              list.map(({ audio, ...t }) => ({
                ...t,
                rate: audio.sampleRate,
                channels: Array.from({ length: audio.numberOfChannels }, (_, i) => audio.getChannelData(i)),
              })),
              'current',
            );
            store.put(next, 'revision');
          } catch (error) {
            reject(error);
            tx.abort();
          }
        };
      }),
    close: () => db.close(),
  };
}

// Float stems preserve very quiet content and peaks above unity. All stems
// start at the project origin so they line up when dropped into another DAW.
function floatWave(channels: Float32Array[]) {
  const length = channels[0]!.length;
  const bytes = new Uint8Array(56 + length * 8);
  const view = new DataView(bytes.buffer);
  const tag = (at: number, name: string) => bytes.set(new TextEncoder().encode(name), at);
  tag(0, 'RIFF');
  view.setUint32(4, bytes.length - 8, true);
  tag(8, 'WAVEfmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 3, true);
  view.setUint16(22, 2, true);
  view.setUint32(24, rate, true);
  view.setUint32(28, rate * 8, true);
  view.setUint16(32, 8, true);
  view.setUint16(34, 32, true);
  tag(36, 'fact');
  view.setUint32(40, 4, true);
  view.setUint32(44, length, true);
  tag(48, 'data');
  view.setUint32(52, bytes.length - 56, true);
  for (let channel = 0; channel < 2; channel++) {
    const samples = channels[channel]!;
    for (let i = 0; i < samples.length; i++)
      view.setFloat32(56 + i * 8 + channel * 4, samples[i]!, true);
  }
  return bytes;
}

// Filter once, before splitting into buses. Otherwise an isolated group could
// leak non-soloed clips into the archive when another bus owns all the solos.
function stemGroups(tracks: Track[], buses?: { includeMaster: boolean }) {
  const solo = tracks.some(t => t.solo);
  const lanes = tracks.map((track, i) => ({ track, i })).filter(({ track }) =>
    !track.mute && !track.output?.mute && (!solo || track.solo));
  if (!lanes.length) throw new Error('Unmute a track or bus, or clear solos before exporting stems.');
  if (!buses) return lanes.map(({ track, i }) => ({
    name: String(i + 1).padStart(2, '0') + ' ' + track.name,
    members: [track],
    full: false,
  }));

  // Each routed clip feeds exactly one bus. Keep direct tracks separate so
  // adding the stems recreates the mix without counting the master twice.
  const groups = [...busNames, undefined].map(output => ({
    name: output ?? 'Direct',
    members: lanes.filter(({ track }) => track.output?.name === output).map(({ track }) => track),
    full: false,
  })).filter(group => group.members.length);
  if (buses.includeMaster) groups.push({ name: 'Master', members: tracks, full: true });
  return groups;
}

// Store uncompressed WAVs in one ZIP to avoid multiple-download prompts.
// Render complete groups through the playback graph, always to the project
// end so even a long silent gap before a late entrance survives.
export async function exportStems(tracks: Track[], duration: number, buses?: { includeMaster: boolean }) {
  const lanes = stemGroups(tracks, buses);
  duration += tail(tracks);
  const frames = Math.ceil(rate * duration);
  if (!Number.isSafeInteger(frames) || frames <= 0 || lanes.length > 65535 ||
      lanes.length * (frames * 8 + 1024) > 256 * 1024 * 1024)
    throw new Error('Stems exceed 256 MB. Solo fewer tracks and export again.');
  const files: Blob[] = [];
  const directory: Blob[] = [];
  let offset = 0;
  for (const { name, members, full } of lanes) {
    // Mastering reacts to the whole mix, so only the full mix carries it.
    const wave = floatWave(await render(members, duration, tracks[0]?.bpm ?? projectBpm, !!full));
    const safe = name.replace(/[\x00-\x1f\\/:*?"<>|]/g, '_').slice(0, 73);
    const filename = new TextEncoder().encode(safe + '.wav');
    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x800, true); // UTF-8
    local.setUint16(12, 33, true); // 1980-01-01
    local.setUint32(14, crc32(wave), true);
    local.setUint32(18, wave.length, true);
    local.setUint32(22, wave.length, true);
    local.setUint16(26, filename.length, true);
    const central = new DataView(new ArrayBuffer(46));
    central.setUint32(0, 0x02014b50, true);
    central.setUint16(4, 20, true);
    new Uint8Array(central.buffer, 6, 26).set(new Uint8Array(local.buffer, 4));
    central.setUint32(42, offset, true);
    directory.push(new Blob([central, filename]));
    const file = new Blob([local, filename, wave]);
    files.push(file);
    offset += file.size;
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true);
  end.setUint16(8, files.length, true);
  end.setUint16(10, files.length, true);
  end.setUint32(12, directory.reduce((size, item) => size + item.size, 0), true);
  end.setUint32(16, offset, true);
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([...files, ...directory, end], { type: 'application/zip' }));
  link.download = buses ? 'Night transit bus stems.zip' : 'Night transit stems.zip';
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}
