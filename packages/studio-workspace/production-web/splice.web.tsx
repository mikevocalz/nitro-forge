import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import { isTablet, useTablet } from '../src/tablet';
import { BrandLockup } from './mark.web';
import { LandscapeGate } from './landscape.web';
import { useStudioBrand } from '../src/brand-context';
import { decodeTrack, useSoundtrack, Lane, Mix } from './splice-audio.web';
import {
  audible,
  clipGain,
  duration,
  frameSize,
  grade,
  DraftConflict,
  newId,
  withIds,
  type Project,
  type Soundtrack,
  length,
  locate,
  openDraft,
  versionLimit,
  versions,
  type ReelVersion,
  sample,
  shot,
  savedAt,
  storeDraft,
  type Shot,
} from './splice-project';
import { MotionOverlay, MotionPanel } from './splice-motion.web';
import { ColorPanel, DeliverPanel, Workspaces, initialMode, type Mode } from './splice-workspaces.web';
import { Monitor } from './splice-monitor.web';
import { burned, movie, offlineMovie, paint, download } from './splice-export.web';
import { copyShot, follow, noCaptions, place, put, shortest, splitCue, splitShot, type Placed } from './splice-captions';
import { CaptionLane, CaptionOverlay, CaptionPanel, type CaptionTools } from './splice-captions.web';
import { beatTimes, findBeats, toBeat, trimToBeats } from './splice-beats';
import { BeatPanel, ClipSound, Framing } from './splice-controls.web';
import { Guides, guides, useHoldScrub, type Guide } from './splice-stage.web';
import { spliceCss } from './splice-style.web';
import { spliceShortcut } from '../src/production-shortcuts';

