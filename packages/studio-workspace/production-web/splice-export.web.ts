import { drawMotion, graphicsUnit } from './splice-motion';
import { drawCaption, place, type CaptionStyle, type Placed } from './splice-captions';
import { landscape } from './splice-monitor.web';
import { decodeTrack, soundtrackPlayer } from './splice-audio.web';
import {
  audible, clipGain, duration, frameSize, grade, length, REEL_FPS, visible, type Project, type Shot, type Soundtrack,
} from './splice-project';

// A real-time web export. No network, temporary files or background service.
export function movieFormat() {
  if (
    typeof MediaRecorder === 'undefined' ||
    !HTMLCanvasElement.prototype.captureStream ||
    typeof AudioContext === 'undefined'
  )
    return;
  return ['video/webm;codecs=vp8,opus', 'video/mp4', 'video/webm'].find((type) =>
    MediaRecorder.isTypeSupported(type),
  );
}

// Grade the composited shot once. Filtering each landscape primitive
// independently exhausts the frame budget on software canvas backends.
const scratch = new WeakMap<HTMLCanvasElement, HTMLCanvasElement>();
export type Burned = { cues: Placed[]; style: CaptionStyle; at: number };

/** Captions for the output, or nothing when the reel leaves them out. */
export function burned({ captions, shots, soundtrack }: Project): Omit<Burned, 'at'> | undefined {
  if (captions?.burn && captions.cues.length) return { cues: place(captions.cues, { shots, soundtrack }), style: captions.style };
}

export function paint(c: CanvasRenderingContext2D, s: Shot, time: number, v?: HTMLVideoElement, captions?: Burned) {
  const { width, height } = c.canvas;
  c.fillStyle = 'black';
  c.fillRect(0, 0, width, height);
  c.save();
  const adjusted = grade(s) !== grade();
  c.filter = adjusted ? grade(s) : 'none';
  const w = v?.videoWidth || 1280, h = v?.videoHeight || 720;
  const scale = Math[s.fill ? 'max' : 'min'](width / w, height / h);
  // Only a filled picture has an edge to spare, so only it can shift.
  c.translate((width - w * scale) * (s.fill ? s.cropX ?? 0.5 : 0.5), (height - h * scale) * (s.fill ? s.cropY ?? 0.5 : 0.5));
  if (v) c.drawImage(v, 0, 0, w * scale, h * scale);
  else if (typeof s.source === 'number') {
    if (adjusted) {
      let plate = scratch.get(c.canvas);
      if (!plate) {
        plate = document.createElement('canvas');
        plate.width = 1280;
        plate.height = 720;
        scratch.set(c.canvas, plate);
      }
      const source = plate.getContext('2d')!;
      source.save();
      landscape(source, s.source, time);
      source.restore();
      c.drawImage(plate, 0, 0, w * scale, h * scale);
    } else {
      // The hills are drawn past the picture's edges, which show in a taller frame.
      c.beginPath();
      c.rect(0, 0, w * scale, h * scale);
      c.clip();
      c.scale(scale, scale);
      landscape(c, s.source, time);
    }
  }
  c.restore();
  drawMotion(c, s, time);
  if (captions) drawCaption(c, captions.cues, captions.at, captions.style, graphicsUnit(width, height));
}

