import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import { decodeTrack, useSoundtrack, Lane, Mix } from './splice-audio.web';
import {
  grade,
  DraftConflict,
  type Project,
  type Soundtrack,
  length,
  locate,
  openDraft,
  sample,
  shot,
  storeDraft,
  type Shot,
} from './splice-project';
import { MotionOverlay, MotionPanel } from './splice-motion.web';
import { ColorPanel, DeliverPanel, Workspaces, initialMode, type Mode } from './splice-workspaces.web';
import { Monitor } from './splice-monitor.web';
import { movie, offlineMovie, paint, download } from './splice-export.web';
import { spliceCss } from './splice-style.web';

function clock(t: number) {
  return [Math.floor(t / 60), Math.floor(t) % 60, Math.floor(t * 30) % 30]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}
async function readVideo(file: File) {
  const url = URL.createObjectURL(file);
  try {
    const video = document.createElement('video');
    video.preload = 'metadata';
    await new Promise<void>((resolve, reject) => {
      video.onloadedmetadata = () => {
        // MediaRecorder WebM files can omit duration until a seek reaches EOF.
        if (video.duration !== Infinity) {
          resolve();
          return;
        }
        video.onseeked = () => resolve();
        video.currentTime = Number.MAX_SAFE_INTEGER;
      };
      video.onerror = () => reject(new Error('Unsupported media'));
      video.src = url;
    });
    if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration < 0.1)
      throw new Error('Invalid video');
    return shot(file, file.name, video.duration);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function Frame({ item }: { item: Shot }) {
  const preview = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (typeof item.source === 'number' || !preview.current) return;
    const url = URL.createObjectURL(item.source);
    const media = preview.current;
    media.style.visibility = 'hidden';
    media.src = url + '#t=' + item.start;
    return () => URL.revokeObjectURL(url);
  }, [item.source, item.start]);
  return typeof item.source === 'number' ? (
    <Monitor item={item} time={item.start} />
  ) : (
    <video
      muted
      playsInline
      preload="metadata"
      ref={preview}
      onLoadedData={(event) => {
        event.currentTarget.style.visibility = 'visible';
      }}
      onError={(event) => {
        event.currentTarget.style.visibility = 'hidden';
      }}
    />
  );
}

