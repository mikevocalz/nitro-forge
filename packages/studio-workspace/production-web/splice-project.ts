import type { Layer } from "./splice-motion";
export type Shot = {
  name: string;
  source: File | number;
  duration: number;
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
export function storeDraft(db: IDBDatabase, save?: Project) {
  return new Promise<Project | Shot[] | undefined>((resolve, reject) => {
    const tx = db.transaction('projects', save ? 'readwrite' : 'readonly');
    const store = tx.objectStore('projects');
    const request = save ? store.put(save, 'current') : store.get('current');
    tx.oncomplete = () => resolve(save || request.result);
    tx.onabort = () => reject(tx.error);
  });
}

// The monitor and encoder always apply the same grade, before the graphics pass.
export function grade(s?: Shot) {
  return `brightness(${s?.exposure ?? 1}) saturate(${s?.saturation ?? 1}) contrast(${s?.contrast ?? 1}) hue-rotate(${s?.hue ?? 0}deg)`;
}
