/** Recovery snapshots stay on this origin. The library reads only the small index records. */
export type DraftVersion = { id: string; docKey: string; title: string; timestamp: number; bytes: ArrayBuffer };
type Metadata = Omit<DraftVersion, 'bytes'>;

// Expo also checks web entry points against its DOM-free native tsconfig.
type Request<T> = { result: T; onsuccess: () => void };
type Store = {
  put(value: Metadata | ArrayBuffer, key?: string): void;
  get(key: string): Request<unknown>;
  delete(key: string): void;
  getAll(): Request<Metadata[]>;
  index(name: string): { getAll(key: string): Request<Metadata[]> };
};
type Transaction = {
  objectStore(name: string): Store;
  error: Error | null;
  abort(): void;
  onabort: () => void;
  oncomplete: () => void;
};
type Database = {
  createObjectStore(name: string, options?: { keyPath: string }): { createIndex(name: string, path: string): void };
  transaction(names: string[], mode: 'readonly' | 'readwrite'): Transaction;
  close(): void;
};
type Open = Request<Database> & {
  error: Error | null;
  onupgradeneeded: () => void;
  onerror: () => void;
  onblocked: () => void;
};

const metadata = 'versions';
const content = 'content';
const newest = (a: Metadata, b: Metadata) => b.timestamp - a.timestamp;

/** Queue requests synchronously and resolve only after the entire transaction commits. */
function access<T>(names: string[], mode: 'readonly' | 'readwrite', enqueue: (tx: Transaction) => () => T): Promise<T> {
  return new Promise((resolve, reject) => {
    const factory = (globalThis as unknown as { indexedDB?: { open(name: string, version: number): Open } }).indexedDB;
    if (!factory) throw new Error('This browser does not support local draft storage.');
    const request = factory.open('nitro-quill.drafts', 1);
    let blocked = false;
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Close other Quill tabs and try accessing local drafts again.'));
    };
    request.onerror = () => reject(request.error);
    request.onupgradeneeded = () => {
      request.result.createObjectStore(metadata, { keyPath: 'id' }).createIndex('docKey', 'docKey');
      request.result.createObjectStore(content);
    };
    request.onsuccess = () => {
      const db = request.result;
      let tx: Transaction | undefined;
      try {
        if (blocked) return;
        tx = db.transaction(names, mode);
        const transaction = tx;
        transaction.onabort = () => reject(transaction.error ?? new Error('Local draft transaction aborted.'));
        const result = enqueue(transaction);
        transaction.oncomplete = () => {
          try { resolve(result()); } catch (error) { reject(error); }
        };
      } catch (error) {
        reject(error);
        tx?.abort();
      } finally {
        // close() waits for active transactions and avoids locking out another tab's upgrade.
        db.close();
      }
    };
  });
}

/** Insertion and pruning share a write lock, including across tabs. */
function update(docKey: string, version?: DraftVersion): Promise<void> {
  return access([metadata, content], 'readwrite', tx => {
    const versions = tx.objectStore(metadata);
    const bytes = tx.objectStore(content);
    if (version) {
      const { id, title, timestamp } = version;
      versions.put({ id, docKey, title, timestamp });
      bytes.put(version.bytes, id);
    }
    const list = versions.index('docKey').getAll(docKey);
    list.onsuccess = () => {
      const entries = list.result.sort((a, b) => newest(a, b)
        || Number(b.id === version?.id) - Number(a.id === version?.id));
      for (const { id } of entries.slice(version ? 5 : 0)) {
        versions.delete(id);
        bytes.delete(id);
      }
    };
    return () => undefined;
  });
}

export function saveVersion(version: DraftVersion): Promise<void> {
  return update(version.docKey, version);
}

export function listVersions(): Promise<Metadata[]> {
  return access([metadata], 'readonly', tx => {
    const list = tx.objectStore(metadata).getAll();
    return () => list.result.sort(newest);
  });
}

export function readVersion(id: string): Promise<DraftVersion | undefined> {
  return access([metadata, content], 'readonly', tx => {
    const entry = tx.objectStore(metadata).get(id);
    const bytes = tx.objectStore(content).get(id);
    return () => entry.result && bytes.result instanceof ArrayBuffer
      ? { ...entry.result as Metadata, bytes: bytes.result } : undefined;
  });
}

export function deleteDraft(docKey: string): Promise<void> {
  return update(docKey);
}
