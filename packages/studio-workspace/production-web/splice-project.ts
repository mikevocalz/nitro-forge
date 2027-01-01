import type { Layer } from "./splice-motion";
import type { Captions } from "./splice-captions";
export type Shot = {
  /** Missing in reels saved before captions. `withIds` fills it in. */
  id?: string;
  name: string;
  source: File | number;
  duration: number;
  log?: Partial<Record<"Scene" | "Take" | "Camera" | "Notes", string>>;
  start: number;
  end: number;
  gain: number;
  saturation: number;
  contrast?: number;
  hue?: number;
  exposure: number;
  title: string;
  motion?: Layer[];
  hidden?: boolean;
  /** How the picture meets a frame of another shape. Missing means fit. */
  fill?: boolean;
  /** Which part a filled picture keeps, 0 to 1 from the left and top. */
  cropX?: number;
  cropY?: number;
  fadeIn?: number;
  fadeOut?: number;
  /** Volume keys in source seconds, like motion keys. They replace `gain`. */
  volume?: { at: number; gain: number }[];
};
/** Time a shot takes in the sequence. Hidden shots take none. */
export const length = (s: Shot) => s.hidden ? 0 : s.end - s.start;
export const visible = (shots: Shot[]) => shots.filter(s => !s.hidden);
export const duration = (shots: Shot[]) => shots.reduce((n, s) => n + length(s), 0);

/** The web reel exports at 30 fps. Cuts use its sequence grid, not source time. */
export const REEL_FPS = 30;
export const snapFrame = (seconds: number) => Math.round(seconds * REEL_FPS) / REEL_FPS;
export const shotCutAt = (shot: Shot, offset: number, seconds: number) =>
  shot.start + (snapFrame(seconds) - offset);

export const newId = () => Array.from(crypto.getRandomValues(new Uint32Array(2)), n => n.toString(36)).join('');

/** Captions name the shot they sit on, so every shot in a reel needs its own id. */
export function withIds(shots: Shot[]) {
  const seen = new Set<string>();
  return shots.map(s => {
    const id = s.id && !seen.has(s.id) ? s.id : newId();
    seen.add(id);
    return id === s.id ? s : { ...s, id };
  });
}

/** Clip volume at a source time: the keys or the level, then the fades at the cut. */
export function clipGain(s: Shot, at: number) {
  let gain = s.gain;
  const keys = s.volume;
  if (keys?.length) {
    const next = keys.findIndex(k => k.at >= at);
    const b = keys[next < 0 ? keys.length - 1 : next]!;
    const a = next > 0 ? keys[next - 1]! : b;
    gain = a === b ? b.gain : a.gain + (b.gain - a.gain) * (at - a.at) / (b.at - a.at);
  }
  // Fades longer than the cut share it, so neither one starts part-way.
  const span = s.end - s.start, fades = (s.fadeIn ?? 0) + (s.fadeOut ?? 0);
  const scale = fades > span ? span / fades : 1;
  if (s.fadeIn) gain *= Math.min(1, Math.max(0, at - s.start) / (s.fadeIn * scale));
  if (s.fadeOut) gain *= Math.min(1, Math.max(0, s.end - at) / (s.fadeOut * scale));
  return Math.min(1, Math.max(0, gain));
}
export const audible = (s: Shot) => s.volume?.length ? s.volume.some(k => k.gain > 0) : s.gain > 0;

export const aspects = ['16:9', '9:16', '1:1', '4:5'] as const;
export type Aspect = typeof aspects[number];
/** Output pixels. 720p and 1080p name the short side, so a vertical 1080p is 1080 wide. */
export function frameSize(aspect: Aspect = '16:9', side = 720) {
  const [w, h] = aspect.split(':').map(Number) as [number, number];
  const unit = side / Math.min(w, h);
  return { width: Math.round(w * unit), height: Math.round(h * unit) };
}
export function shot(source: File | number, name: string, duration: number, title = ''): Shot {
  return { source, name, duration, title, start: 0, end: duration, gain: 1, saturation: 1, exposure: 1 };
}

export function locate(shots: Shot[], time: number) {
  let offset = 0;
  const last = shots.reduce((n, s, i) => s.hidden ? n : i, -1);
  for (let i = 0; i <= last; i++) {
    const item = shots[i]!;
    if (item.hidden) continue;
    if (time < offset + length(item) || i === last) {
      return { index: i, item, offset, local: Math.min(item.end, item.start + Math.max(0, time - offset)) };
    }
    offset += length(item);
  }
  return undefined;
}

export const sample = [
  shot(0, 'Afterglow', 6, 'S O L S T I C E'),
  shot(1, 'North ridge', 4),
  shot(2, 'Blue hour', 5, 'A film by Splice'),
].map((s, i) => ({ ...s, id: 'sample-' + i }));

