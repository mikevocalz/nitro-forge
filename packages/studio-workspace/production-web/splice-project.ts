export type Shot = {
  name: string;
  source: File | number;
  duration: number;
  start: number;
  end: number;
  gain: number;
  saturation: number;
  exposure: number;
  title: string;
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
const revisions = new WeakMap<IDBDatabase, string | undefined>();
export class DraftConflict extends Error {}

export function storeDraft(db: IDBDatabase, save?: Project) {
  return new Promise<Project | Shot[] | undefined>((resolve, reject) => {
    const tx = db.transaction('projects', save ? 'readwrite' : 'readonly');
    const store = tx.objectStore('projects');
    const revision = store.get('revision');
    const request = save ? undefined : store.get('current');
    const next = save ? Array.from(crypto.getRandomValues(new Uint32Array(4))).join("-") : undefined;
    let conflict = false;
    if (save) {
      // IDB serializes overlapping readwrite transactions. Compare here, after
      // earlier saves on this connection have had a chance to commit.
      revision.onsuccess = () => {
        if (!revisions.has(db) || revisions.get(db) !== revision.result) {
          conflict = true;
          return;
        }
        store.put(save, 'current');
        store.put(next, 'revision');
      };
    }
    tx.oncomplete = () => {
      if (conflict) return reject(new DraftConflict());
      revisions.set(db, next ?? revision.result);
      resolve(save ?? request?.result);
    };
    tx.onabort = () => reject(tx.error);
  });
}
