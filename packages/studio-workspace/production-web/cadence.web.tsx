import { AudioClipWaveform } from '@nitro-forge/editor-controls/timeline/AudioClipWaveform';
import { decodedPeaks } from './cadence-peaks.web';
import { memo, useCallback, useId, useMemo, useLayoutEffect, useEffect, useRef, useState } from 'react';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import { isTablet, useTablet } from '../src/tablet';
import { BrandLockup } from './mark.web';
import { LandscapeGate } from './landscape.web';
import { useSaveText } from '../src/save-status';
import { useStudioBrand } from '../src/brand-context';
import { useRecording } from './cadence-record.web';
import { MixRange, PianoRoll } from './cadence-roll.web';
import { MidiError, pianoNotes, renderNotes } from './cadence-midi.web';
import {
  projectBpm as defaultTempo,
  retime,
  bounce,
  mix, MixConflict, renderMix, exportStems, busNames, type Bus, type WavChannels,
  openSession,
  session,
  track,
  type Track,
} from './cadence-audio.web';
import { chainShape, loudness, tail, type AutoParam, type Master } from './cadence-fx';
import { MasterPanel, Meter, SoundPanel, type Reading } from './cadence-sound.web';
import { AutoLane, useMeters } from './cadence-lane.web';
import { prepare } from './cadence-compressor.web';
import { readTempo } from './cadence-tempo.web';
import { cadenceCss } from './cadence-style.web';
import { cadenceShortcut } from '../src/production-shortcuts';