export function download(blob: Blob, filename: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

function shortSource(shot: Shot) {
  return new Error(`${shot.name} ends before its saved Out point. Relink the shot or shorten the cut, then export again.`);
}

function checkCutEnd(shot: Shot, available: number) {
  // Allow a millisecond for container timestamp rounding. Recorded WebM can
  // report an infinite duration until playback or seeking reaches its end.
  if (Number.isFinite(available) && available + 0.001 < shot.end) throw shortSource(shot);
}

export async function movie(
  project: Project,
  controller: AbortController,
  progress: (n: number) => void,
  side: 720 | 1080 = 720,
) {
  const { soundtrack } = project;
  const shots = visible(project.shots);
  const captions = burned(project);
  const { signal } = controller;
  const mimeType = movieFormat();
  if (!mimeType)
    throw new Error('Movie export needs a browser with MediaRecorder, Web Audio and canvas capture.');
  const frame = document.createElement('canvas');
  Object.assign(frame, frameSize(project.aspect, side));
  const c = frame.getContext('2d')!;
  if (!('filter' in c) && shots.some((s) => grade(s) !== grade()))
    throw new Error(
      'This browser cannot export color adjustments. Reset the grade or try Chrome.',
    );
  const stream = frame.captureStream(REEL_FPS);
  const clips: HTMLVideoElement[] = [];
  let recorder: MediaRecorder | undefined;
  let audio: AudioContext | undefined;
  const abort = new Promise<never>((_, reject) =>
    signal.addEventListener('abort', () => reject(signal.reason), { once: true }),
  );
  const hidden = () => {
    if (document.hidden)
      controller.abort(new Error('Export stopped. Keep this tab visible to capture video.'));
  };
  document.addEventListener('visibilitychange', hidden);
  let raf = 0;
  try {
    const total = duration(shots);
    const media = shots.some((s) => typeof s.source !== 'number');
    if (media || soundtrack) {
      audio = new AudioContext();
      await Promise.race([audio.resume(), abort]);
    }
    const mix = audio?.createMediaStreamDestination();
    mix?.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const volumes: GainNode[] = [];
    const videos = await Promise.race([
      Promise.all(
        shots.map(async (s, i) => {
          if (typeof s.source === 'number') return;
          const v = document.createElement('video');
          v.playsInline = true;
          v.preload = 'auto';
          clips.push(v);
          const gain = (volumes[i] = audio!.createGain());
          gain.gain.value = clipGain(s, s.start);
          audio!.createMediaElementSource(v).connect(gain).connect(mix!);
          await new Promise<void>((resolve, reject) => {
            v.onerror = () => reject(new Error('Cannot decode ' + s.name));
            v.onloadedmetadata = () => {
              try { checkCutEnd(s, v.duration); }
              catch (error) { reject(error); return; }
              if (s.start) v.currentTime = s.start;
            };
            v.oncanplay = () => {
              if (!v.seeking) resolve();
            };
            v.src = URL.createObjectURL(s.source as File);
          });
          v.onerror = () => controller.abort(new Error('Cannot decode ' + s.name));
          return v;
        }),
      ),
      abort,
    ]);
    const music = soundtrack
      ? soundtrackPlayer(
          audio!,
          mix!,
          soundtrack,
          await Promise.race([decodeTrack(soundtrack.source), abort]),
          total,
        )
      : null;
    const writer = (recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: side === 1080 ? 10_000_000 : 5_000_000 }));
    const chunks: Blob[] = [];
    const done = new Promise<void>((resolve) => {
      writer.ondataavailable = (e) => {
        if (e.data.size) chunks.push(e.data);
      };
      writer.onstop = () => resolve();
      writer.onerror = () => controller.abort(new Error('Video encoder failed. Try a shorter sequence.'));
    });
    writer.start(1000);
    let offset = 0;
    for (let i = 0; i < shots.length; i++) {
      const s = shots[i]!,
        v = videos[i];
      signal.throwIfAborted();
      if (v) await Promise.race([v.play(), abort]);
      const start = performance.now();
      await Promise.race([
        abort,
        new Promise<void>((resolve, reject) => {
          const tick = () => {
            try {
              if (v?.error) throw new Error('Playback failed for ' + s.name);
              const t = v ? v.currentTime : s.start + (performance.now() - start) / 1000;
              if (v?.ended) checkCutEnd(s, t);
              if (t >= s.end || v?.ended) {
                v?.pause();
                resolve();
                return;
              }
              music?.sync(offset + t - s.start);
              volumes[i]?.gain.setTargetAtTime(clipGain(s, t), audio!.currentTime, 0.01);
              paint(c, s, t, v, captions && { ...captions, at: offset + t - s.start });
              progress(Math.min(99, Math.floor((100 * (offset + t - s.start)) / total)));
              raf = requestAnimationFrame(tick);
            } catch (e) {
              reject(e);
            }
          };
          tick();
        }),
      ]);
      offset += length(s);
    }
    music?.stop();
    writer.stop();
    await Promise.race([done, abort]);
    if (!chunks.length) throw new Error('No frames were recorded. Try a longer sequence.');
    download(
      new Blob(chunks, { type: mimeType }),
      mimeType.startsWith('video/mp4') ? 'Splice.mp4' : 'Splice.webm',
    );
  } finally {
    document.removeEventListener('visibilitychange', hidden);
    cancelAnimationFrame(raf);
    if (recorder?.state === 'recording') recorder.stop();
    stream.getTracks().forEach((t) => t.stop());
    clips.forEach((v) => {
      v.onerror = null;
      v.pause();
      URL.revokeObjectURL(v.src);
      v.removeAttribute('src');
      v.load();
    });
    void audio?.close();
  }
}

