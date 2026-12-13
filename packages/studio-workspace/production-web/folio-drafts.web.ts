import type { Edit } from './folio-document.web';

export type Draft = { id: string; name: string; edits: Edit[]; cursor: number; updated: number; page: number };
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

export function saveDraft(draft: Draft, bytes: Uint8Array) {
  return transaction('readwrite', tx => {
    const { id, name, updated } = draft;
    const inputs = tx.objectStore('bytes');
    const check = inputs.count(id);
    check.onsuccess = () => { if (!check.result) inputs.put(bytes, id); };
    tx.objectStore('index').put({ id, name, updated }, id);
    tx.objectStore('history').put(draft, id);
    return () => undefined;
  });
}

export function readDraft(id: string) {
  return transaction('readonly', tx => {
    const input = tx.objectStore('bytes').get(id) as IDBRequest<Uint8Array>;
    const changes = tx.objectStore('history').get(id) as IDBRequest<Draft>;
    return () => ({ bytes: input.result, changes: changes.result });
  });
}

export function deleteDraft(id: string) {
  return transaction('readwrite', tx => {
    for (const name of ['index', 'history', 'bytes']) tx.objectStore(name).delete(id);
    return () => undefined;
  });
}