type Status = 'opening' | 'new' | 'saving' | 'saved' | 'full' | 'session' | 'conflict';
/** The same words in every studio. A reel that was never edited has nothing to report. */
function statusText(status: Status, at: number | undefined) {
  if (status === 'saving') return 'Saving…';
  if (status === 'full') return 'Not saved: browser storage failed';
  if (status === 'session') return 'Not saved: browser storage is off';
  if (status === 'conflict') return 'Not saved: changed in another tab';
  if (status !== 'saved') return '';
  if (!at) return 'Saved';
  const date = new Date(at);
  return 'Saved ' + (date.toDateString() === new Date().toDateString()
    ? date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }) : date.toLocaleDateString());
}
function clock(t: number) {
  return [Math.floor(t / 60), Math.floor(t) % 60, Math.floor(t * 30) % 30]
    .map((n) => String(n).padStart(2, '0'))
    .join(':');
}
async function readVideo(file: File, cuts?: Shot[]) {
  const url = URL.createObjectURL(file);
  const video = document.createElement('video');
  let timeout: ReturnType<typeof setTimeout> | undefined;
  try {
    video.preload = cuts ? 'auto' : 'metadata';
    await new Promise<void>((resolve, reject) => {
      const fail = () => reject(new Error('Unsupported media'));
      timeout = setTimeout(fail, 20000);
      video.onerror = fail;
      const check = () => {
        if (!video.videoWidth || !Number.isFinite(video.duration) || video.duration < 0.1)
          return fail();
        if (!cuts || cuts.some(s => s.end > video.duration)) return resolve();
        // Check every distinct in-point before replacing any of the cuts.
        const starts = [...new Set(cuts.map(s => s.start))].sort((a, b) => b - a);
        const next = () => {
          const start = starts.pop();
          if (start === undefined) return resolve();
          video.onseeked = () => video.readyState >= 2 ? next() : fail();
          video.currentTime = start;
        };
        next();
      };
      video.onloadedmetadata = () => {
        // MediaRecorder WebM files can omit duration until a seek reaches EOF.
        if (video.duration !== Infinity) return check();
        video.onseeked = check;
        video.currentTime = Number.MAX_SAFE_INTEGER;
      };
      video.src = url;
    });
    return shot(file, file.name, video.duration);
  } finally {
    clearTimeout(timeout);
    video.onloadedmetadata = video.onerror = video.onseeked = null;
    video.removeAttribute('src');
    video.load();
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
  onExit: exit,
  exitLabel,
  active = true,
}: {
  active?: boolean;
  onExit: () => void;
  exitLabel: string;
}) {
  const [project, setProject] = useState<Project>({ shots: sample, soundtrack: null });
  const { shots, soundtrack, aspect } = project;
  const captions = project.captions ?? noCaptions;
  const [cueId, selectCue] = useState<string>();
  const [cueFocus, focusCue] = useState(0);
  const [guide, setGuide] = useState<Guide>('off');
  const [beatSnap, setBeatSnap] = useState(false);
  const [mode, setMode] = useState<Mode>(initialMode);
  const [height, setHeight] = useState<720 | 1080>(720);
  const musicPicker = useRef<HTMLInputElement>(null);
  const [time, setTime] = useState(0);
  const [playing, play] = useState(false);
  useEffect(() => {
    if (!active) play(false);
  }, [active]);
  const [seekId, sync] = useState(0);
  const tablet = useTablet();
  const brandName = useStudioBrand('splice').name;
  const [panel, setPanel] = useState<'shots' | 'edit' | 'both' | 'none'>(() =>
    typeof window !== 'undefined' && window.innerWidth > 860 && !isTablet() ? 'both' : mode === 'Motion' ? 'edit' : 'none',
  );
  const [status, setStatus] = useState<Status>('opening');
  const [saveAttempt, setSaveAttempt] = useState(0);
  const edited = useRef(false);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState('');
  const dragging = useRef(false);
  const playhead = useRef(time);
  useEffect(() => { playhead.current = time; }, [time]);
  const replacement = useRef<HTMLInputElement>(null);
  const relinkRun = useRef(0);
  useEffect(() => {
    if (!active) relinkRun.current++;
    return () => { relinkRun.current++; };
  }, [active]);
  const [failed, setFailed] = useState<File>();
  const [busy, setBusy] = useState(false);
  const atRisk = busy || status === 'saving' || status === 'full' || status === 'session' || status === 'conflict';
  const db = useRef<IDBDatabase | null>(null);
  function onExit() {
    if (!atRisk || confirm('Leave without saving this version of the reel?')) exit();
  }
  const video = useRef<HTMLVideoElement>(null);
  const recording = useRef<AbortController | null>(null);
  const [progress, setProgress] = useState<number>();
  useEffect(() => {
    const mq = window.matchMedia('(max-width:860px)');
    const resize = () => setPanel(mq.matches || isTablet() ? 'none' : 'both');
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
    if (recording.current || busy || !total) return;
    const controller = new AbortController();
    recording.current = controller;
    play(false);
    setOffline(frameByFrame);
    setProgress(0);
    setBusy(true);
    setError('');
    try {
      await (frameByFrame ? offlineMovie : movie)(project, controller, setProgress, height);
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
  const total = duration(shots);
  const { width: frameWidth, height: frameHeight } = frameSize(aspect);
  const beats = useMemo(() => beatTimes(soundtrack, total), [soundtrack, total]);
  const snapping = beatSnap && beats.length > 0;
  const cues = useMemo(() => place(captions.cues, { shots, soundtrack }), [captions.cues, shots, soundtrack]);
  const cue = cues.find(c => c.id === cueId);
  const buffer = useSoundtrack(soundtrack, time, total, playing && active, setError);
  function openMixer() {
    selectMode('Audio');
  }
  function editTrack(next: Soundtrack | null) {
    // Without a soundtrack its captions would have nothing to sit on. Leave them where they stand.
    change(shots, time, true, next, !next && project.captions
      ? { captions: follow(captions, project, { shots, soundtrack: null }, 'shots') } : undefined);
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
      await addAudio(await renderWav(tracks, end), 60 / beat);
    } catch {
      setError('Could not open the local Cadence mix. You can also import a WAV file.');
    } finally { setBusy(false); }
  }
  async function addAudio(file: File, bpm?: number) {
    play(false);
    setBusy(true);
    setError('');
    try {
      const audio = await decodeTrack(file);
      const { duration } = audio;
      const found = bpm ? { bpm, phase: 0 } : findBeats(audio);
      editTrack({
        source: file,
        duration,
        start: 0,
        end: duration,
        gain: 0.8,
        offset: 0,
        mute: false,
        fade: 0,
        ...(found && { beat: { ...found, from: bpm ? 'Cadence' as const : 'audio' as const } }),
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
  function change(list: Shot[], at = time, record = true, next = soundtrack, more?: Pick<Project, 'captions' | 'aspect'>) {
    if (record && !gesture.current?.saved) {
      if (gesture.current) gesture.current.saved = true;
      undo.current = [...undo.current.slice(-19), project];
      redo.current = [];
    }
    edited.current = true;
    if (db.current && status !== 'conflict') setStatus('saving');
    const updated: Project = { ...project, ...more, shots: list, soundtrack: next };
    if (updated.captions && list !== shots) {
      const ids = new Set(list.map(s => s.id));
      const kept = updated.captions.cues.filter(c => c.on === 'sound' || ids.has(c.on));
      if (kept.length < updated.captions.cues.length) updated.captions = { ...updated.captions, cues: kept };
    }
    setProject(updated);
    play(false);
    setTime(Math.max(0, Math.min(at, duration(list))));
    sync((x) => x + 1);
  }
  const caption = (next: typeof captions, at = time) => change(shots, at, true, soundtrack, { captions: next });
  function patch(values: Partial<Shot>) {
    if (!item) return;
    // Dragging either end moves the cut after this shot. That cut is what lands on a beat.
    if (snapping && gesture.current && (values.start !== undefined || values.end !== undefined)) {
      const { start = item.start, end = item.end } = values;
      const cut = toBeat(beatTimes(soundtrack, Infinity), offset + end - start) - offset;
      const [from, to] = values.end === undefined ? [end - cut, end] : [start, start + cut];
      if (cut > 0.05 && from >= 0 && to <= item.duration) values = { start: from, end: to };
    }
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
      (back ? redo : undo).current.push(project);
      change(list.shots, time, false, list.soundtrack, { captions: list.captions, aspect: list.aspect });
    }
  }
  // Hidden shots are stepped over, or a move past one would seem to do nothing.
  const neighbour = (delta: 1 | -1) => {
    let i = index + delta;
    while (shots[i]?.hidden) i += delta;
    return shots[i] ? i : -1;
  };
  function move(delta: 1 | -1) {
    const to = neighbour(delta);
    if (!item || to < 0) return;
    const list = shots.slice();
    list.splice(index, 1);
    list.splice(to, 0, item);
    change(list, startAt(to, list));
  }
  function setHidden(i: number, hidden: boolean) {
    const list = shots.map((s, n) => n === i ? { ...s, hidden } : s);
    change(list, startAt(i, list));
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
            setProject({ ...saved, shots: withIds(saved.shots) });
          }
          setStatus(saved ? 'saved' : 'new');
        }
      })
      .catch(() => {
        if (live) {
          db.current?.close();
          db.current = null;
          setStatus('session');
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
    if (!ready || !db.current || !edited.current || status === 'conflict') return;
    let live = true;
    setStatus('saving');
    storeDraft(db.current, project)
      .then(() => {
        if (live) setStatus('saved');
      })
      .catch(reason => {
        if (!live) return;
        setStatus(reason instanceof DraftConflict ? 'conflict' : 'full');
      });
    return () => {
      live = false;
    };
  }, [project, ready, saveAttempt]);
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
    const source = item.source;
    v.onloadeddata = () => {
      v.style.visibility = 'visible';
      setFailed(undefined);
    };
    v.onerror = () => {
      v.style.visibility = 'hidden';
      setFailed(source);
      setError('Could not decode ' + source.name + '. Use Relink to choose a supported video.');
      play(false);
    };
    return () => {
      v.onloadeddata = v.onerror = null;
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
      v.volume = clipGain(item, local);
      v.muted = !audible(item);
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
      if (v) v.volume = clipGain(item, t);
      if (t >= item.end || v?.ended) {
        if (offset + length(item) >= total - 1e-6) play(false);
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
      const existing = shots === sample && !captions.cues.length ? [] : shots;
      change([...existing, ...withIds(list)], existing.length ? total : 0);
    } catch {
      setError('Could not import this selection. Choose playable video files.');
    } finally {
      setBusy(false);
    }
  }
  async function relink(file: File) {
    if (busy || !active || !item || typeof item.source === 'number') return;
    // Splits and duplicates share the same File. Never match on a filename,
    // which could identify an unrelated file imported from another folder.
    const original = item.source;
    const uses = shots.filter(s => s.source === original);
    if (uses.length > 1 && !confirm('Relink all ' + uses.length + ' shots using ' +
      item.source.name + ' to ' + file.name + '? Your trims and edits will be kept.')) return;
    const run = ++relinkRun.current;
    setBusy(true);
    setError('');
    play(false);
    try {
      const media = await readVideo(file, uses);
      if (run !== relinkRun.current) return;
      if (uses.some(s => s.end > media.duration)) {
        setError('This file is shorter than a saved cut. Choose a longer source. No shots changed.');
        return;
      }
      change(shots.map(s => s.source !== item.source ? s : {
        ...s, source: file, duration: media.duration,
        name: s.name === original.name ? file.name : s.name,
      }), playhead.current);
    } catch {
      if (run === relinkRun.current)
        setError('Could not decode the replacement. No shots changed.');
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
    Object.assign(frame, frameSize(aspect, height));
    const context = frame.getContext('2d');
    if (!context || (!('filter' in context) && filter !== grade())) {
      setError('This browser cannot save the adjusted frame. Reset the grade or try another browser.');
      return;
    }
    const layer = burned(project);
    paint(context, item, local, video.current ?? undefined, layer && { ...layer, at: time });
    frame.toBlob((blob) => {
      if (blob) download(blob, 'Splice-' + Math.round(time * 30) + '.png');
      else setError('Could not save the frame.');
    });
  }
  const cutAt = item && snapping ? item.start + toBeat(beats, time, offset + 0.05, offset + length(item) - 0.05) - offset : local;
  const canSplit = item && cutAt - item.start >= 0.05 && item.end - cutAt >= 0.05;
  function split() {
    if (!item || !canSplit) return;
    const list = shots.slice(), id = newId();
    // The new cut is a cut, not a fade.
    list.splice(index, 1, { ...item, end: cutAt, fadeOut: 0 }, { ...item, id, start: cutAt, fadeIn: 0 });
    change(list, startAt(index + 1, list), true, soundtrack, project.captions && item.id
      ? { captions: { ...captions, cues: splitShot(captions.cues, item.id, id, cutAt) } } : undefined);
  }
  function duplicate() {
    if (!item) return;
    const id = newId();
    change([...shots.slice(0, index + 1), { ...item, id }, ...shots.slice(index + 1)], offset + length(item), true, soundtrack,
      project.captions && item.id ? { captions: { ...captions, cues: copyShot(captions.cues, item.id, id) } } : undefined);
  }
  const editCues = (...edited: Placed[]) => caption(put(captions, project, ...edited));
  const captionTools: CaptionTools = {
    cues, selected: cue, select: selectCue, time, total, seek, edit: editCues,
    remove: id => caption({ ...captions, cues: captions.cues.filter(c => c.id !== id) }),
    split() {
      const parts = cue && splitCue(cue, time);
      if (!parts) return;
      editCues(...parts);
      selectCue(parts[1].id);
    },
    merge() {
      const next = cue && cues[cues.indexOf(cue) + 1];
      if (!next) return;
      const rest = { ...captions, cues: captions.cues.filter(c => c.id !== next.id) };
      caption(put(rest, project, { ...cue, end: next.end, text: (cue.text + ' ' + next.text).trim() }));
    },
  };
  const after = cues.find(c => c.end > time + 1e-6);
  const space = after && after.start <= time ? 0 : Math.min(2, (after?.start ?? total) - time);
  const addCue = space < shortest || !item ? undefined : () => {
    const id = newId();
    editCues({ id, text: 'New caption', start: time, end: time + space });
    selectCue(id);
    openCue();
  };
  function openCue() {
    if (mode !== 'Captions' || !showEdit) selectMode('Captions');
    focusCue(n => n + 1);
  }
  function findTempo() {
    if (!soundtrack || !buffer) return;
    const found = findBeats(buffer);
    if (found) editTrack({ ...soundtrack, beat: { ...found, from: 'audio' } });
    else setError('No steady beat found in this soundtrack.');
  }
  function cutToBeats() {
    if (!soundtrack?.beat) return;
    const { shots: list, changed } = trimToBeats(shots, soundtrack);
    if (changed) change(list, Math.min(time, duration(list)));
    else setError('Every cut is already on a beat, or no beat is within reach.');
  }
  const { scrub, handlers: scrubbing } = useHoldScrub({
    time, total, seek, disabled: !active || !ready || busy || !item || item.source === failed,
  });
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
      const shortcut = spliceShortcut(e);
      const plain = !(e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented);
      const step = e.shiftKey ? 10 / 30 : 1 / 30;
      if (shortcut === 'undo' || shortcut === 'redo') history(shortcut === 'undo');
      else if (shortcut === 'toggle') {
        if (e.target instanceof Element && e.target.closest('button')) return;
        toggle();
      } else if (shortcut === 'previous-frame' || shortcut === 'next-frame') seek(time + (shortcut === 'next-frame' ? step : -step));
      else if (shortcut === 'split') split();
      else if (plain && e.key === 'ArrowLeft') seek(time - step);
      else if (plain && e.key === 'ArrowRight') seek(time + step);
      else if (plain && e.key.toLowerCase() === 'h') setHidden(index, true);
      else if (plain && e.key.toLowerCase() === 'c' && addCue) addCue();
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', keys);
    return () => window.removeEventListener('keydown', keys);
  });
  const showShots = panel === 'both' || panel === 'shots',
    showEdit = panel === 'both' || panel === 'edit';
  const captionLane = cues.length > 0 || mode === 'Captions';
  const cropping: CSSProperties | undefined = item?.fill
    ? { objectFit: 'cover', objectPosition: `${(item.cropX ?? 0.5) * 100}% ${(item.cropY ?? 0.5) * 100}%` } : undefined;
  // Hidden shots in a row share one cut, so fan their tabs out.
  const stack = (i: number) => { let n = 0; while (shots[i - n - 1]?.hidden) n++; return n; };
  // Thin the marks on a long reel. Snapping still uses every beat.
  const thin = 2 ** Math.max(0, Math.ceil(Math.log2(beats.length / 160)));
  const shownBeats = beats.filter((_, i) => i % thin === 0);
  // Whole-second marks, at most ten labels however long the reel is.
  const rule = [1, 2, 5, 10, 15, 30, 60, 120, 300, 600].find((s) => total / s <= 10) ?? Math.ceil(total / 10);
  const shotList = (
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
  );
  const undoRedo = (
        <div className="nf-group">
          <Button
            label="Undo"
            title="Undo (Ctrl or ⌘ Z)"
            icon="undo"
            disabled={busy || !undo.current.length}
            onPress={() => history(true)}
          />
          <Button
            label="Redo"
            title="Redo (Ctrl or ⌘ Shift Z)"
            icon="redo"
            disabled={busy || !redo.current.length}
            onPress={() => history(false)}
          />
        </div>
  );
  const inspector = (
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
  );
  return (
    <div className="nf-desk sp">
      <LandscapeGate name={brandName} onExit={onExit} exitLabel={exitLabel} />
      <style>{spliceCss}</style>
      <header className="nf-head">
        <Button label={exitLabel} icon="chevronLeft" onPress={onExit} />
        <BrandLockup id="splice" />
        {tablet ? shotList : <div className="sp-head-modes"><Workspaces mode={mode} select={selectMode} /></div>}
        <div className="nf-title">
          <span>Reel</span>
          <small role="status">{progress !== undefined ? 'Exporting…' : busy ? 'Importing…' : statusText(status, savedAt(db.current))}</small>
        </div>
        <span className="nf-gap" />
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
        {undoRedo}
        {tablet && inspector}
        <Button
          label="Export movie"
          className="qf-primary"
          icon="export"
          disabled={!item || busy || !ready}
          onPress={() => void renderMovie()}
        >
          <span className="sp-wide">Export</span>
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
        {tablet ? <Workspaces mode={mode} select={selectMode} tablet /> : <>{shotList}</>}
        <span className="nf-gap sp-touch" />
        <input ref={replacement} type="file" accept="video/*" hidden onChange={e => {
          const file = e.currentTarget.files?.[0];
          e.currentTarget.value = '';
          if (file) void relink(file);
        }} />
        {item && typeof item.source !== 'number' && (
          <Button label="Relink video" icon="folder" disabled={!ready || busy} onPress={() => {
            play(false);
            replacement.current?.click();
          }}>Relink</Button>
        )}
        {ready && !busy && shots.length > 0 && (
          <ShotLog shots={shots} index={index} active={active} pause={() => play(false)} change={change} />
        )}
        {ready && db.current && !busy && status !== 'saving' && (
          <ReelVersions db={db.current} current={project} active={active}
            canRestore={!atRisk} pause={() => play(false)}
            restore={project => {
              change(withIds(project.shots), 0, true, project.soundtrack, { captions: project.captions, aspect: project.aspect });
              // The restore already committed. Avoid a second AutoSave.
              edited.current = false;
              setStatus('saved');
            }}
            conflict={() => setStatus('conflict')} />
        )}
        <div className="nf-group">
          <Button
            label="Split at playhead"
            title="Split at playhead (S)"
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
            onPress={duplicate}
          >
            {tablet && 'Duplicate'}
          </Button>
          <Button
            label="Hide shot"
            title="Hide shot (H)"
            icon="view"
            disabled={!ready || busy || !item}
            onPress={() => setHidden(index, true)}
          >
            {tablet && 'Hide'}
          </Button>
          <Button
            label="Delete shot"
            icon="close"
            disabled={!ready || busy || !item}
            onPress={() =>
              change(
                shots.filter((_, i) => i !== index),
                offset,
              )
            }
          >
            {tablet && 'Delete'}
          </Button>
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
        {!tablet && <><span className="nf-gap" />{inspector}</>}
      </div>
      {error && (
        <div role="alert">
          {error}
          <Button label="Dismiss error" icon="close" onPress={() => setError('')} />
        </div>
      )}
      {status === 'full' && (
        <div role="alert">
          Your latest changes are still in this tab.
          <Button label="Retry AutoSave" icon="save" onPress={() => setSaveAttempt(attempt => attempt + 1)}>
            Retry AutoSave
          </Button>
        </div>
      )}
      {status === 'conflict' && (
        <div role="alert">Another tab saved a newer reel. AutoSave stopped. Save this cut in Versions before reloading.</div>
      )}
      <div className="nf-body">
        {showShots && (
          <aside className="nf-panel sp-list">
            <PanelHead title="Shots" note={shots.length} close={() => setPanel(showEdit ? 'edit' : 'none')} />
            {shots.map((s, i) => s.hidden ? (
              <Button key={i} className="sp-hidden" label={'Show ' + s.name} disabled={busy || !ready} onPress={() => setHidden(i, false)}>
                <Frame item={s} />
                <span>{s.name}<small>Hidden</small></span>
              </Button>
            ) : (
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
            <div className="sp-view" style={{ '--ratio': frameWidth / frameHeight } as CSSProperties} {...scrubbing}>
              <div style={{ filter }}>
                {typeof item.source === 'number' ? (
                  <Monitor item={item} time={local} full style={cropping} />
                ) : (
                  <video
                    playsInline
                    ref={video}
                    style={cropping}
                  />
                )}
              </div>
              {item.source === failed ? <span>Video unavailable</span> : <>
                <MotionOverlay item={item} local={local} width={frameWidth} height={frameHeight} />
                {cues.length > 0 && <CaptionOverlay cues={cues} time={time} style={captions.style} width={frameWidth} height={frameHeight} />}
              </>}
              <Guides guide={guide} width={frameWidth} height={frameHeight} />
              {scrub && <output className="sp-scrub" aria-hidden>{clock(time)}<small>{scrub.fine ? 'Fine' : 'Drag'}</small></output>}
            </div>
          ) : shots.length ? (
            <div className="sp-empty">
              <p>Every shot is hidden.</p>
              <Button label="Show all shots" icon="view" disabled={busy || !ready}
                onPress={() => change(shots.map(s => ({ ...s, hidden: false })), 0)}>Show all shots</Button>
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
          <aside key={mode} className="nf-panel sp-inspect" onPointerDownCapture={event => {
            gesture.current = event.target instanceof HTMLInputElement && event.target.type === 'range'
              ? {pointer: event.pointerId, saved: false} : null;
          }}>
            <PanelHead title={mode === 'Edit' || mode === 'Color' ? item?.name ?? mode : mode}
              note={mode === 'Deliver' || mode === 'Audio' ? clock(total) : mode === 'Captions' ? cues.length || undefined : undefined}
              close={() => setPanel(showShots ? 'shots' : 'none')} />
            {mode === 'Deliver' ? (
              <fieldset disabled={busy || !ready}>
                <DeliverPanel height={height} change={setHeight} frame={saveFrame}
                  aspect={aspect ?? '16:9'} reshape={next => change(shots, time, true, soundtrack, { aspect: next })}
                  fill={all => change(shots.map(s => ({ ...s, fill: all })))} captions={cues.length ? captions.burn : undefined}
                  movie={() => void renderMovie()} offline={() => void renderMovie(true)} count={shots.filter(s => !s.hidden).length}
                  disabled={!item || item.source === failed || busy || !ready} />
              </fieldset>
            ) : mode === 'Audio' ? (
              <fieldset disabled={busy || !ready} className="sp-mix">
                {item && typeof item.source !== 'number' && <ClipSound item={item} local={local} patch={patch}
                  seek={at => seek(offset + at - item.start)} />}
                {soundtrack ? <Mix track={soundtrack} total={total} edit={editTrack}
                  replace={() => musicPicker.current?.click()}>
                  <BeatPanel track={soundtrack} edit={editTrack} find={buffer && findTempo} snap={beatSnap} setSnap={setBeatSnap}
                    trim={beats.length ? cutToBeats : undefined} />
                </Mix> :
                  <Button label="Choose audio file" icon="plus" onPress={() => musicPicker.current?.click()}>Choose audio</Button>}
                <p>Use a copy of the latest mix saved in Cadence on this browser.</p>
                <Button label="Use Cadence mix" onPress={() => void importCadence()}>
                  {soundtrack ? 'Replace with Cadence mix' : 'Use Cadence mix'}
                </Button>
              </fieldset>
            ) : mode === 'Captions' ? (
              <fieldset disabled={busy || !ready}>
                <CaptionPanel project={project} captions={captions} tools={captionTools} change={caption} focus={cueFocus} focused={() => focusCue(0)} add={addCue}
                  coalesce={on => { gesture.current = on ? { pointer: -1, saved: false } : null; }} />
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
                {!item && <p>No shot selected.</p>}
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
                    <Framing item={item} patch={patch} />
                    <div className="nf-group">
                      <Button
                        label="Move earlier"
                        disabled={neighbour(-1) < 0}
                        icon="chevronLeft"
                        onPress={() => move(-1)}
                      >
                        Earlier
                      </Button>
                      <Button
                        label="Move later"
                        disabled={neighbour(1) < 0}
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
        <time>
          {clock(time)} <small>/ {clock(total)}</small>
        </time>
        <div>
        <Button label="Return to start" icon="back" onPress={() => seek(0)} />
        <Button label="Previous frame" title="Previous frame (Left arrow)" icon="chevronLeft" onPress={() => seek(time - 1 / 30)} />
        <Button
          label={playing ? 'Pause' : 'Play'}
          title={(playing ? 'Pause' : 'Play') + ' (Space)'}
          className="sp-play"
          disabled={!item || item.source === failed || !ready || busy}
          onPress={toggle}
        >
          <svg viewBox="0 0 24 24" fill="currentColor" width="18" height="18">
            <path d={playing ? 'M5 4h5v16H5zM14 4h5v16h-5z' : 'M6 3L21 12L6 21Z'} />
          </svg>
        </Button>
        <Button label="Next frame" title="Next frame (Right arrow)" icon="chevronRight" onPress={() => seek(time + 1 / 30)} />
        </div>
        <div className="sp-view-tools">
          {beats.length > 0 && <Button label="Snap to beats" pressed={beatSnap} onPress={() => setBeatSnap(!beatSnap)}>
            <span className="sp-wide">Snap to </span>beats
          </Button>}
          <label className="sp-pick"><span className="sp-wide">Guides</span>
            <select aria-label="Safe area guides" value={guide} onChange={e => setGuide(e.currentTarget.value as Guide)}>
              {(Object.keys(guides) as Guide[]).map(g => <option key={g} value={g}>{guides[g]}</option>)}
            </select>
          </label>
        </div>
      </div>
      <div className="sp-tracks">
      <div className="sp-heads" aria-hidden>
        {captionLane && <span><b>C1</b><em>Captions</em></span>}
        <span className="sp-v1"><b>V1</b><em>Video</em></span>
        {soundtrack && <span><b>A1</b><em>Audio</em></span>}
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
          onPointerDown={() => { dragging.current = true; }}
          onPointerUp={() => { dragging.current = false; }}
          onPointerCancel={() => { dragging.current = false; }}
          onKeyDown={(e) => {
            const by = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
            if (!by || !snapping) return;
            const next = by > 0 ? beats.find(b => b > time + 1e-4) : beats.filter(b => b < time - 1e-4).at(-1);
            if (next !== undefined) seek(next);
            e.preventDefault();
          }}
          onChange={(e) => {
            const at = Number(e.currentTarget.value);
            seek(snapping && dragging.current ? toBeat(beats, at) : at);
          }}
        />
        <div className="sp-ruler" style={{ '--tick': total ? (rule / 4 / total) * 100 + '%' : '100%' } as CSSProperties}>
          {Array.from({ length: Math.ceil(total / rule) }, (_, i) => (
            <span key={i} style={{ left: ((i * rule) / total) * 100 + '%' }}>{clock(i * rule).replace(/:00$/, '')}</span>
          ))}
        </div>
        {captionLane && <CaptionLane tools={captionTools} disabled={busy || !ready} open={openCue}
          gesture={pointer => { gesture.current = { pointer, saved: false }; }}
          snap={at => snapping ? toBeat(beats, at) : Math.round(at * 30) / 30} />}
        <div className="sp-reel">
          {shots
            .map((s, i) => s.hidden ? (
              <Button key={i} className="sp-stub" icon="view" label={'Show shot ' + (i + 1)} title={'Show ' + s.name}
                disabled={busy || !ready} onPress={() => setHidden(i, false)} />
            ) : (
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
              <div key={i} className={shots[i]!.hidden ? 'sp-gone' : undefined} data-end={i > 0 && startAt(i) >= total || undefined}
                style={{ flex: length(shots[i]!), '--stack': stack(i) } as CSSProperties}>
                {button}
                {mode === 'Audio' && shots[i]!.volume?.filter(k => k.at >= shots[i]!.start && k.at < shots[i]!.end)
                  .map((k, m) => <b className="sp-marker" aria-hidden key={'v' + m}
                    style={{left: (k.at - shots[i]!.start) / length(shots[i]!) * 100 + '%'}} />)}
                {mode === 'Motion' && shots[i]!.motion?.flatMap(layer => layer.keys)
                  .filter(k => k.at >= shots[i]!.start && k.at < shots[i]!.end)
                  .map((k, m) => <b className="sp-marker" aria-hidden key={m}
                    style={{left: (k.at - shots[i]!.start) / length(shots[i]!) * 100 + '%'}} />)}
              </div>
            ))}
        </div>
        {soundtrack && <Lane track={soundtrack} total={total} buffer={buffer} open={openMixer} />}
        {beats.length > 0 && <div className="sp-beats" data-snap={snapping || undefined} aria-hidden>
          {shownBeats.map(b => <u key={b} style={{ left: b / total * 100 + '%' }} />)}
        </div>}
        <i style={{ left: (total ? (time / total) * 100 : 0) + '%' }} />
      </section>
      </div>
    </div>
  );
}

function PanelHead({ title, note, close }: { title: string; note?: string | number | undefined; close: () => void }) {
  return <header className="sp-panel-head">
    <h3>{title}{note !== undefined && <small>{note}</small>}</h3>
    <Button label={'Close ' + (title === 'Shots' ? 'shot list' : 'inspector')} icon="close" onPress={close} />
  </header>;
}

function ReelVersions({ db, current, canRestore, pause, restore, conflict, active }: {
  db: IDBDatabase;
  current: Project;
  canRestore: boolean;
  pause: () => void;
  restore: (project: Project) => void;
  conflict: () => void;
  active: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [list, setList] = useState<ReelVersion[]>([]);
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    if (!active) dialog.current?.close();
  }, [active]);

  async function update(action?: Parameters<typeof versions>[1]) {
    setPending(true);
    setMessage('');
    try {
      setList(await versions(db, action));
      if (action && 'save' in action) setMessage('Version saved in this browser.');
    } catch {
      setMessage('Could not update versions. Check browser storage and try again.');
    } finally {
      setPending(false);
    }
  }

  async function apply(project: Project) {
    setPending(true);
    try {
      // The displaced cut, replacement and revision must commit together.
      await storeDraft(db, project, true);
      restore(project);
      dialog.current?.close();
    } catch (e) {
      if (e instanceof DraftConflict) {
        conflict();
        setMessage('Another tab changed this reel. Save a version here before reloading.');
      } else setMessage('Could not restore this version. Your reel is unchanged.');
    } finally {
      setPending(false);
    }
  }

  const full = list.filter(v => v.kind === 'Saved').length >= versionLimit;
  return <>
    <Button label="Reel versions" icon="save" onPress={() => {
      pause();
      dialog.current?.showModal();
      void update();
    }}><span className="sp-wide">Versions</span></Button>
    <dialog ref={dialog} aria-label="Reel versions" className="sp-versions"
      onKeyDown={e => e.stopPropagation()}
      onCancel={e => { if (pending) e.preventDefault(); }} onClose={() => setList([])}>
      <header>
        <strong>Reel versions</strong>
        <Button label="Close versions" icon="close" disabled={pending} onPress={() => dialog.current?.close()} />
      </header>
      <p>This browser keeps the last {versionLimit} automatic backups and up to {versionLimit} saved versions with media. Restoring backs up the current reel.</p>
      <Button label="Save version" icon="save" disabled={pending || full}
        onPress={() => void update({ save: current })}>Save version</Button>
      <p role="status">{pending ? 'Updating…' : message || (full ? 'Delete a saved version to make room.' : '')}</p>
      {list.map((version, i) => {
        const { kind, time, project } = version;
        const count = project.shots.length;
        return <section key={kind + time}>
          <div>
            {kind} · {new Date(time).toLocaleString()}
            <small>{count} {count === 1 ? 'shot' : 'shots'} · {project.shots[0]?.title || project.shots[0]?.name || 'Empty reel'}
              {project.soundtrack && ' · ' + project.soundtrack.source.name}</small>
          </div>
          <Button label={'Restore version ' + (i + 1)} disabled={pending || !canRestore}
            onPress={() => void apply(project)}>Restore</Button>
          <Button label={'Delete version ' + (i + 1)} icon="close" disabled={pending}
            onPress={() => { if (confirm('Delete this local version?')) void update({ remove: version }); }} />
        </section>;
      })}
    </dialog>
  </>;
}

const logFields = ['Scene', 'Take', 'Camera', 'Notes'] as const;

function ShotLog({ shots, index, active, pause, change }: {
  shots: Shot[];
  index: number;
  active: boolean;
  pause: () => void;
  change: (list: Shot[]) => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [selected, select] = useState<number[]>([]);
  const [open, setOpen] = useState(false);
  const [values, edit] = useState<Shot['log']>({});
  const [clear, remove] = useState<string[]>([]);
  // An index only identifies a shot while the original list is current.
  useEffect(() => { dialog.current?.close(); }, [shots, active]);

  const batch = selected.map(i => shots[i]).filter((s): s is Shot => !!s);
  const bytes = new TextEncoder().encode(Object.values(values ?? {}).join('')).length * batch.length;
  const tooLarge = bytes > 16 * 1024 * 1024;
  function updated(s: Shot) {
    const log = { ...s.log };
    let changed = false;
    for (const key of logFields) {
      const value = values?.[key]?.trim();
      if (clear.includes(key)) {
        if (log[key] !== undefined) {
          delete log[key];
          changed = true;
        }
      } else if (value && value !== log[key]) {
        log[key] = value;
        changed = true;
      }
    }
    return changed ? { ...s, log } : s;
  }
  return <>
    <Button label="Edit shot metadata" icon="write" onPress={() => {
      pause();
      setOpen(true);
      select([index]);
      edit({});
      remove([]);
      dialog.current?.showModal();
    }}>Log</Button>
    <dialog className="sp-versions sp-log" ref={dialog} aria-label="Shot metadata"
      onKeyDown={e => e.stopPropagation()} onClose={() => { setOpen(false); select([]); }}>
      <header>
        <strong>Shot metadata · {batch.length} selected</strong>
        <Button label="Close metadata" icon="close" onPress={() => dialog.current?.close()} />
      </header>
      <div className="sp-log-list">
        {open ? shots.map((s, i) => (
          <label key={i}>
            <input type="checkbox" checked={selected.includes(i)} onChange={e =>
              select(e.target.checked ? [...selected, i] : selected.filter(j => j !== i))} />
            {i + 1} · {s.name}
          </label>
        )) : null}
      </div>
      <p>Blank fields keep existing values. Changes apply only to this reel.</p>
      {logFields.map(key => {
        const current = batch[0]?.log?.[key];
        const mixed = batch.some(s => s.log?.[key] !== current);
        return <section key={key}>
          <label>{key}
            <input type="text" value={values?.[key] ?? (mixed ? '' : current ?? '')} disabled={clear.includes(key)}
              maxLength={key === 'Notes' ? 4096 : 256}
              placeholder={mixed ? 'Mixed values' : 'Empty'}
              onChange={e => edit({ ...values, [key]: e.target.value })} />
          </label>
          <label><input type="checkbox" aria-label={'Clear ' + key} checked={clear.includes(key)}
            onChange={e => remove(e.target.checked ? [...clear, key] : clear.filter(k => k !== key))} />Clear</label>
        </section>;
      })}
      {tooLarge && <p role="alert">Select fewer shots or shorten the text to stay under 16 MiB.</p>}
      <Button label="Apply metadata" disabled={tooLarge || !batch.some(s => updated(s) !== s)}
        onPress={() => {
          const targets = new Set(selected);
          change(shots.map((s, i) => targets.has(i) ? updated(s) : s));
          dialog.current?.close();
        }}>Apply</Button>
    </dialog>
  </>;
}