// Offline delivery uses a single sequence clock for trimmed media, graphics
// and the mix. WebCodecs emits elementary streams. Package only the two
// codecs we produce in a seekable WebM, without an external muxer.
type Packet = { track: 1 | 2; ms: number; key: boolean; bytes: Uint8Array<ArrayBuffer> };

function uint(value: number) {
  const bytes = [];
  do {
    bytes.unshift(value & 255);
    value = Math.floor(value / 256);
  } while (value);
  return Uint8Array.from(bytes);
}

function float(value: number) {
  const bytes = new ArrayBuffer(8);
  new DataView(bytes).setFloat64(0, value);
  return bytes;
}

function element(id: number, ...parts: BlobPart[]) {
  const body = new Blob(parts);
  // EBML variable-length size. The all-ones value is reserved.
  let marker = 128;
  while (body.size >= marker - 1) marker *= 128;
  return new Blob([uint(id), uint(marker + body.size), body]);
}

function webm(width: number, height: number, frames: number, packets: Packet[], color: VideoColorSpaceInit | undefined, opus?: Uint8Array<ArrayBuffer>) {
  const number = (id: number, n: number) => element(id, uint(n));
  const header = element(0x1a45dfa3, number(0x4286, 1), number(0x42f7, 1),
    number(0x42f2, 4), number(0x42f3, 8), element(0x4282, 'webm'), number(0x4287, 4), number(0x4285, 2));
  const info = element(0x1549a966, number(0x2ad7b1, 1_000_000), element(0x4d80, 'Splice'),
    element(0x5741, 'Splice'), element(0x4489, float(frames * 1000 / REEL_FPS)));
  // VP8 canvas encoders can produce limited-range BT.601 even at HD.
  // Without Colour, HD decoders may guess BT.709 and alter every generation.
  const codes: Record<string, number> = { bt709: 1, bt470bg: 5, smpte170m: 6, 'iec61966-2-1': 13 };
  const colour = [];
  if (color) {
    for (const [id, name] of [[0x55b1, color.matrix], [0x55ba, color.transfer], [0x55bb, color.primaries]] as const) {
      if (name && codes[name] !== undefined) colour.push(number(id, codes[name]));
    }
    if (color.fullRange != null) colour.push(number(0x55b9, color.fullRange ? 2 : 1));
  }
  const tracks = [element(0xae, number(0xd7, 1), number(0x73c5, 1), number(0x83, 1),
    element(0x86, 'V_VP8'), number(0x23e383, 33_333_333),
    element(0xe0, number(0xb0, width), number(0xba, height),
      ...(colour.length ? [element(0x55b0, ...colour)] : [])))];
  if (opus) {
    const preSkip = opus[10]! + opus[11]! * 256;
    tracks.push(element(0xae, number(0xd7, 2), number(0x73c5, 2), number(0x83, 2),
      element(0x86, 'A_OPUS'), element(0x63a2, opus), number(0x56aa, Math.round(preSkip * 1e9 / 48000)),
      number(0x56bb, 80_000_000), element(0xe1, element(0xb5, float(48000)), number(0x9f, 2))));
  }
  const segment = [info, element(0x1654ae6b, ...tracks)];
  let position = segment[0]!.size + segment[1]!.size;
  const cues: Blob[] = [];
  let blocks: Blob[] = [];
  let start = 0;
  const finishCluster = () => {
    if (!blocks.length) return;
    cues.push(element(0xbb, number(0xb3, start), element(0xb7, number(0xf7, 1), number(0xf1, position))));
    const cluster = element(0x1f43b675, number(0xe7, start), ...blocks);
    segment.push(cluster);
    position += cluster.size;
    blocks = [];
  };
  packets.sort((a, b) => a.ms - b.ms || a.track - b.track);
  for (const p of packets) {
    if (p.track === 1 && p.key) {
      finishCluster();
      start = p.ms;
    }
    const delta = p.ms - start;
    blocks.push(element(0xa3, Uint8Array.of(128 + p.track, delta >> 8, delta, p.key ? 128 : 0), p.bytes));
  }
  finishCluster();
  return new Blob([header, element(0x18538067, ...segment, element(0x1c53bb6b, ...cues))], { type: 'video/webm' });
}