export function openDraft() {
  return new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('nf.splice.reel.v1', 1);
    req.onupgradeneeded = () => req.result.createObjectStore('projects');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export type Soundtrack = {
  source: File;
  duration: number;
  start: number;
  end: number;
  gain: number;
  offset: number;
  mute: boolean;
  fade: number;
  /** Tempo and the first beat, in source seconds. */
  beat?: { bpm: number; phase: number; from: 'Cadence' | 'audio' };
};
export type Project = { shots: Shot[]; soundtrack: Soundtrack | null; captions?: Captions | undefined; aspect?: Aspect | undefined };
// Each open editor owns a connection. Keep the revision separate from the
// existing reel format so legacy arrays and projects remain readable.
type Session = { savedAt?: number | undefined; revision?: string; project?: Project | undefined; firstEdit: boolean };
const sessions = new WeakMap<IDBDatabase, Session>();
export class DraftConflict extends Error {}

export const versionLimit = 5;
type Kind = 'Automatic' | 'Saved';
export type ReelVersion = { kind: Kind; time: number; project: Project };
const range = (kind: Kind) => IDBKeyRange.bound([kind, 0], [kind, Infinity]);

// Array keys are separate from the original string keys. Query just the keys
// when pruning so large video files are never read back on ordinary edits.
function appendVersion(store: IDBObjectStore, kind: Kind, project: Project) {
  const keys = store.getAllKeys(range(kind));
  keys.onsuccess = () => {
    const rows = keys.result as [Kind, number][];
    if (rows.length >= versionLimit) {
      if (kind === 'Saved') {
        store.transaction.abort();
        return;
      }
      store.delete(rows[0]!);
    }
    const time = Math.max(Date.now(), (rows.at(-1)?.[1] ?? 0) + 1);
    store.add({ kind, time, project }, [kind, time]);
  };
}

export function versions(db: IDBDatabase, action?: { save: Project } | { remove: ReelVersion }) {
  return new Promise<ReelVersion[]>((resolve, reject) => {
    const tx = db.transaction('projects', action ? 'readwrite' : 'readonly');
    const store = tx.objectStore('projects');
    if (action && 'save' in action) appendVersion(store, 'Saved', action.save);
    if (action && 'remove' in action) store.delete([action.remove.kind, action.remove.time]);
    // Wait for the append's keys callback to queue its write before listing.
    const automatic = store.getAll(range('Automatic'));
    let saved: IDBRequest<ReelVersion[]>;
    automatic.onsuccess = () => { saved = store.getAll(range('Saved')); };
    tx.oncomplete = () => resolve([...saved.result, ...automatic.result].sort((a, b) => b.time - a.time));
    tx.onabort = () => reject(tx.error);
  });
}

export function storeDraft(db: IDBDatabase, save?: Project, restoring = false) {
  return new Promise<Project | undefined>((resolve, reject) => {
    const tx = db.transaction('projects', save ? 'readwrite' : 'readonly');
    const store = tx.objectStore('projects');
    const revision = store.get('revision');
    const stamp = store.get('savedAt');
    const now = Date.now();
    const request = save ? undefined : store.get('current');
    const next = save ? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-') : undefined;
    let conflict = false;
    if (save) {
      // IDB serializes overlapping writes. Compare here after earlier saves commit.
      revision.onsuccess = () => {
        const session = sessions.get(db);
        if (!session || session.revision !== revision.result) {
          conflict = true;
          return;
        }
        const prev = session.project;
        if (prev && (session.firstEdit || restoring || prev.shots.length > save.shots.length ||
            (prev.soundtrack && prev.soundtrack.source !== save.soundtrack?.source))) {
          appendVersion(store, 'Automatic', prev);
        }
        store.put(save, 'current');
        store.put(next, 'revision');
        store.put(now, 'savedAt');
      };
    }
    tx.oncomplete = () => {
      if (conflict) return reject(new DraftConflict());
      const raw = save ?? request?.result;
      const project: Project | undefined = Array.isArray(raw) ? { shots: raw, soundtrack: null } : raw;
      sessions.set(db, { savedAt: save ? now : stamp.result, revision: next ?? revision.result, project, firstEdit: !save });
      resolve(project);
    };
    tx.onabort = () => reject(tx.error);
  });
}

/** When this reel was last written. Undefined for reels saved before the time was kept. */
export const savedAt = (db: IDBDatabase | null) => db ? sessions.get(db)?.savedAt : undefined;

// The monitor and encoder always apply the same grade, before the graphics pass.
export function grade(s?: Shot) {
  return `brightness(${s?.exposure ?? 1}) saturate(${s?.saturation ?? 1}) contrast(${s?.contrast ?? 1}) hue-rotate(${s?.hue ?? 0}deg)`;
}
