import type { Layer } from "./splice-motion";
export type Shot = {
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
};
export const length = (s: Shot) => s.end - s.start;
export function shot(source: File | number, name: string, duration: number, title = ''): Shot {
  return { source, name, duration, title, start: 0, end: duration, gain: 1, saturation: 1, exposure: 1 };
}

export function locate(shots: Shot[], time: number) {
  let offset = 0;
  for (let i = 0; i < shots.length; i++) {
    const item = shots[i]!;
    if (time < offset + length(item) || i === shots.length - 1) {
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
];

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
};
export type Project = { shots: Shot[]; soundtrack: Soundtrack | null };
// Each open editor owns a connection. Keep the revision separate from the
// existing reel format so legacy arrays and projects remain readable.
type Session = { revision?: string; project?: Project; firstEdit: boolean };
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
      };
    }
    tx.oncomplete = () => {
      if (conflict) return reject(new DraftConflict());
      const raw = save ?? request?.result;
      const project = Array.isArray(raw) ? { shots: raw, soundtrack: null } : raw;
      sessions.set(db, { revision: next ?? revision.result, project, firstEdit: !save });
      resolve(project);
    };
    tx.onabort = () => reject(tx.error);
  });
}

// The monitor and encoder always apply the same grade, before the graphics pass.
export function grade(s?: Shot) {
  return `brightness(${s?.exposure ?? 1}) saturate(${s?.saturation ?? 1}) contrast(${s?.contrast ?? 1}) hue-rotate(${s?.hue ?? 0}deg)`;
}