async function encodeMix(
  shots: Shot[], track: Soundtrack | null, total: number, controller: AbortController, packets: Packet[],
) {
  // Decoding reads the whole file, even for a one-frame trim. Count
  // split clips once and guard both compressed and decoded allocations.
  const inputs = new Map<File, number>();
  for (const s of shots)
    if (typeof s.source !== 'number' && audible(s)) inputs.set(s.source, s.duration);
  if (track && !track.mute && track.gain) inputs.set(track.source, track.duration);
  if (!inputs.size) return;
  const { signal } = controller;
  const clips = new Map<File, AudioBuffer | null>();
  let needsAudio = Boolean(track && !track.mute && track.gain);
  for (const file of new Set(shots.flatMap(s => typeof s.source !== 'number' && audible(s) ? [s.source] : []))) {
    signal.throwIfAborted();
    if (await containerHasAudio(file) === false) clips.set(file, null);
    else needsAudio = true;
  }
  if (!needsAudio) return;
  const ctx = new OfflineAudioContext(2, Math.ceil(total * 48000), 48000);
  let offset = 0;
  let hasAudio = false;
  let seconds = 0, bytes = 0;
  const reserve = (file: File, duration: number) => {
    seconds += duration;
    bytes += file.size;
    if (!(seconds <= 300 && bytes <= 128 * 1024 * 1024))
      throw new Error('Audio sources exceed 5 minutes or 128 MB before trimming. Use Render sequence.');
  };
  for (const s of shots) {
    signal.throwIfAborted();
    if (typeof s.source !== 'number' && audible(s)) {
      let audio = clips.get(s.source);
      if (audio === undefined) {
        const containsAudio = await containerHasAudio(s.source);
        if (containsAudio === false) audio = null;
        else {
          reserve(s.source, inputs.get(s.source)!);
          try {
            // Keep imported movie audio local to this render. The soundtrack
            // cache otherwise retains full decoded video audio across renders.
            audio = await ctx.decodeAudioData(await s.source.arrayBuffer());
          } catch {
            // An unsupported audio codec must fail safely instead of silently
            // changing the movie. Only parsed containers can prove no audio.
            throw new Error('Cannot read audio from ' + s.name + '. Mute this clip or use Render sequence.');
          }
        }
        clips.set(s.source, audio);
      }
      if (audio) {
        const source = ctx.createBufferSource();
        source.buffer = audio;
        const gain = ctx.createGain();
        if (s.volume?.length || s.fadeIn || s.fadeOut) {
          // Hundredths of a second, the same curve the monitor reads frame by frame.
          const steps = Math.max(2, Math.ceil(length(s) * 100) + 1);
          gain.gain.setValueCurveAtTime(
            Float32Array.from({ length: steps }, (_, i) => clipGain(s, s.start + length(s) * i / (steps - 1))),
            offset, length(s));
        } else gain.gain.value = s.gain;
        source.connect(gain).connect(ctx.destination);
        source.start(offset, s.start, length(s));
        hasAudio = true;
      }
    }
    offset += length(s);
  }
  if (track && !track.mute && track.gain) {
    reserve(track.source, track.duration);
    soundtrackPlayer(ctx, ctx.destination, track, await decodeTrack(track.source), total).sync(0);
    hasAudio = true;
  }
  if (!hasAudio) return;
  if (typeof AudioEncoder === 'undefined') throw new Error('Offline audio unavailable. Use Render sequence.');
  signal.throwIfAborted();
  const mix = await ctx.startRendering();
  let opus: Uint8Array<ArrayBuffer> | undefined;
  let encoded = 0;
  const encoder = new AudioEncoder({
    error: e => controller.abort(e),
    output(chunk, meta) {
      const header = meta?.decoderConfig?.description;
      if (header) opus = new Uint8Array(ArrayBuffer.isView(header)
        ? new Uint8Array(header.buffer, header.byteOffset, header.byteLength) : new Uint8Array(header));
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      packets.push({ track: 2, bytes, ms: Math.max(0, Math.round(chunk.timestamp / 1000)), key: true });
      encoded++;
    },
  });
  try {
    encoder.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 2, bitrate: 128000 });
    for (let i = 0; i < mix.length; i += 960) {
      signal.throwIfAborted();
      const data = new Float32Array(1920);
      for (let side = 0; side < 2; side++)
        data.set(mix.getChannelData(side).subarray(i, i + 960), side * 960);
      const audio = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfChannels: 2,
        numberOfFrames: 960, timestamp: Math.round(i * 1e6 / 48000), data });
      try { encoder.encode(audio); } finally { audio.close(); }
      while (encoder.encodeQueueSize > 48) {
        signal.throwIfAborted();
        await new Promise(resolve => setTimeout(resolve, 0));
      }
    }
    await encoder.flush();
    if (!opus || opus.length < 19 || !encoded) throw new Error('Offline audio encoding failed. Use Render sequence.');
    return opus;
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}