const ClipPeaks = memo(function ClipPeaks({ audio }: { audio: AudioBuffer }) {
  const sourceId = useId();
  const frame = useRef<HTMLDivElement>(null);
  const [size, measure] = useState({ height: 44, columns: 96 });
  const loadPeaks = useMemo(() => decodedPeaks(audio), [audio]);
  useLayoutEffect(() => {
    const host = frame.current;
    if (!host || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(([entry]) => {
      if (!entry) return;
      const height = Math.min(8192, Math.max(44, Math.floor(entry.contentRect.height)));
      const columns = Math.min(384, Math.max(1, Math.floor(entry.contentRect.width / 3)));
      measure((old) => (old.height === height && old.columns === columns ? old : { height, columns }));
    });
    observer.observe(host);
    return () => observer.disconnect();
  }, []);
  const lanes = Math.ceil(size.columns / 128);
  return (
    <div className="cd-peaks" ref={frame}>
      {/* A waveform lane holds 128 columns; longer clips are drawn as adjoining lanes. */}
      {Array.from({ length: lanes }, (_, i) => (
        <AudioClipWaveform
          key={i}
          unstyled
          sourceId={sourceId}
          sourceRevision={0}
          loadPeaks={loadPeaks}
          range={{ start: i / lanes, end: (i + 1) / lanes }}
          height={size.height}
          columns={Math.ceil(size.columns / lanes)}
        />
      ))}
    </div>
  );
});

type Selection = { track: number; note: number; roll: boolean };
type Snapshot = { tracks: Track[]; selection?: Selection };

export function Cadence({
  onExit,
  exitLabel,
  active = true,
}: {
  onExit: () => void;
  exitLabel: string;
  active?: boolean;
}) {
  const [tracks, setTracks] = useState<Track[]>([]);
  const [history, setHistory] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [selected, selectTrack] = useState(0);
  const [note, selectNote] = useState(0);
  function select(index: number) {
    if (index !== selected) selectNote(0);
    selectTrack(index);
  }
  const tablet = useTablet();
  const brandName = useStudioBrand('cadence').name;
  const [dock, setDock] = useState<'mixer' | 'sound' | 'master' | undefined>(() => (isTablet() ? undefined : 'mixer'));
  const [lane, setLane] = useState<AutoParam>();
  const [reading, setReading] = useState<Reading>();
  const [measuring, setMeasuring] = useState(false);
  const [includeMaster, setIncludeMaster] = useState(false);
  const [wavChannels, setWavChannels] = useState<WavChannels>('stereo');
  const [zoom, setZoom] = useState(1);
  const [playing, play] = useState(false);
  const [loop, setLoop] = useState(false);
  const [countIn, setCountIn] = useState(0);
  const [counting, setCounting] = useState(0);
  const [pos, setPos] = useState(0);
  const [status, setStatus] = useState('Opening…');
  const [saveAttempt, setSaveAttempt] = useState(0);
  const saveText = useSaveText(status);
  const [conflict, setConflict] = useState(false);
  const [error, setError] = useState('');
  const [working, setBusy] = useState(false);
  const storage = useRef<Awaited<ReturnType<typeof openSession>> | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const audio = useRef<AudioContext | null>(null);
  // Counts starts and stops, so a start still loading its compressor can be called off.
  const starts = useRef(0);
  const run = useRef<ReturnType<typeof mix> | null>(null);
  const countTimers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const root = useRef<HTMLDivElement>(null);
  const [roll, showRoll] = useState(false);
  useMeters(root, run, playing && !counting, selected);
  const current = tracks[selected];
  const projectBpm = tracks[0]?.bpm ?? defaultTempo;
  const beat = 60 / projectBpm;
  const latest = useRef(tracks);
  useLayoutEffect(() => {
    latest.current = tracks;
  }, [tracks]);
  const mic = useRecording(
    active,
    async (blob) => {
      const decoded = await getAudio().decodeAudioData(await blob.arrayBuffer());
      const list = latest.current;
      const names = new Set(list.map((t) => t.name));
      let number = list.length + 1;
      while (names.has('Take ' + number)) number++;
      const take = track('Take ' + number, decoded, list.length, Math.round(pos / beat));
      replace([...list, { ...take, bpm: projectBpm, master: list[0]?.master, output: list[selected]?.output }]);
      select(list.length);
    },
    setError,
  );
  const busy = working || mic.phase !== 'idle';
  function tempo(value: number) {
    if (value === projectBpm || busy) return;
    if (!Number.isInteger(value) || value < 40 || value > 240) {
      setError('Enter a tempo between 40 and 240 BPM.');
      return;
    }
    try {
      replace(retime(tracks, value), false);
      setError('');
    } catch {
      setError('Cannot render this mix at the requested tempo. Check MIDI duration.');
    }
  }
  const end = Math.max(beat, ...tracks.map((t) => t.start * beat + t.audio.duration));
  const bars = Math.ceil(end / (beat * 4) - 0.0001);
  const duration = bars * beat * 4;

  useEffect(() => {
    let dead = false;
    void (async () => {
      try {
        const db = await openSession();
        if (dead) {
          db.close();
          return;
        }
        storage.current = db;
        const saved = await db.read();
        if (!dead) {
          setTracks(saved?.length ? saved : session());
          setStatus(saved?.length ? 'Saved locally' : 'Ready');
        }
      } catch {
        if (!dead) {
          storage.current?.close();
          storage.current = null;
          setTracks(session());
          setStatus('Storage unavailable');
        }
      }
    })();
    return () => {
      dead = true;
      countTimers.current.forEach(clearTimeout);
      countTimers.current = [];
      storage.current?.close();
      storage.current = null;
      void audio.current?.close();
    };
  }, []);

  useLayoutEffect(() => {
    // Hydrating an existing session (including a pre-revision mix) is read-only.
    if ((!history.length && !future.length) || !storage.current || conflict) return;
    let active = true;
    setStatus('Saving…');
    const timer = setTimeout(() => {
      storage.current?.save(tracks).then(
        () => {
          if (active) setStatus('Saved locally');
        },
        (cause) => {
          if (!active) return;
          if (cause instanceof MixConflict) {
            setStatus('Unsaved');
            setConflict(true);
          } else setStatus('Save failed');
        },
      );
    }, 240);
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [tracks, history, future, conflict, saveAttempt]);

  const dirty = mic.phase !== 'idle' || (status !== 'Saved locally' && status !== 'Ready' && tracks.length > 0);
  useEffect(() => {
    if (!dirty) return;
    function warn(e: BeforeUnloadEvent) {
      e.preventDefault();
      e.returnValue = true;
    }
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const getAudio = useCallback(() => (audio.current ??= new AudioContext()), []);
  function clearCountIn() {
    countTimers.current.forEach(clearTimeout);
    countTimers.current = [];
    setCounting(0);
  }
  function stop() {
    clearCountIn();
    starts.current++;
    run.current?.stop();
    run.current = null;
    play(false);
  }
  useEffect(() => {
    if (!active) stop();
  }, [active]);
  function begin(from: number, list = tracks) {
    try {
      const ctx = getAudio();
      void ctx.resume().catch(() => {
        stop();
        setError('Playback unavailable');
      });
      const turn = ++starts.current;
      run.current?.stop();
      run.current = null;
      play(true);
      void prepare(ctx).then(() => {
        if (turn !== starts.current) return;
        run.current = mix(ctx, list, from);
        run.current.anchor -= from;
      }).catch(() => {
        stop();
        setError('Playback unavailable');
      });
    } catch {
      stop();
      setError('Playback unavailable');
    }
  }
  function start(from: number, leadIn = false) {
    clearCountIn();
    if (!leadIn || !countIn) {
      begin(from);
      return;
    }
    try {
      const ctx = getAudio();
      void ctx.resume().catch(() => {
        stop();
        setError('Playback unavailable');
      });
      run.current?.stop();
      run.current = null;
      const clicks = countIn * 4;
      setCounting(clicks);
      play(true);
      for (let i = 0; i < clicks; i++) {
        countTimers.current.push(setTimeout(() => {
          const oscillator = ctx.createOscillator();
          const gain = ctx.createGain();
          oscillator.frequency.value = i % 4 ? 880 : 1320;
          gain.gain.setValueAtTime(0.12, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.045);
          oscillator.connect(gain).connect(ctx.destination);
          oscillator.start();
          oscillator.stop(ctx.currentTime + 0.05);
          setCounting(clicks - i);
        }, Math.round(i * beat * 1000)));
      }
      countTimers.current.push(setTimeout(() => {
        countTimers.current = [];
        setCounting(0);
        begin(from);
      }, Math.round(clicks * beat * 1000)));
    } catch {
      stop();
      setError('Playback unavailable');
    }
  }
  function seek(to: number) {
    setPos(to);
    if (playing) start(to);
  }
  function toggle() {
    if (playing) stop();
    else start(pos >= duration ? 0 : pos, true);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (e.defaultPrevented || e.isComposing || e.altKey) return;
      if (e.target instanceof HTMLElement &&
        (e.target.isContentEditable || e.target.closest('textarea, select, input:not([type=range])'))) return;
      const shortcut = cadenceShortcut(e);
      if (shortcut === 'undo' || shortcut === 'redo') {
        e.preventDefault();
        restore(shortcut === 'redo');
      } else if (shortcut === 'toggle' && (e.target === document.body || e.target instanceof HTMLDivElement)) {
        e.preventDefault();
        toggle();
      }
    }
    if (active && current) window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(() => {
      if (!run.current || !audio.current) return;
      const at = audio.current.currentTime - run.current.anchor;
      if (at >= duration) {
        setPos(0);
        if (loop) start(0);
        else stop();
      } else setPos(at);
    }, 32);
    return () => clearInterval(timer);
  }, [playing, duration, tracks, loop]);

  function snapshot(restoreSelection: boolean): Snapshot {
    const tracks = latest.current;
    return restoreSelection ? { tracks, selection: { track: selected, note, roll } } : { tracks };
  }
  function restore(redo: boolean) {
    const entry = (redo ? future : history)[0];
    if (busy || !entry) return;
    stop();
    setPos(0);
    if (redo) {
      setHistory([snapshot(!!entry.selection), ...history]);
      setFuture(future.slice(1));
    } else {
      setFuture([snapshot(!!entry.selection), ...future]);
      setHistory(history.slice(1));
    }
    setTracks(entry.tracks);
    // Mixer settings leave the current inspector open. Structural and MIDI
    // edits restore their selection because a track or note may have moved.
    if (entry.selection) {
      selectTrack(entry.selection.track);
      selectNote(entry.selection.note);
      showRoll(entry.selection.roll);
    }
  }
  function edit(list: Track[], remember = true, restoreSelection = false) {
    if (remember) setHistory([snapshot(restoreSelection), ...history].slice(0, 12));
    if (future.length) setFuture([]);
    const playingAt = run.current && audio.current && chainShape(list) !== chainShape(latest.current)
      ? audio.current.currentTime - run.current.anchor : undefined;
    if (playingAt === undefined) run.current?.update(list);
    else begin(Math.max(0, playingAt), list);
    setReading(undefined);
    setTracks(list);
  }
  function change(i: number, patch: Partial<Track>, remember = true) {
    edit(
      tracks.map((t, j) => (i === j ? { ...t, ...patch } : t)),
      remember,
      patch.notes !== undefined,
    );
  }
  function replace(list: Track[], restoreSelection = true) {
    stop();
    setPos(0);
    select(Math.min(selected, list.length - 1));
    edit(list, true, restoreSelection);
    if (list[selected]?.notes !== tracks[selected]?.notes) {
      selectNote(0);
    }
  }
  async function add(file: File) {
    if (busy) return;
    setError('');
    setBusy(true);
    try {
      if (file.size > 32 * 1024 * 1024) throw Error();
      const bytes = await file.arrayBuffer();
      const data = new Uint8Array(bytes);
      const midi = /\.midi?$/i.test(file.name) || String.fromCharCode(...data.subarray(0, 4)) === 'MThd';
      const notes = midi ? pianoNotes(data, projectBpm) : undefined;
      const buffer = notes ? renderNotes(notes, projectBpm) : await getAudio().decodeAudioData(bytes);
      if (buffer.duration > 300 || buffer.numberOfChannels > 2) throw Error();
      const list = [
        ...latest.current,
        {
          ...track(midi ? file.name + ' · MIDI notes' : file.name, buffer, latest.current.length),
          bpm: projectBpm,
          master: latest.current[0]?.master,
          ...(notes ? { notes } : {}),
        },
      ];
      showRoll(!!notes);
      replace(list);
      select(list.length - 1);
    } catch (cause) {
      setError(
        cause instanceof MidiError
          ? cause.message
          : 'Choose a supported mono or stereo file up to 32 MB and 5 minutes.',
      );
    } finally {
      setBusy(false);
    }
  }

  const buses = new Map<Bus['name'], Bus>();
  for (const t of tracks) if (t.output) buses.set(t.output.name, t.output);
  function downloadStems(grouped: boolean) {
    setBusy(true);
    setError('');
    void exportStems(tracks, end, grouped ? { includeMaster } : undefined)
      .catch(e => setError(e instanceof Error ? e.message : 'Could not export stems.'))
      .finally(() => setBusy(false));
  }
  function route(i: number, value: string) {
    const name = busNames.find((key) => key === value);
    change(i, { output: name ? buses.get(name) ?? { name, level: 100, pan: 0, mute: false } : undefined });
  }
  function changeBus(bus: Bus, patch: Partial<Omit<Bus, 'name'>>, remember = true) {
    const output = { ...bus, ...patch };
    edit(tracks.map((t) => t.output?.name === bus.name ? { ...t, output } : t), remember);
  }
  function fader(t: Track | Bus, k: 'pan' | 'level', i?: number) {
    const v = t[k];
    return (
      <label className={'cd-' + k}>
        {k === 'pan' && <>Pan<output>{!v ? 'C' : (v < 0 ? 'L' : 'R') + Math.abs(v)}</output></>}
        <MixRange
          disabled={busy}
          min={k === 'pan' ? -100 : 0}
          max={100}
          value={v}
          aria-label={t.name + ' ' + k}
          change={(value, remember) => {
            if ('audio' in t) change(i!, { [k]: value }, remember);
            else changeBus(t, { [k]: value }, remember);
          }}
        />
      </label>
    );
  }
  const setMaster = (master: Master | undefined, remember = true) => edit(latest.current.map((t) => ({ ...t, master })), remember);
  async function listen(list: Track[]): Promise<Reading> {
    const channels = await renderMix(list, end);
    let top = 0;
    for (const data of channels) for (const v of data) top = Math.max(top, Math.abs(v));
    return { lufs: loudness(channels, 44100), peakDb: 20 * Math.log10(top) };
  }
  async function measure(match: boolean) {
    setMeasuring(true);
    setBusy(true);
    setError('');
    try {
      let list = latest.current, result = await listen(list);
      // The limiter gives back less than the gain put in, so step towards the target.
      for (let i = 0; match && i < 5 && Number.isFinite(result.lufs) && Math.abs(result.lufs + 14) > 0.15; i++) {
        const master = list[0]!.master!, gainDb = Math.max(-12, Math.min(12, +(master.gainDb - 14 - result.lufs).toFixed(2)));
        if (gainDb === master.gainDb) break;
        list = list.map((t) => ({ ...t, master: { ...master, gainDb } }));
        result = await listen(list);
      }
      if (list !== latest.current) edit(list);
      setReading(result);
    } catch {
      setError('Could not measure this mix.');
    } finally {
      setMeasuring(false);
      setBusy(false);
    }
  }
  const panel = (id: NonNullable<typeof dock>) => ({
    pressed: dock === id && !(current?.notes && roll),
    onPress: () => {
      setDock(dock === id && !(current?.notes && roll) ? undefined : id);
      showRoll(false);
    },
  });
  const leave = () => {
    if (!dirty || confirm('Leave before your mix is saved?')) onExit();
  };
  const transport = (
            <div className="nf-group">
              <Button label="Return to start" onPress={() => seek(0)}>
                <svg viewBox="0 0 20 20">
                  <path d="M3 3h2v14H3zm14 0L6 10l11 7z" />
                </svg>
              </Button>
              <Button label={counting ? 'Cancel count-in' : playing ? 'Pause' : 'Play'} className="cd-play" onPress={toggle}>
                <svg viewBox="0 0 20 20">
                  <path d={playing ? 'M4 3h4v14H4zm8 0h4v14h-4z' : 'M4 2l14 8-14 8z'} />
                </svg>
              </Button>
              <Button
                label={
                  mic.phase === 'recording'
                    ? 'Stop recording'
                    : mic.phase === 'asking'
                      ? 'Cancel microphone'
                      : 'Record microphone'
                }
                disabled={working || mic.phase === 'decoding'}
                className="cd-record"
                pressed={mic.phase === 'recording'}
                onPress={() => {
                  stop();
                  void mic.toggle();
                }}
              >
                <svg viewBox="0 0 20 20" aria-hidden="true">
                  {mic.phase === 'recording' ? (
                    <rect x="4" y="4" width="12" height="12" />
                  ) : (
                    <circle cx="10" cy="10" r="7" />
                  )}
                </svg>
                {mic.phase === 'recording' ? mic.elapsed + 's' : mic.phase === 'asking' ? 'Cancel' : null}
              </Button>
              <Button label="Loop" pressed={loop} onPress={() => setLoop(!loop)}>
                <svg viewBox="0 0 20 20">
                  <path
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.7"
                    d="M2 10V7q0-2 2-2h12m-3-3 3 3-3 3M18 10v3q0 2-2 2H4m3 3-3-3 3-3"
                  />
                </svg>
              </Button>
              <label className="cd-count-in">
                <span>Count-in</span>
                <select aria-label="Count-in bars" value={countIn} disabled={playing || busy}
                  onChange={e => setCountIn(Number(e.currentTarget.value))}>
                  <option value="0">No count-in</option>
                  <option value="1">1 bar in</option>
                  <option value="2">2 bars in</option>
                  <option value="3">3 bars in</option>
                  <option value="4">4 bars in</option>
                </select>
              </label>
            </div>
  );
  const lcd = (
            <div className="cd-lcd">
              {counting > 0 && (
                <span aria-live="polite">
                  {Math.floor((counting - 1) / 4) + 1} · {1 + ((4 - (counting % 4 || 4)) % 4)}
                  <small>Count in</small>
                </span>
              )}
              <span>
                {String(1 + Math.floor(pos / beat / 4)).padStart(2, '0')} · {1 + (Math.floor(pos / beat) % 4)}
                <small>bar · beat</small>
              </span>
              <span>
                <input
                  type="text"
                  role="spinbutton"
                  inputMode="numeric"
                  aria-valuemin={40}
                  aria-valuemax={240}
                  aria-valuenow={projectBpm}
                  key={projectBpm}
                  aria-label="Project tempo"
                  disabled={busy}
                  defaultValue={projectBpm}
                  onKeyDown={(e) => {
                    const input = e.currentTarget;
                    if (e.key === 'Escape') {
                      input.value = String(projectBpm);
                      input.blur();
                    } else if (e.key === 'Enter') input.blur();
                    else if (['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
                      e.preventDefault();
                      const value = readTempo(input.value) || projectBpm;
                      const step = e.key === 'ArrowUp' ? 1 : -1;
                      input.value = String(e.key === 'Home' ? 40 : e.key === 'End' ? 240 :
                        Math.min(240, Math.max(40, value + step)));
                      input.setAttribute('aria-valuenow', input.value);
                    }
                  }}
                  onBlur={(e) => {
                    tempo(readTempo(e.currentTarget.value));
                    e.currentTarget.setAttribute('aria-valuenow', String(projectBpm));
                    e.currentTarget.value = String(projectBpm);
                  }}
                />
                <small>BPM</small>
              </span>
              <span>
                4/4
              </span>
            </div>
  );
  const undoRedo = <>
            <Button
              label="Undo"
              icon="undo"
              disabled={busy || !history.length}
              onPress={() => restore(false)}
            />
            <Button label="Redo" icon="redo" disabled={busy || !future.length} onPress={() => restore(true)} />
  </>;
  const trackTools = current && <>
            <strong>{current.name}</strong>
            {current.notes && (
              <Button label="Piano roll" disabled={busy} pressed={roll} onPress={() => showRoll(!roll)}>
                Piano roll
              </Button>
            )}
            <div className="nf-group">
              <Button
                icon="minus"
                label="Move earlier one beat"
                disabled={busy || current.start === 0}
                onPress={() => {
                  stop();
                  setPos(0);
                  change(selected, { start: current.start - 1 });
                }}
              />
              <span>Beat {1 + current.start}</span>
              <Button
                icon="plus"
                label="Move later one beat"
                disabled={busy || current.start >= 128}
                onPress={() => {
                  stop();
                  change(selected, { start: current.start + 1 });
                }}
              />
            </div>
            <Button
              icon="copy"
              label="Duplicate track"
              disabled={busy}
              onPress={() => {
                replace([...tracks, { ...current, name: current.name + ' copy' }]);
                select(tracks.length);
              }}
            >
              {tablet && 'Duplicate'}
            </Button>
            <Button
              icon="close"
              label="Delete track"
              disabled={busy || tracks.length <= 1}
              onPress={() => replace(tracks.filter((_, i) => selected !== i))}
            >
              Delete
            </Button>
  </>;
  return (
    <div className="nf-desk cd" ref={root}>
      <LandscapeGate name={brandName} onExit={leave} exitLabel={exitLabel} />
      <style>{cadenceCss}</style>
      <header className="nf-head">
        <Button
          icon="chevronLeft"
          label={exitLabel}
          onPress={leave}
        />
        <BrandLockup id="cadence" />
        <div className="nf-title">
          <span className="cd-title">Night transit</span>
          <small role="status">{saveText}</small>
        </div>
        <span className="nf-gap" />
        {tablet && current && <>{transport}{lcd}<span className="nf-gap" /></>}
        {current && undoRedo}
        <label className="cd-wav-channels">
          <span>Channels</span>
          <select aria-label="WAV channels" disabled={!current || busy} value={wavChannels}
            onChange={e => setWavChannels(e.currentTarget.value as WavChannels)}>
            <option value="stereo">Stereo</option>
            <option value="mono">Mono mix</option>
            <option value="left">Left only</option>
            <option value="right">Right only</option>
          </select>
        </label>
        <Button
          icon="export"
          label="Export WAV"
          className="qf-primary"
          disabled={!current || busy}
          onPress={() => {
            setBusy(true);
            setError('');
            void bounce(tracks, end, wavChannels)
              .catch(() => setError('Could not export this mix.'))
              .finally(() => setBusy(false));
          }}
        >
          Export
        </Button>
      </header>
      {conflict && (
        <div role="alert">
          Another tab saved this mix. Your changes are still here. Export WAV before reloading to open the saved mix.
        </div>
      )}
      {status === 'Save failed' && !conflict && (
        <div role="alert">
          Your latest changes are still in this tab.
          <Button label="Retry AutoSave" icon="save" onPress={() => setSaveAttempt(attempt => attempt + 1)}>
            Retry AutoSave
          </Button>
        </div>
      )}
      {error && (
        <div role="alert">
          {error}
          <Button icon="close" label="Dismiss" onPress={() => setError('')} />
        </div>
      )}
      {current && (
        <>
          <div className="nf-tools">
            {!tablet && <>{transport}<span className="nf-gap" />{lcd}<span className="nf-gap" /></>}
            <Button
              label="Mixer"
              {...panel('mixer')}
            >
              <svg viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" strokeWidth="1.5" fill="none">
                <path d="M4 2v5m0 4v7m6-16v10m0 4v2m6-16v3m0 4v9M2 7h4v4H2zm6 5h4v4H8zm6-7h4v4h-4z" />
              </svg>
              Mixer
            </Button>
            <Button label="Sound" title="EQ, compressor and reverb for the selected track" {...panel('sound')}>
              <svg viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" strokeWidth="1.5" fill="none">
                <path d="M2 13c3 0 3-7 6-7s3 8 6 8 2-4 4-4M2 17h16" />
              </svg>
              Sound
            </Button>
            <Button label="Master" title="Finish the whole mix" {...panel('master')}>
              <svg viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" strokeWidth="1.5" fill="none">
                <path d="M4 16a8 8 0 1 1 12 0M10 11l4-5M2 18h16" />
              </svg>
              Master
            </Button>
            <Button label="Automation" title="Draw level and pan changes over time" pressed={!!lane} onPress={() => setLane(lane ? undefined : 'level')}>
              <svg viewBox="0 0 20 20" aria-hidden="true" stroke="currentColor" strokeWidth="1.5" fill="none">
                <path d="M2 15h3l5-9 4 6h4M10 6m-1.6 0a1.6 1.6 0 1 0 3.2 0 1.6 1.6 0 1 0-3.2 0" />
              </svg>
              Automation
            </Button>
            {lane && <select aria-label="Automation shows" value={lane} onChange={(e) => setLane(e.currentTarget.value as AutoParam)}>
              <option value="level">Level</option>
              <option value="pan">Pan</option>
            </select>}
            {tracks.some(t => t.solo) && (
              <Button label="Clear all solos" pressed disabled={busy}
                onPress={() => edit(tracks.map(t => t.solo ? { ...t, solo: false } : t))}>
                Clear solos ({tracks.filter(t => t.solo).length})
              </Button>
            )}
            <Button icon="export" label="Export WAV stems"
              title="One aligned 32-bit float WAV per track in a ZIP. Includes track and bus levels, pan, mute and track solos."
              disabled={busy} onPress={() => downloadStems(false)}>
              {buses.size ? 'Track stems' : 'Stems'}
            </Button>
            {buses.size > 0 && (
              <div className="nf-group" role="group" aria-label="Bus stem export">
                <Button icon="export" label="Export bus stems" disabled={busy}
                  title="One 32-bit float WAV per bus after level and pan. Unrouted tracks share Direct.wav."
                  onPress={() => downloadStems(true)}>
                  Bus stems
                </Button>
                <label title="Also export the full mix as Master.wav for reference">
                  <input type="checkbox" disabled={busy} checked={includeMaster}
                    onChange={e => setIncludeMaster(e.currentTarget.checked)} /> Include master
                </label>
              </div>
            )}
            <Button
              icon="plus"
              label="Import audio"
              title="Import audio or MIDI notes. Sustain extends note lengths on one synth track. Instrument changes and automation are omitted."
              disabled={busy}
              onPress={() => input.current?.click()}
            >
              Import
            </Button>
            <Button
              icon="plus"
              label="New MIDI track"
              disabled={busy}
              onPress={() => {
                const notes = [{ pitch: 60, start: 0, end: 1, velocity: 90 }];
                replace([
                  ...tracks,
                  {
                    ...track('Synth ' + (tracks.length + 1), renderNotes(notes, projectBpm), tracks.length),
                    notes,
                    bpm: projectBpm,
                    master: tracks[0]?.master,
                  },
                ]);
                select(tracks.length);
                showRoll(true);
              }}
            >
              Synth
            </Button>
            <input
              type="file"
              disabled={busy}
              hidden
              accept="audio/*,.mid,.midi"
              ref={input}
              onChange={(e) => {
                const f = e.currentTarget.files?.[0];
                if (f) void add(f);
                e.currentTarget.value = '';
              }}
            />
            {tablet && <><span className="nf-gap" />{trackTools}</>}
            <div className="nf-group">
              <Button icon="zoomOut" label="Zoom out" disabled={zoom <= 1} onPress={() => setZoom(zoom / 2)} />
              <Button icon="zoomIn" label="Zoom in" disabled={zoom >= 4} onPress={() => setZoom(zoom * 2)} />
            </div>
          </div>
          <div className="nf-body">
          <div className="nf-stage">
            <div
              className="cd-sheet"
              style={
                {
                  '--bar': 100 / bars + '%',
                  width: 'calc(var(--names) + (100% - var(--names)) * ' + zoom + ')',
                  minWidth: 'calc(var(--names) + ' + Math.max(300, bars * 35) * zoom + 'px)',
                } as React.CSSProperties
              }
            >
              <div className="cd-row cd-scale">
                <div className="cd-name">{tracks.length} tracks</div>
                <div className="cd-bars">
                  {Array.from({ length: bars }, (_, i) => (
                    <span key={i}>{i + 1}</span>
                  ))}
                  <input
                    aria-label="Playhead"
                    type="range"
                    min={0}
                    max={duration}
                    step="0.01"
                    value={pos}
                    onChange={(e) => seek(Number(e.currentTarget.value))}
                  />
                </div>
              </div>
              {tracks.map((t, i) => (
                <div
                  className="cd-row"
                  key={i}
                  data-selected={selected === i}
                  data-auto={!!lane}
                  style={{ '--hue': t.color } as React.CSSProperties}
                >
                  <div className="cd-name">
                    <Button label={'Select ' + t.name} className="cd-title-btn" pressed={selected === i} onPress={() => select(i)}>
                      <span>{t.name}</span>
                    </Button>
                    <Button
                      label={'Mute ' + t.name}
                      className="cd-m"
                      pressed={t.mute}
                      disabled={busy}
                      onPress={() => change(i, { mute: !t.mute })}
                    >
                      M
                    </Button>
                    <Button
                      label={'Solo ' + t.name}
                      className="cd-s"
                      pressed={t.solo}
                      disabled={busy}
                      onPress={() => change(i, { solo: !t.solo })}
                    >
                      S
                    </Button>
                  </div>
                  <div className="cd-lane">
                    <button
                      className="cd-region"
                      aria-label={'Edit ' + t.name}
                      onClick={() => select(i)}
                      style={{
                        left: ((t.start * beat) / duration) * 100 + '%',
                        width: (t.audio.duration / duration) * 100 + '%',
                        opacity: t.mute || t.output?.mute || (tracks.some((r) => r.solo) && !t.solo) ? 0.42 : 1,
                      }}
                    >
                      <b>{t.name}</b>
                      <ClipPeaks audio={t.audio} />
                    </button>
                    {lane && <AutoLane name={t.name} param={lane} points={t.auto?.[lane]} beats={bars * 4} disabled={busy}
                      change={(points, remember) => change(i, { auto: { ...t.auto, [lane]: points.length ? points : undefined } }, remember)} />}
                  </div>
                </div>
              ))}
              <div
                className="cd-line"
                style={{ left: 'calc(var(--names) + (100% - var(--names)) * ' + pos / duration + ')' }}
              />
            </div>
          </div>
          </div>
          {!tablet && <div className="nf-tools cd-edit">{trackTools}</div>}
          {current.notes && roll && !busy ? (
            <PianoRoll
              key={selected}
              notes={current.notes}
              active={active}
              getAudio={getAudio}
              bpm={projectBpm}
              selected={note}
              select={selectNote}
              close={() => showRoll(false)}
              save={(notes, next, remember) => {
                try {
                  const audio = renderNotes(notes, projectBpm);
                  stop();
                  setPos(0);
                  change(selected, { notes, audio }, remember);
                  selectNote(next);
                  setError('');
                } catch {
                  setError('Cannot render notes beyond the five-minute or polyphony limit.');
                }
              }}
            />
          ) : (
            dock === 'sound' ? <SoundPanel key={selected} track={current} disabled={busy} close={() => setDock(undefined)}
              change={(fx, remember) => change(selected, { fx }, remember)} /> :
            dock === 'master' ? <MasterPanel master={tracks[0]?.master} disabled={busy} reading={reading} measuring={measuring} change={setMaster}
              measure={() => void measure(false)} match={() => void measure(true)} close={() => setDock(undefined)} /> :
            dock === 'mixer' && (
              <div className="cd-mix">
                {tracks.map((t, i) => (
                  <div
                    key={i}
                    className="cd-strip"
                    style={{ '--hue': t.color } as React.CSSProperties}
                    data-selected={selected === i}
                    onFocus={() => select(i)}
                  >
                    <b>{t.name}</b>
                    <select
                      aria-label={t.name + ' output'}
                      title="Route to master or a shared mix bus"
                      disabled={busy}
                      value={t.output?.name ?? ''}
                      onChange={(e) => route(i, e.currentTarget.value)}
                    >
                      <option value="">Master</option>
                      {busNames.map((name) => <option key={name}>{name}</option>)}
                    </select>
                    {fader(t, 'pan', i)}
                    {fader(t, 'level', i)}
                    <Meter source={'t' + i} label={t.name + ' signal'} />
                    <span className="cd-db">Level<output>{t.level}%</output></span>
                  </div>
                ))}
                {busNames.map((name) => buses.get(name)).map((bus) => bus && (
                  <div className="cd-strip cd-bus" key={bus.name}>
                    <b>{bus.name}</b>
                    <Button
                      className="cd-m"
                      label={'Mute ' + bus.name}
                      pressed={bus.mute}
                      disabled={busy}
                      onPress={() => changeBus(bus, { mute: !bus.mute })}
                    >
                      Mute
                    </Button>
                    {fader(bus, 'pan')}
                    {fader(bus, 'level')}
                    <Meter source={bus.name} label={bus.name + ' signal'} />
                    <span className="cd-db">Level<output>{bus.level}%</output></span>
                  </div>
                ))}
                <div className="cd-strip cd-out">
                  <b>Output</b>
                  <Meter source="o0" label="Left output" />
                  <Meter source="o1" label="Right output" />
                  <small>{tracks[0]?.master ? tracks[0].master.style + ' master' : 'No mastering'}</small>
                </div>
              </div>
            )
          )}
        </>
      )}
    </div>
  );
}
