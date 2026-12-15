import type { HistoryEntry } from './folio-document.web';

export type Draft = { id: string; name: string; edits: HistoryEntry[]; cursor: number; updated: number; page: number; zoom?: number };
type RecordSummary = Pick<Draft, 'id' | 'name' | 'updated'>;

// Persist the input PDF once. Subsequent edits update only its history and compact index.
async function transaction<T>(mode: IDBTransactionMode, work: (tx: IDBTransaction) => () => T): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const req = indexedDB.open('forge.folio.drafts', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('index');
      req.result.createObjectStore('history');
      req.result.createObjectStore('bytes');
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      const db = req.result;
      try {
        const tx = db.transaction(['index', 'history', 'bytes'], mode);
        tx.onabort = () => reject(tx.error);
        try {
          const result = work(tx);
          tx.oncomplete = () => resolve(result());
        } catch (error) {
          tx.abort();
          reject(error);
        }
      } catch (error) { reject(error); }
      finally { db.close(); }
    };
  });
}

export function listDrafts() {
  return transaction('readonly', tx => {
    const entries = tx.objectStore('index').getAll() as IDBRequest<RecordSummary[]>;
    return () => entries.result.sort((a, b) => b.updated - a.updated);
  });
}

// Compare inside the same transaction as the writes. A missing revision means
// a brand-new draft, never permission to recreate a deleted draft.
function changeDraft(id: string, expected: number | undefined, write: (tx: IDBTransaction) => void) {
  return transaction('readwrite', tx => {
    const current = tx.objectStore('index').get(id) as IDBRequest<RecordSummary | undefined>;
    let changed = false;
    current.onsuccess = () => {
      if (current.result?.updated !== expected) return;
      write(tx);
      changed = true;
    };
    return () => changed;
  });
}

export function draftWriter(id: string, bytes: Uint8Array, revision?: number) {
  // A newer edit may arrive while IndexedDB is committing the previous one.
  let pending = Promise.resolve();
  return (changes: Omit<Draft, 'id' | 'updated'>) => {
    const save = pending.then(async () => {
      const updated = Math.max(Date.now(), (revision ?? 0) + 1);
      const ok = await changeDraft(id, revision, tx => {
        if (revision === undefined) tx.objectStore('bytes').add(bytes, id);
        tx.objectStore('index').put({ id, name: changes.name, updated }, id);
        tx.objectStore('history').put({ ...changes, id, updated }, id);
      });
      if (ok) revision = updated;
      return ok;
    });
    pending = save.then(() => {}, () => {});
    return save;
  };
}

export function readDraft(id: string) {
  return transaction('readonly', tx => {
    const input = tx.objectStore('bytes').get(id) as IDBRequest<Uint8Array>;
    const changes = tx.objectStore('history').get(id) as IDBRequest<Draft>;
    return () => ({ bytes: input.result, changes: changes.result });
  });
}

export function deleteDraft(id: string, updated: number) {
  return changeDraft(id, updated, tx => {
    for (const name of ['index', 'history', 'bytes']) tx.objectStore(name).delete(id);
  });
}