type Ebml = { id: number; data: number; size?: number };

function ebml(bytes: Uint8Array, offset: number): Ebml | undefined {
  const width = (first: number) => {
    for (let n = 1; n <= 8; n++) if (first & (0x100 >> n)) return n;
    return 0;
  };
  if (offset >= bytes.length) return;
  const idWidth = width(bytes[offset]!);
  if (!idWidth || idWidth > 4 || offset + idWidth >= bytes.length) return;
  let id = 0;
  for (let i = 0; i < idWidth; i++) id = id * 256 + bytes[offset + i]!;
  const sizeAt = offset + idWidth;
  const sizeWidth = width(bytes[sizeAt]!);
  if (!sizeWidth || sizeAt + sizeWidth > bytes.length) return;
  let size = BigInt(bytes[sizeAt]! & (0xff >> sizeWidth));
  for (let i = 1; i < sizeWidth; i++) size = size * 256n + BigInt(bytes[sizeAt + i]!);
  const unknown = size === (1n << BigInt(7 * sizeWidth)) - 1n;
  if (!unknown && size > BigInt(Number.MAX_SAFE_INTEGER)) return;
  return unknown ? { id, data: sizeAt + sizeWidth } : { id, data: sizeAt + sizeWidth, size: Number(size) };
}

async function fileEbml(file: File, offset: number) {
  const bytes = new Uint8Array(await file.slice(offset, Math.min(file.size, offset + 16)).arrayBuffer());
  const entry = ebml(bytes, 0);
  return entry && { ...entry, data: offset + entry.data };
}

function webmTracks(bytes: Uint8Array): boolean | undefined {
  let cursor = 0, video = false, entries = 0;
  while (cursor < bytes.length) {
    const track = ebml(bytes, cursor);
    if (!track?.size || track.data + track.size > bytes.length) return;
    if (track.id === 0xae) {
      entries++;
      const end = track.data + track.size;
      let childAt = track.data, types = 0, value = 0;
      while (childAt < end) {
        const child = ebml(bytes, childAt);
        if (!child?.size || child.data + child.size > end) return;
        if (child.id === 0x83 && child.size <= 8) {
          types++;
          let type = 0;
          for (let i = 0; i < child.size; i++) type = type * 256 + bytes[child.data + i]!;
          value = type;
        }
        childAt = child.data + child.size;
      }
      if (types !== 1) return;
      if (value === 2) return true;
      if (value === 1) video = true;
    }
    cursor = track.data + track.size;
  }
  return entries && video ? false : undefined;
}

async function webmHasAudio(file: File): Promise<boolean | undefined> {
  let cursor = 0;
  let segment: Ebml | undefined;
  for (let n = 0; n < 64 && cursor < file.size; n++) {
    const item = await fileEbml(file, cursor);
    if (!item) return;
    if (item.id === 0x18538067) { segment = item; break; }
    if (item.size === undefined) return;
    cursor = item.data + item.size;
  }
  if (!segment) return;
  cursor = segment.data;
  const end = segment.size === undefined ? file.size : Math.min(file.size, segment.data + segment.size);
  for (let n = 0; n < 4096 && cursor < end; n++) {
    const item = await fileEbml(file, cursor);
    if (!item || item.data > end) return;
    if (item.id === 0x1654ae6b) {
      if (item.size === undefined || item.size > 32 * 1024 * 1024 || item.data + item.size > end) return;
      return webmTracks(new Uint8Array(await file.slice(item.data, item.data + item.size).arrayBuffer()));
    }
    if (item.size === undefined || item.data + item.size > end) return;
    cursor = item.data + item.size;
  }
  return undefined;
}

