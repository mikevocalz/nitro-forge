import { drawMotion } from './splice-motion';
import { landscape } from './splice-monitor.web';
import { decodeTrack, soundtrackPlayer } from './splice-audio.web';
import { grade, length, type Shot, type Soundtrack } from './splice-project';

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
export function paint(c: CanvasRenderingContext2D, s: Shot, time: number, v?: HTMLVideoElement) {
  const { width, height } = c.canvas;
  c.fillStyle = 'black';
  c.fillRect(0, 0, width, height);
  c.save();
  const adjusted = grade(s) !== grade();
  c.filter = adjusted ? grade(s) : 'none';
  if (v) {
    const scale = Math.min(width / v.videoWidth, height / v.videoHeight);
    const w = v.videoWidth * scale,
      h = v.videoHeight * scale;
    c.drawImage(v, (width - w) / 2, (height - h) / 2, w, h);
  } else if (typeof s.source === 'number') {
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
      c.drawImage(plate, 0, 0, width, height);
    } else {
      c.scale(width / 1280, height / 720);
      landscape(c, s.source, time);
    }
  }
  c.restore();
  drawMotion(c, s, time);
}

export function download(blob: Blob, filename: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

export async function movie(
  shots: Shot[],
  controller: AbortController,
  progress: (n: number) => void,
  soundtrack: Soundtrack | null,
  height: 720 | 1080 = 720,
) {
  const { signal } = controller;
  const mimeType = movieFormat();
  if (!mimeType)
    throw new Error('Movie export needs a browser with MediaRecorder, Web Audio and canvas capture.');
  const frame = document.createElement('canvas');
  frame.width = height * 16 / 9;
  frame.height = height;
  const c = frame.getContext('2d')!;
  if (!('filter' in c) && shots.some((s) => grade(s) !== grade()))
    throw new Error(
      'This browser cannot export color adjustments. Reset the grade or try Chrome.',
    );
  const stream = frame.captureStream(30);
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
    const total = shots.reduce((n, s) => n + length(s), 0);
    const media = shots.some((s) => typeof s.source !== 'number');
    if (media || soundtrack) {
      audio = new AudioContext();
      await Promise.race([audio.resume(), abort]);
    }
    const mix = audio?.createMediaStreamDestination();
    mix?.stream.getAudioTracks().forEach((t) => stream.addTrack(t));
    const videos = await Promise.race([
      Promise.all(
        shots.map(async (s) => {
          if (typeof s.source === 'number') return;
          const v = document.createElement('video');
          v.playsInline = true;
          v.preload = 'auto';
          clips.push(v);
          const gain = audio!.createGain();
          gain.gain.value = s.gain;
          audio!.createMediaElementSource(v).connect(gain).connect(mix!);
          await new Promise<void>((resolve, reject) => {
            v.onerror = () => reject(new Error('Cannot decode ' + s.name));
            v.onloadedmetadata = () => {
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
    const writer = (recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: height === 1080 ? 10_000_000 : 5_000_000 }));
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
              if (t >= s.end || v?.ended) {
                v?.pause();
                resolve();
                return;
              }
              music?.sync(offset + t - s.start);
              paint(c, s, t, v);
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