export function Splice({
  onExit,
  exitLabel,
  active = true,
}: {
  active?: boolean;
  onExit: () => void;
  exitLabel: string;
}) {
  const [shots, setShots] = useState(sample);
  const [soundtrack, setTrack] = useState<Soundtrack | null>(null);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [height, setHeight] = useState<720 | 1080>(720);
  const musicPicker = useRef<HTMLInputElement>(null);
  const [time, setTime] = useState(0);
  const [playing, play] = useState(false);
  useEffect(() => {
    if (!active) play(false);
  }, [active]);
  const [seekId, sync] = useState(0);
  const [panel, setPanel] = useState<'shots' | 'edit' | 'both' | 'none'>(() =>
    typeof window !== 'undefined' && window.innerWidth > 860 ? 'both' : mode === 'Motion' ? 'edit' : 'none',
  );
  const [status, setStatus] = useState('Opening…');
  const edited = useRef(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const [failed, setFailed] = useState<File>();
  const [busy, setBusy] = useState(false);
  const atRisk = busy || status === 'Saving…' || status === 'Save failed' || status === 'Session only' || status === 'Draft conflict';
  const db = useRef<IDBDatabase | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const recording = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number>();
  useEffect(() => {
    const mq = window.matchMedia('(max-width:860px)');
    const resize = () => setPanel(mq.matches ? 'none' : 'both');
    mq.addEventListener('change', resize);
    return () => {
      mq.removeEventListener('change', resize);
      recording.current?.abort();
    };
  }, []);
  useEffect(() => {
    if (!active) recording.current?.abort();
  }, [active]);
  function selectMode(next: Mode) {
    setMode(next);
    setPanel(previous => window.innerWidth > 860 && (previous === 'shots' || previous === 'both') ? 'both' : 'edit');
  }
  useEffect(() => {
    const open = () => selectMode('Motion');
    window.addEventListener('forge:motion', open);
    return () => window.removeEventListener('forge:motion', open);
  }, []);
  const [offline, setOffline] = useState(false);
  async function renderMovie(frameByFrame = false) {
    if (recording.current || busy || !shots.length) return;
    const controller = new AbortController();
    recording.current = controller;
    play(false);
    setOffline(frameByFrame);
    setProgress(0);
    setBusy(true);
    setError('');
    try {
      await (frameByFrame ? offlineMovie : movie)(shots, controller, setProgress, soundtrack, height);
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError'))
        setError(err instanceof Error ? err.message : 'Could not export this movie.');
    } finally {
      recording.current = null;
      setProgress(undefined);
      setBusy(false);
    }
  }
  const picker = useRef<HTMLInputElement>(null);
  const undo = useRef<Project[]>([]),
    redo = useRef<Project[]>([]);
  const total = shots.reduce((n, s) => n + length(s), 0);
  const buffer = useSoundtrack(soundtrack, time, total, playing && active, setError);
  function openMixer() {
    selectMode('Audio');
  }
  function editTrack(next: Soundtrack | null) {

    change(shots, time, true, next);
  }
  async function importCadence() {
    setBusy(true);
    setError('');
    play(false);
    try {
      const { openSession, renderWav, projectBpm } = await import('./cadence-audio.web');
      const session = await openSession();
      const tracks = await session.read().finally(() => session.close());
      if (!tracks?.length) { setError('Save a local mix in Cadence first.'); return; }
      const beat = 60 / (tracks[0]?.bpm ?? projectBpm);
      const end = Math.max(beat, ...tracks.map(t => t.start * beat + t.audio.duration));
      await addAudio(await renderWav(tracks, end));
    } catch {
      setError('Could not open the local Cadence mix. You can also import a WAV file.');
    } finally { setBusy(false); }
  }
  async function addAudio(file: File) {
    play(false);
    setBusy(true);
    setError('');
    try {
      const { duration } = await decodeTrack(file);
      editTrack({
        source: file,
        duration,
        start: 0,
        end: duration,
        gain: 0.8,
        offset: 0,
        mute: false,
        fade: 0,
      });
      openMixer();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not import soundtrack.');
    } finally {
      setBusy(false);
    }
  }
  const hit = locate(shots, time);
  const item = hit?.item;
  const index = hit?.index ?? 0;
  const offset = hit?.offset ?? 0;
  const local = hit?.local ?? 0;
  const startAt = (i: number, list = shots) => list.slice(0, i).reduce((n, s) => n + length(s), 0);
  const filter = grade(item);
  const seek = (t: number) => {
    play(false);
    setTime(Math.max(0, Math.min(t, total)));
    sync((x) => x + 1);
  };
  // Record the state before a slider gesture once, even for long drags.
  const gesture = useRef<{ pointer: number; saved: boolean } | null>(null);
  useEffect(() => {
    const end = (event: PointerEvent) => {
      if (gesture.current?.pointer === event.pointerId) gesture.current = null;
    };
    const reset = () => { gesture.current = null; };
    window.addEventListener('pointerup', end);
    window.addEventListener('pointercancel', end);
    window.addEventListener('blur', reset);
    return () => {
      window.removeEventListener('pointerup', end);
      window.removeEventListener('pointercancel', end);
      window.removeEventListener('blur', reset);
    };
  }, []);
  function change(list: Shot[], at = time, record = true, next = soundtrack) {
    if (record && !gesture.current?.saved) {
      if (gesture.current) gesture.current.saved = true;
      undo.current = [...undo.current.slice(-19), { shots, soundtrack }];
      redo.current = [];
    }
    edited.current = true;
    if (db.current && status !== 'Draft conflict') setStatus('Saving…');
    setTrack(next);
    setShots(list);
    seek(
      Math.min(
        at,
        list.reduce((n, s) => n + length(s), 0),
      ),
    );
  }
  function patch(values: Partial<Shot>) {
    if (!item) return;
    const updated = { ...item, ...values };
    change(
      shots.map((s, i) => (i === index ? updated : s)),
      Math.min(time, offset + length(updated) - 0.001),
    );
  }
  function history(back: boolean) {
    gesture.current = null;
    const list = (back ? undo : redo).current.pop();
    if (list) {
      (back ? redo : undo).current.push({ shots, soundtrack });
      change(list.shots, time, false, list.soundtrack);
    }
  }
  function move(delta: number) {
    if (!item) return;
    const list = shots.slice();
    list.splice(index, 1);
    list.splice(index + delta, 0, item);
    change(list, startAt(index + delta, list));
  }

  useEffect(() => {
    let live = true;
    openDraft()
      .then(async (connection) => {
        if (!live) {
          connection.close();
          return;
        }
        db.current = connection;
        const saved = await storeDraft(connection);
        if (live) {
          if (saved) {
            setShots(saved.shots);
            setTrack(saved.soundtrack);
          }
          setStatus(saved ? 'Saved locally' : 'Demo reel');
        }
      })
      .catch(() => {
        if (live) {
          db.current?.close();
          db.current = null;
          setStatus('Session only');
        }
      })
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
      db.current?.close();
      db.current = null;
    };
  }, []);
  useEffect(() => {
    if (!ready || !db.current || !edited.current || status === 'Draft conflict') return;
    let live = true;
    setStatus('Saving…');
    storeDraft(db.current, { shots, soundtrack })
      .then(() => {
        if (live) setStatus('Saved locally');
      })
      .catch(reason => {
        if (!live) return;
        setStatus(reason instanceof DraftConflict ? 'Draft conflict' : 'Save failed');
      });
    return () => {
      live = false;
    };
  }, [shots, soundtrack, ready]);
  useEffect(() => {
    if (!atRisk) return;
    const guard = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [atRisk]);

  useEffect(() => {
    const v = video.current;
    if (!v || !item || typeof item.source === 'number') return;
    const url = URL.createObjectURL(item.source);
    setFailed(undefined);
    v.style.visibility = 'hidden';
    v.src = url;
    return () => {
      v.pause();
      v.removeAttribute('src');
      URL.revokeObjectURL(url);
    };
  }, [item?.source]);
  useEffect(() => {
    if (!item) return;
    const v = video.current;
    const start = performance.now();
    let raf = 0;
    let live = true;
    if (v) {
      v.volume = item.gain;
      v.muted = item.gain === 0;
      v.currentTime = local;
      if (playing)
        void v.play().catch(() => {
          if (live) {
            play(false);
            setError('Playback stopped. Check the video format or try Play again.');
          }
        });
    }
    function tick() {
      if (!live || !item) return;
      const t = v ? v.currentTime : local + (performance.now() - start) / 1000;
      if (t >= item.end || v?.ended) {
        if (index === shots.length - 1) play(false);
        setTime(offset + length(item));
      } else {
        setTime(offset + Math.max(0, t - item.start));
        raf = requestAnimationFrame(tick);
      }
    }
    if (playing) raf = requestAnimationFrame(tick);
    return () => {
      live = false;
      cancelAnimationFrame(raf);
      v?.pause();
    };
    // Sample the playhead only when starting a clip or seeking.
  }, [playing, seekId, index, item]);

  async function add(files: File[]) {
    if (!files.length) return;
    setBusy(true);
    play(false);
    setError('');
    try {
      const list: Shot[] = [];
      for (const file of files) list.push(await readVideo(file));
      const existing = shots === sample ? [] : shots;
      change([...existing, ...list], existing.length ? total : 0);
    } catch {
      setError('Could not import this selection. Choose playable video files.');
    } finally {
      setBusy(false);
    }
  }
  function saveFrame() {
    if (!item) return;
    const frame = document.createElement('canvas');
    if (video.current && (video.current.readyState < 2 || video.current.seeking || video.current.error)) {
      setError('Wait for the frame to load.');
      return;
    }
    frame.width = height * 16 / 9;
    frame.height = height;
    const context = frame.getContext('2d');
    if (!context || (!('filter' in context) && filter !== grade())) {
      setError('This browser cannot save the adjusted frame. Reset the grade or try another browser.');
      return;
    }
    paint(context, item, local, video.current ?? undefined);
    frame.toBlob((blob) => {
      if (blob) download(blob, 'Splice-' + Math.round(time * 30) + '.png');
      else setError('Could not save the frame.');
    });
  }
  const canSplit = item && local - item.start >= 0.05 && item.end - local >= 0.05;
  function split() {
    if (!item || !canSplit) return;
    const list = shots.slice();
    list.splice(index, 1, { ...item, end: local }, { ...item, start: local });
    change(list, startAt(index + 1, list));
  }
  const toggle = () => {
    if (time >= total) seek(0);
    play(!playing);
  };
  useEffect(() => {
    if (!active || !ready || busy || !item || item.source === failed) return;
    const keys = (e: KeyboardEvent) => {
      if (document.querySelector('.sp dialog[open]')) return;
      if (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable],[role=radio],[role=slider],summary'))
        return;
      if (e.altKey || e.defaultPrevented) return;
      if (e.metaKey || e.ctrlKey) {
        if (e.key.toLowerCase() === 'z') { history(!e.shiftKey); e.preventDefault(); }
        return;
      }
      if (e.code === 'Space') {
        if (e.target instanceof Element && e.target.closest('button')) return;
        toggle();
      } else if (e.key === 'ArrowLeft') seek(time - 1 / 30);
      else if (e.key === 'ArrowRight') seek(time + 1 / 30);
      else if (e.key.toLowerCase() === 's') split();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  const showShots = panel === 'both' || panel === 'shots',
    showEdit = panel === 'both' || panel === 'edit';
  return (
    <div className="nf-desk sp" style={{ '--accent': {Edit:'#73caff', Motion:'#cfafff', Color:'#ffc780', Audio:'#74e0ba', Deliver:'#95ceff'}[mode] } as CSSProperties}>
      <style>{spliceCss}</style>
      <header className="nf-head">
        <Button label={exitLabel} icon="back" onPress={() => {
          if (!atRisk || confirm('Leave without saving this version of the reel?')) onExit();
        }} />
        <strong>Splice</strong>
        <div className="sp-head-modes"><Workspaces mode={mode} select={selectMode} /></div>
        <small role="status">{progress !== undefined ? 'Exporting…' : busy ? 'Importing…' : status}</small>
        <input
          ref={picker}
          hidden
          type="file"
          multiple
          accept="video/*"
          onChange={(e) => {
            void add(Array.from(e.currentTarget.files ?? []));
            e.currentTarget.value = '';
          }}
        />
        <Button
          label="Import video"
          className="sp-add"
          disabled={!ready || busy}
          icon="plus"
          onPress={() => picker.current?.click()}
        >
          Import
        </Button>
        <Button
          label="Save frame as PNG"
          icon="picture"
          disabled={!item || item.source === failed || busy}
          onPress={saveFrame}
        >
          <span className="sp-wide">Save frame</span>
        </Button>
        <Button
          label="Export movie"
          icon="export"
          disabled={!item || busy || !ready}
          onPress={() => void renderMovie()}
        >
          <span className="sp-wide">Export movie</span>
        </Button>
      </header>
      {progress !== undefined && (
        <div className="sp-progress" role="status">
          {height}p · {offline ? "Offline render" : "Real-time export"} {progress}%{!offline && " · Keep this tab visible"}
          <Button label="Cancel export" onPress={() => recording.current?.abort()}>
            Cancel
          </Button>
        </div>
      )}
      <div className="nf-tools">
        <Button
          label="Shot list"
          icon="layout"
          pressed={showShots}
          onPress={() =>
            setPanel(
              showShots
                ? showEdit
                  ? 'edit'
                  : 'none'
                : showEdit && window.innerWidth > 860
                  ? 'both'
                  : 'shots',
            )
          }
        />
        <div className="nf-group">
          <Button
            label="Undo"
            icon="undo"
            disabled={busy || !undo.current.length}
            onPress={() => history(true)}
          />
          <Button
            label="Redo"
            icon="redo"
            disabled={busy || !redo.current.length}
            onPress={() => history(false)}
          />
        </div>
        <div className="nf-group">
          <Button
            label="Split at playhead"
            icon="cut"
            disabled={!ready || busy || !canSplit}
            onPress={split}
          >
            <span className="sp-wide">Split</span>
          </Button>
          <Button
            label="Duplicate shot"
            icon="copy"
            disabled={!ready || busy || !item}
            onPress={() =>
              item &&
              change([...shots.slice(0, index + 1), item, ...shots.slice(index + 1)], offset + length(item))
            }
          />
          <Button
            label="Remove shot"
            icon="close"
            disabled={!ready || busy || !item}
            onPress={() =>
              change(
                shots.filter((_, i) => i !== index),
                offset,
              )
            }
          />
        </div>
        <input
          type="file"
          hidden
          accept="audio/*"
          ref={musicPicker}
          onChange={(e) => {
            const file = e.currentTarget.files?.[0];
            if (file) void addAudio(file);
            e.currentTarget.value = '';
          }}
        />
        <Button
          label="Soundtrack"
          disabled={!ready || busy}
          pressed={!!(mode === 'Audio' && soundtrack && showEdit)}
          onPress={() =>
            soundtrack
              ? mode === 'Audio' && showEdit
                ? selectMode('Edit')
                : openMixer()
              : musicPicker.current?.click()
          }
        >
          <svg viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2} fill="none">
            <path d="M3 10v4m4-8v12m5-16v20m5-16v12m4-8v4" />
          </svg>
          <span className="sp-wide">Soundtrack</span>
        </Button>
        <Button
          label="Inspector"
          icon="inspector"
          pressed={showEdit}
          onPress={() =>
            setPanel(
              showEdit
                ? showShots
                  ? 'shots'
                  : 'none'
                : showShots && window.innerWidth > 860
                  ? 'both'
                  : 'edit',
            )
          }
        >
          <span className="sp-wide">Inspector</span>
        </Button>
      </div>
      {error && (
        <div role="alert">
          {error}
          <Button label="Dismiss error" icon="close" onPress={() => setError('')} />
        </div>
      )}
      <div className="nf-body">
        {showShots && (
          <aside className="nf-panel sp-list">
            <h3>Sequence · {shots.length}</h3>
            {shots.map((s, i) => (
              <Button
                key={i}
                label={'Select ' + s.name}
                pressed={i === index}
                onPress={() => seek(startAt(i))}
              >
                <Frame item={s} />
                <span>
                  {s.name}
                  <small>{clock(length(s))}</small>
                </span>
              </Button>
            ))}
          </aside>
        )}
        <div className="nf-stage">
          {item ? (
            <div className="sp-view">
              <div style={{ filter }}>
                {typeof item.source === 'number' ? (
                  <Monitor item={item} time={local} full />
                ) : (
                  <video
                    playsInline
                    ref={video}
                    onLoadedData={(event) => {
                      event.currentTarget.style.visibility = 'visible';
                      setFailed(undefined);
                    }}
                    onError={(event) => {
                      event.currentTarget.style.visibility = 'hidden';
                      if (typeof item.source !== 'number') setFailed(item.source);
                      setError('Could not decode ' + item.name + '. Choose a supported video.');
                      play(false);
                    }}
                  />
                )}
              </div>
              {item.source === failed ? <span>Video unavailable</span> : <MotionOverlay item={item} local={local} />}
            </div>
          ) : (
            <Button
              label="Choose video"
              icon="folder"
              onPress={() => picker.current?.click()}
              disabled={busy}
            >
              Choose video
            </Button>
          )}
        </div>
        {showEdit && (
          <aside className="nf-panel sp-inspect" onPointerDownCapture={event => {
            gesture.current = event.target instanceof HTMLInputElement && event.target.type === 'range'
              ? {pointer: event.pointerId, saved: false} : null;
          }}>
            {mode === 'Deliver' ? (
              <fieldset disabled={busy || !ready}>
                <DeliverPanel height={height} change={setHeight} frame={saveFrame}
                  movie={() => void renderMovie()} offline={() => void renderMovie(true)} duration={clock(total)} count={shots.length}
                  disabled={!item || item.source === failed || busy || !ready} />
              </fieldset>
            ) : mode === 'Audio' ? (
              <fieldset disabled={busy || !ready} className="sp-mix">
                <h3>Audio · {clock(total)}</h3>
                {item && typeof item.source !== 'number' && <label>Clip volume
                  <output>{Math.round(item.gain*100)}%</output>
                  <input type="range" min={0} max={1} step=".01" value={item.gain} aria-label="Clip volume"
                    onChange={event => patch({gain:event.currentTarget.valueAsNumber})} />
                </label>}
                {soundtrack ? <Mix track={soundtrack} total={total} edit={editTrack}
                  replace={() => musicPicker.current?.click()} /> :
                  <Button label="Choose audio file" icon="plus" onPress={() => musicPicker.current?.click()}>Choose audio</Button>}
                <p>Use a copy of the latest mix saved in Cadence on this browser.</p>
                <Button label="Use Cadence mix" onPress={() => void importCadence()}>
                  {soundtrack ? 'Replace with Cadence mix' : 'Use Cadence mix'}
                </Button>
              </fieldset>
            ) : item && mode === 'Motion' ? (
              <fieldset disabled={busy || !ready}>
                <MotionPanel key={index} item={item} local={local} disabled={busy || !ready} update={patch}
                  seek={value => seek(offset + Math.max(0, Math.min(value - item.start, length(item) - .00001)))} />
              </fieldset>
            ) : item && mode === 'Color' ? (
              <fieldset disabled={busy || !ready}><ColorPanel item={item} patch={patch} /></fieldset>
            ) : (
              <>
                <h3>{item?.name ?? 'No shot selected'}</h3>
                {item && (
                  <fieldset disabled={busy || !ready}>
                    <label>
                      Title
                      <input
                        type="text"
                        value={item.title}
                        maxLength={19}
                        onChange={(e) => patch({ title: e.currentTarget.value })}
                      />
                    </label>
                    {(
                      [
                        ['start', 'In', 0, item.end - 0.05],
                        ['end', 'Out', item.start + 0.05, item.duration],
                        ['exposure', 'Brightness', 0, 2],
                        ['saturation', 'Saturation', 0, 2],
                        ['gain', 'Volume', 0, 1],
                      ] as const
                    ).map(([key, name, min, max]) =>
                      key === 'gain' && typeof item.source === 'number' ? null : (
                        <label key={key}>
                          {name}
                          <output>
                            {key === 'start' || key === 'end'
                              ? clock(item[key])
                              : Math.round(item[key] * 100) + '%'}
                          </output>
                          <input
                            type="range"
                            aria-label={name}
                            min={min}
                            max={max}
                            step=".01"
                            value={item[key]}
                            onChange={(e) => patch({ [key]: Number(e.currentTarget.value) })}
                          />
                        </label>
                      ),
                    )}
                    <div className="nf-group">
                      <Button
                        label="Move earlier"
                        disabled={!index}
                        icon="chevronLeft"
                        onPress={() => move(-1)}
                      >
                        Earlier
                      </Button>
                      <Button
                        label="Move later"
                        disabled={index === shots.length - 1}
                        icon="chevronRight"
                        onPress={() => move(1)}
                      >
                        Later
                      </Button>
                    </div>
                  </fieldset>
                )}
              </>
            )}
          </aside>
        )}
      </div>
      <div className="sp-transport">
        <Button label="Return to start" icon="back" onPress={() => seek(0)} />
        <Button label="Previous frame" icon="chevronLeft" onPress={() => seek(time - 1 / 30)} />
        <Button
          label={playing ? 'Pause' : 'Play'}
          className="sp-play"
          disabled={!item || item.source === failed || !ready || busy}
          onPress={toggle}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
            <path d={playing ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M6 3L21 12L6 21Z'} />
          </svg>
        </Button>
        <Button label="Next frame" icon="chevronRight" onPress={() => seek(time + 1 / 30)} />
        <time>
          {clock(time)} <small> / {clock(total)}</small>
        </time>
      </div>
      <section className="sp-line" aria-label="Timeline">
        <input
          aria-label="Playhead"
          type="range"
          min={0}
          max={total}
          step="any"
          value={time}
          disabled={!item}
          onChange={(e) => seek(Number(e.currentTarget.value))}
        />
        <div className="sp-ruler">
          {[0, 0.25, 0.5, 0.75, 1].map((x) => (
            <span key={x}>{clock(x * total)}</span>
          ))}
        </div>
        <div className="sp-reel">
          {shots
            .map((s, i) => (
              <Button
                key={i}
                className="sp-shot"
                label={'Go to shot ' + (i + 1)}
                pressed={i === index}
                onPress={() => seek(startAt(i))}
              >
                <Frame item={s} />
                <span>{s.name}</span>
              </Button>
            ))
            .map((button, i) => (
              <div key={i} style={{ flex: length(shots[i]!) }}>
                {button}
                {mode === 'Motion' && shots[i]!.motion?.flatMap(layer => layer.keys)
                  .filter(k => k.at >= shots[i]!.start && k.at < shots[i]!.end)
                  .map((k, m) => <b className="sp-marker" aria-hidden key={m}
                    style={{left: (k.at - shots[i]!.start) / length(shots[i]!) * 100 + '%'}} />)}
              </div>
            ))}
        </div>
        {soundtrack && <Lane track={soundtrack} total={total} buffer={buffer} open={openMixer} />}
        <i style={{ left: (total ? (time / total) * 100 : 0) + '%' }} />
      </section>
    </div>
  );
}