type Mp4 = { type: string; data: number; end: number };

function mp4(bytes: Uint8Array, offset: number, limit = bytes.length): Mp4 | undefined {
  if (offset + 8 > limit) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset + offset, Math.min(16, limit - offset));
  let size = view.getUint32(0), header = 8;
  const type = String.fromCharCode(...bytes.slice(offset + 4, offset + 8));
  if (size === 1) {
    if (offset + 16 > limit) return;
    const large = view.getBigUint64(8);
    if (large > BigInt(Number.MAX_SAFE_INTEGER)) return;
    size = Number(large);
    header = 16;
  } else if (size === 0) size = limit - offset;
  if (size < header || offset + size > limit) return;
  return { type, data: offset + header, end: offset + size };
}

function mp4Children(bytes: Uint8Array, start: number, end: number) {
  const children: Mp4[] = [];
  let cursor = start;
  while (cursor < end) {
    const child = mp4(bytes, cursor, end);
    if (!child) return;
    children.push(child);
    cursor = child.end;
  }
  return children;
}

function mp4Tracks(bytes: Uint8Array): boolean | undefined {
  const root = mp4(bytes, 0);
  if (!root || root.type !== 'moov' || root.end !== bytes.length) return;
  const top = mp4Children(bytes, root.data, root.end);
  if (!top) return;
  let tracks = 0, video = false;
  for (const trak of top.filter(box => box.type === 'trak')) {
    tracks++;
    const track = mp4Children(bytes, trak.data, trak.end);
    if (!track) return;
    const media = track.filter(box => box.type === 'mdia');
    if (media.length !== 1) return;
    const children = mp4Children(bytes, media[0]!.data, media[0]!.end);
    if (!children) return;
    const handlers = children.filter(box => box.type === 'hdlr');
    if (handlers.length !== 1 || handlers[0]!.data + 12 > handlers[0]!.end) return;
    const at = handlers[0]!.data + 8;
    const handler = String.fromCharCode(...bytes.slice(at, at + 4));
    if (handler === 'soun') return true;
    if (handler === 'vide') video = true;
  }
  return tracks && video ? false : undefined;
}

// Read only container metadata. Unknown or malformed containers fail closed;
// they never become silent merely because the Web Audio decoder rejected them.
async function containerHasAudio(file: File): Promise<boolean | undefined> {
  const kind = (file.type + ' ' + file.name).toLowerCase();
  if (/webm|matroska|\.mkv\b/.test(kind)) return webmHasAudio(file);
  if (!/mp4|quicktime|m4v|mov/.test(kind)) return undefined;
  let offset = 0;
  for (let boxes = 0; boxes < 4096 && offset + 8 <= file.size; boxes++) {
    const header = new Uint8Array(await file.slice(offset, Math.min(file.size, offset + 16)).arrayBuffer());
    const view = new DataView(header.buffer, header.byteOffset, header.byteLength);
    let size = view.getUint32(0);
    const type = String.fromCharCode(...header.slice(4, 8));
    let headerSize = 8;
    if (size === 1) {
      if (header.length < 16) return undefined;
      const large = view.getBigUint64(8);
      if (large > BigInt(Number.MAX_SAFE_INTEGER)) return undefined;
      size = Number(large);
      headerSize = 16;
    } else if (size === 0) size = file.size - offset;
    if (size < headerSize || offset + size > file.size) return undefined;
    if (type === 'moov') {
      if (size > 32 * 1024 * 1024) return undefined;
      const metadata = new Uint8Array(await file.slice(offset, offset + size).arrayBuffer());
      return mp4Tracks(metadata);
    }
    offset += size;
  }
  return undefined;
}

function decodeFrame(video: HTMLVideoElement, signal: AbortSignal, load: () => void) {
  return new Promise<void>((resolve, reject) => {
    const finish = (error?: unknown) => {
      clearTimeout(timer);
      signal.removeEventListener('abort', cancel);
      video.onloadeddata = video.onseeked = video.onerror = null;
      if (error) reject(error);
      else resolve();
    };
    const cancel = () => finish(signal.reason);
    const fail = () => finish(new Error('Cannot decode this frame. Try Render sequence.'));
    const timer = setTimeout(fail, 15000);
    signal.addEventListener('abort', cancel, { once: true });
    video.onerror = fail;
    video.onloadeddata = video.onseeked = () => finish();
    load();
  });
}

