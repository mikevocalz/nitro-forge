import { decodedPeaks } from './cadence-peaks.web';
import { AudioClipWaveform } from '@nitro-forge/editor-controls/timeline/AudioClipWaveform';
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import type { Soundtrack } from './splice-project';

const buffers = new WeakMap<File, Promise<AudioBuffer>>();
export function decodeTrack(file: File) {
  let decoded = buffers.get(file);
  if (!decoded) {
    decoded = file
      .arrayBuffer()
      .then((bytes) => new OfflineAudioContext(2, 1, 48000).decodeAudioData(bytes))
      .then((buffer) => {
        if (buffer.duration < 0.05) throw new Error('Empty audio');
        return buffer;
      })
      .catch(() => {
        buffers.delete(file);
        throw new Error('Could not decode ' + file.name + '. Choose a supported audio file.');
      });
    buffers.set(file, decoded);
  }
  return decoded;
}

// Schedule against the actual source clock. A stalled video or a dropped sequence of
// frames triggers a resync. Trimmed clips never retain fades beyond their ends.
export function soundtrackPlayer(
  ctx: BaseAudioContext,
  output: AudioNode,
  track: Soundtrack,
  buffer: AudioBuffer,
  total: number,
) {
  let playing: AudioBufferSourceNode | undefined;
  let origin = 0;
  const span = Math.min(total - track.offset, track.end - track.start);
  const fade = Math.min(span / 2, track.fade);
  function stop() {
    playing?.stop();
    playing?.disconnect();
    playing = undefined;
  }
  function sync(time: number) {
    const elapsed = time - track.offset;
    if (span <= 0 || elapsed >= span || track.mute) {
      stop();
      return;
    }
    const now = ctx.currentTime;
    if (playing && Math.abs(now - origin - elapsed) < 0.12) return;
    stop();
    origin = now - elapsed;
    const source = (playing = ctx.createBufferSource());
    source.buffer = buffer;
    const gain = ctx.createGain();
    source.connect(gain).connect(output);
    const at = Math.max(origin, now);
    const phase = Math.max(0, elapsed);
    gain.gain.setValueAtTime(
      track.gain * (fade ? Math.min(1, phase / fade, (span - phase) / fade) : 1),
      at,
    );
    if (fade > 0) {
      if (phase < fade) gain.gain.linearRampToValueAtTime(track.gain, origin + fade);
      if (phase < span - fade) gain.gain.setValueAtTime(track.gain, origin + span - fade);
      gain.gain.linearRampToValueAtTime(0, origin + span);
    }
    source.start(at, track.start + phase, span - phase);
  }
  return { sync, stop };
}

export function useSoundtrack(
  track: Soundtrack | null,
  time: number,
  total: number,
  playing: boolean,
  onError: (message: string) => void,
) {
  const [decoded, save] = useState<{ file: File; buffer: AudioBuffer }>();
  const buffer = decoded?.file === track?.source ? decoded?.buffer : undefined;
  const clock = useRef<ReturnType<typeof soundtrackPlayer> | null>(null);
  useEffect(() => {
    const file = track?.source;
    let live = true;
    save(undefined);
    if (file)
      decodeTrack(file)
        .then((buffer) => {
          if (live) save({ file, buffer });
        })
        .catch((e) => {
          if (live) onError(e.message);
        });
    return () => {
      live = false;
    };
  }, [track?.source, onError]);
  useEffect(() => {
    if (!track || !playing || !buffer || track.mute) return;
    const ctx = new AudioContext();
    clock.current = soundtrackPlayer(ctx, ctx.destination, track, buffer, total);
    void ctx.resume().catch(() => onError('Could not play soundtrack. Check browser audio permissions.'));
    return () => {
      clock.current?.stop();
      clock.current = null;
      void ctx.close();
    };
  }, [track, buffer, total, playing, onError]);
  useEffect(() => {
    clock.current?.sync(time);
  }, [time, buffer, playing, track, total]);
  return buffer;
}

export function Lane({
  track,
  total,
  buffer,
  open,
}: {
  track: Soundtrack;
  total: number;
  buffer: AudioBuffer | undefined;
  open: () => void;
}) {
  const span = Math.min(total - track.offset, track.end - track.start);
  const loadPeaks = useMemo(() => (buffer ? decodedPeaks(buffer) : undefined), [buffer]);
  const range = {
    start: track.start / track.duration,
    end: Math.min(1, (track.start + span) / track.duration),
  };
  if (span <= 0) return null;
  return (
    <div
      className="sp-lane"
      style={{
        marginLeft: (track.offset / total) * 100 + '%',
        width: (span / total) * 100 + '%',
        opacity: track.mute ? 0.5 : 1,
      }}
    >
      {loadPeaks && range.end > range.start && (
        <AudioClipWaveform
          scope="splice-soundtrack"
          sourceId={track.source.name.slice(0, 400).trim() || 'soundtrack'}
          sourceRevision={Math.max(0, Math.floor(track.source.lastModified))}
          range={range}
          height={44}
          columns={128}
          loadPeaks={loadPeaks}
          unstyled
        />
      )}
      <Button label="Edit soundtrack" className="sp-edit-track" onPress={open}>
        <span>
          {track.mute ? 'Muted · ' : ''}
          {track.source.name}
        </span>
      </Button>
    </div>
  );
}

export function Mix({
  track,
  total,
  edit,
  replace,
  children,
}: {
  track: Soundtrack;
  total: number;
  edit: (value: Soundtrack | null) => void;
  replace: () => void;
  children?: ReactNode;
}) {
  return (
    <>
      <h3>{track.source.name}</h3>
      <div className="nf-group">
        <Button
          label="Mute soundtrack"
          pressed={track.mute}
          onPress={() => edit({ ...track, mute: !track.mute })}
        >
          Mute
        </Button>
        <Button label="Replace soundtrack" onPress={replace}>
          Replace
        </Button>
        <Button label="Delete soundtrack" onPress={() => edit(null)} icon="close" />
      </div>
      {track.offset >= total && <p>Move the soundtrack inside the sequence to hear it.</p>}
      {(
        [
          ['offset', 'Offset', 0, Math.max(track.offset, total - 0.05)],
          ['start', 'Audio in', 0, track.end - 0.05],
          ['end', 'Audio out', track.start + 0.05, track.duration],
          ['gain', 'Gain', 0, 1.5],
          [
            'fade',
            'Fade in and out',
            0,
            Math.max(0, Math.min(track.end - track.start, total - track.offset) / 2),
          ],
        ] as const
      ).map(([key, name, min, max]) => (
        <label key={key}>
          {name}
          <output>
            {key === 'gain'
              ? Math.round(track.gain * 100) + '%'
              : Math.min(track[key], max).toFixed(2) + ' s'}
          </output>
          <input
            aria-label={name}
            type="range"
            min={min}
            max={max}
            step=".01"
            value={Math.min(track[key], max)}
            onChange={(e) => edit({ ...track, [key]: Number(e.currentTarget.value) })}
          />
        </label>
      ))}
      {children}
    </>
  );
}