export async function offlineMovie(
  project: Project, controller: AbortController, progress: (n: number) => void, side: 720 | 1080,
) {
  const { signal } = controller;
  const { soundtrack } = project;
  const shots = visible(project.shots);
  const captions = burned(project);
  const total = duration(shots);
  const frames = Math.ceil(total * REEL_FPS - 1e-8);
  if (!(frames > 0 && frames <= 9000 && shots.every(s => length(s) > 0))) throw new Error('Offline render supports up to 5 minutes. Try Render sequence.');
  const canvas = document.createElement('canvas');
  Object.assign(canvas, frameSize(project.aspect, side));
  const c = canvas.getContext('2d')!;
  if (!('filter' in c) && shots.some(s => grade(s) !== grade()))
    throw new Error('This browser cannot export color adjustments.');
  const config: VideoEncoderConfig = { codec: 'vp8', width: canvas.width, height: canvas.height,
    bitrate: side === 1080 ? 10_000_000 : 5_000_000, framerate: REEL_FPS, hardwareAcceleration: 'prefer-software' };
  if (!(await VideoEncoder.isConfigSupported(config)).supported)
    throw new Error('Offline VP8 unavailable. Use Render sequence.');
  const packets: Packet[] = [];
  const opus = await encodeMix(shots, soundtrack, total, controller, packets);
  let size = 0, count = 0;
  let color: VideoColorSpaceInit | undefined;
  const encoder = new VideoEncoder({
    error: e => controller.abort(e),
    output(chunk, meta) {
      color ??= meta?.decoderConfig?.colorSpace;
      size += chunk.byteLength;
      if (size > 256 * 1024 * 1024) {
        controller.abort(new Error('Offline video exceeded 256 MB. Use Render sequence.'));
        return;
      }
      const bytes = new Uint8Array(chunk.byteLength);
      chunk.copyTo(bytes);
      packets.push({ track: 1, ms: Math.round(chunk.timestamp / 1000), key: chunk.type === 'key', bytes });
      count++;
    },
  });
  try {
    encoder.configure(config);
    let offset = 0, i = 0;
    const stamp = (index: number) => Math.round(index * 1e6 / REEL_FPS);
    for (const s of shots) {
      signal.throwIfAborted();
      const v = typeof s.source === 'number' ? undefined : document.createElement('video');
      const end = offset + length(s);
      try {
        if (v) {
          await decodeFrame(v, signal, () => { v.src = URL.createObjectURL(s.source as File); });
          checkCutEnd(s, v.duration);
        }
        // Round the cumulative boundary, never individual shot durations.
        for (; i < Math.ceil(end * REEL_FPS - 1e-8); i++) {
          signal.throwIfAborted();
          const t = s.start + Math.max(0, i / REEL_FPS - offset);
          if (v) {
            await decodeFrame(v, signal, () => { v.currentTime = t; });
            checkCutEnd(s, v.duration);
            // Sources with unknown duration can clamp a seek to EOF.
            if (v.currentTime + 1 / REEL_FPS < t) throw shortSource(s);
          }
          paint(c, s, t, v, captions && { ...captions, at: i / REEL_FPS });
          const frame = new VideoFrame(canvas, { timestamp: stamp(i), duration: stamp(i + 1) - stamp(i) });
          try { encoder.encode(frame, { keyFrame: i % REEL_FPS === 0 }); } finally { frame.close(); }
          if (i % 10 === 9) await encoder.flush();
          progress(Math.floor(i * 100 / frames));
        }
      } finally {
        if (v) {
          URL.revokeObjectURL(v.src);
          v.removeAttribute('src');
          v.load();
        }
      }
      offset = end;
    }
    await encoder.flush();
    signal.throwIfAborted();
    if (count !== frames) throw new Error('Incomplete video. Try Render sequence.');
    download(webm(canvas.width, canvas.height, frames, packets, color, opus), 'Splice.webm');
  } finally {
    if (encoder.state !== 'closed') encoder.close();
  }
}
