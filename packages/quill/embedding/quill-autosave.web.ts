import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { useWordCraftBridge, useWordCraftCanvas, useWordCraftFrameRef, type WordCraftPageApi } from './wordcraft-bridge.web';
import { deleteDraft, saveVersion } from './quill-draft-store.web';
import { clearUnsaved, clock, isFull, keepStorage, markUnsaved, onLeave, withFrames } from '../../studio-workspace/office-web/unsaved.web';

const preference = 'nitro-quill.autosave';
const prefix = 'quill-recovery-';
type Host = {
  wordcraft?: WordCraftPageApi;
  showSaveFilePicker?(options: { suggestedName: string }): Promise<{
    createWritable(): Promise<{ write(data: ArrayBuffer): Promise<void>; close(): Promise<void> }>;
  }>;
};
type EventData = { origin: string; source: unknown; data?: { type?: string; name?: string; bytes?: unknown } };
type Leaving = { preventDefault(): void; returnValue: string };
type Browser = {
  Blob: new (data: ArrayBuffer[], options: { type: string }) => Blob;
  addEventListener(type: 'beforeunload', fn: (event: Leaving) => void): void;
  removeEventListener(type: 'beforeunload', fn: (event: Leaving) => void): void;
  location: { origin: string };
  crypto: { randomUUID(): string; subtle: { digest(name: string, bytes: ArrayBuffer): Promise<ArrayBuffer> } };
  localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  document: { createElement(name: 'a'): { href: string; download: string; click(): void } };
  addEventListener(type: 'message', fn: (event: EventData) => void): void;
  removeEventListener(type: 'message', fn: (event: EventData) => void): void;
  dispatchEvent(event: Event): void;
};
const browser = globalThis as unknown as Browser;

async function writeFile(host: Host, name: string, bytes: ArrayBuffer) {
  if (host.showSaveFilePicker) {
    try {
      const handle = await host.showSaveFilePicker({ suggestedName: name });
      const writer = await handle.createWritable();
      await writer.write(bytes);
      await writer.close();
      return;
    } catch (cause) {
      // A postMessage may arrive after the browser's activation window.
      if ((cause as Error).name !== 'SecurityError') throw cause;
    }
  }
  const url = URL.createObjectURL(new browser.Blob([bytes], { type: 'application/octet-stream' }));
  const link = browser.document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

/** Request a DOCX copy through WordCraft's same-origin host transport. Only an
 * exact pending name can become a draft. Explicit saves remain user files. */
export function useAutoSave(report: (message: string) => void) {
  const frame = useWordCraftFrameRef();
  const bridge = useWordCraftBridge();
  const canvas = useWordCraftCanvas();
  const active = canvas.documents.find(doc => doc.active);
  const id = active?.id;
  const [enabled, setEnabled] = useState(() => {
    try { return browser.localStorage.getItem(preference) !== 'off'; } catch { return true; }
  });
  const [status, setStatus] = useState<{ id: number; text: string }>();
  const pending = useRef(new Map<string, (bytes: ArrayBuffer) => void>());
  const keys = useRef(new Map<number, string>());
  const hashes = useRef(new Map<number, string>());
  const saving = useRef(Promise.resolve());
  const generation = useRef(0);
  const expired = useRef(new Set<string>());
  const writes = useRef(0);
  const [failed, setFailed] = useState<{ name: string; bytes: ArrayBuffer }[]>([]);
  const [writing, setWriting] = useState(false);
  const failures = useRef(0);
  const saved = useRef(new Map<number, number>());
  const savedAt = useRef(new Map<number, number>());
  /** Opened from a recovery offer and not downloaded since, although the editor calls them unchanged. */
  const recovered = useRef(new Set<number>());
  const [failure, setFailure] = useState<{ id: number; full: boolean; savedAt: number | undefined }>();
  const done = (doc: number) => {
    const at = savedAt.current.get(doc);
    if (at) setStatus({ id: doc, text: 'Saved ' + clock(at) });
  };
  const settled = (doc: number) => {
    recovered.current.delete(doc);
    const key = keys.current.get(doc);
    if (key) clearUnsaved('quill', key);
  };
  const activeId = useRef(id);
  activeId.current = id;
  const lastDirty = useRef(false);
  const first = useRef(0);
  const input = useSyncExternalStore(bridge.store.subscribe, () => bridge.store.get().editRevision, () => 0);
  const current = () => (frame.current as unknown as { contentWindow?: Host } | null)?.contentWindow;
  async function deliver(host: Host, name: string, bytes: ArrayBuffer) {
    writes.current++;
    setWriting(true);
    try {
      await writeFile(host, name, bytes);
      if (activeId.current !== undefined && /\.(docx|docm|dotx|odt|rtf)$/i.test(name)) settled(activeId.current);
    }
    catch (error) {
      failures.current++;
      setFailed(files => [...files, { name, bytes }]);
      report((error as Error)?.name === 'AbortError' ? 'Save cancelled. Retry from Export.' : 'Could not write this file. Retry from Export.');
    } finally {
      writes.current--;
      setWriting(writes.current > 0);
    }
  }
  const retry = () => {
    const host = current();
    if (!host || !failed[0]) return;
    failures.current--;
    setFailed(files => files.slice(1));
    void deliver(host, failed[0].name, failed[0].bytes);
  };
  useEffect(() => {
    const warn = (event: Leaving) => {
      if (writes.current || failures.current || pending.current.size || lastDirty.current ||
          bridge.store.get().canvas.documents.some(item => item.dirty)) {
        event.preventDefault();
        event.returnValue = '';
      }
    };
    const receive = (event: EventData) => {
      const host = current();
      if (!host || event.source !== host || event.origin !== browser.location.origin) return;
      if (event.data?.type === 'wordcraft:dirty') {
        lastDirty.current = (event.data as { dirty?: boolean }).dirty === true;
        return;
      }
      if (event.data?.type !== 'wordcraft:save') return;
      const { name, bytes } = event.data;
      if (!name || !(bytes instanceof ArrayBuffer)) return;
      const resolve = pending.current.get(name);
      if (resolve) { resolve(bytes); return; }
      if (!expired.current.delete(name)) void deliver(host, name, bytes);
    };
    browser.addEventListener('message', receive);
    browser.addEventListener('beforeunload', warn);
    return () => {
      generation.current++;
      browser.removeEventListener('message', receive);
      browser.removeEventListener('beforeunload', warn);
    };
  }, [frame, bridge, report]);

  async function snapshot(doc: number, title: string, epoch: number, edit: number) {
    const editor = current()?.wordcraft;
    const valid = () => generation.current === epoch && current()?.wordcraft === editor;
    if (!editor || !valid()) return;
    const before = await editor.uiInspect({}) as { document: number; dirty: boolean };
    if (before.document !== doc || !before.dirty) return;
    if (saved.current.get(doc) === edit && valid()) {
      done(doc);
      return;
    }
    const info = await editor.execute('file.info', {}) as { encrypted: boolean };
    if (info.encrypted !== false) {
      setStatus({ id: doc, text: 'Protected · Save manually' });
      return;
    }
    const state = await editor.uiInspect({}) as { document: number; dirty: boolean };
    if (!valid() || state.document !== doc || !state.dirty) return;
    const version = browser.crypto.randomUUID();
    const path = prefix + version + '.docx';
    let timer: ReturnType<typeof setTimeout> | undefined;
    const copy = new Promise<ArrayBuffer>((resolve, reject) => {
      pending.current.set(path, resolve);
      timer = setTimeout(() => {
        expired.current.add(path);
        reject(new Error('Timed out saving draft'));
      }, 20000);
    });
    try {
      const [bytes] = await Promise.all([copy, editor.execute('file.saveAs', { path, copy: true })]);
      const after = await editor.uiInspect({}) as { document: number };
      if (!valid() || after.document !== doc) return;
      if (new Uint8Array(bytes)[0] !== 0x50 || new Uint8Array(bytes)[1] !== 0x4b) throw new Error('Invalid DOCX');
      const digest = new Uint8Array(await browser.crypto.subtle.digest('SHA-256', bytes)).join('.');
      if (!valid()) return;
      if (hashes.current.get(doc) !== digest) {
        const docKey = keys.current.get(doc) ?? browser.crypto.randomUUID();
        keys.current.set(doc, docKey);
        await saveVersion({ id: version, docKey, title, timestamp: Date.now(), bytes });
        hashes.current.set(doc, digest);
        markUnsaved('quill', docKey);
        keepStorage();
        browser.dispatchEvent(new Event('quill:drafts'));
      }
      savedAt.current.set(doc, Date.now());
      setFailure(undefined);
      if (valid() && bridge.currentEdit() === edit) {
        saved.current.set(doc, edit);
        done(doc);
      }
    } finally {
      clearTimeout(timer);
      pending.current.delete(path);
    }
  }

  const flush = async () => {
    if (!enabled || !active) return;
    const epoch = generation.current;
    const edit = bridge.currentEdit();
    first.current = 0;
    saving.current = saving.current.then(() => snapshot(active.id, active.title, epoch, edit)).catch((cause: unknown) => {
      if (epoch !== generation.current) return;
      setStatus({ id: active.id, text: 'Not saved' });
      setFailure({ id: active.id, full: isFull(cause), savedAt: savedAt.current.get(active.id) });
    });
    await saving.current;
  };
  const latest = useRef(flush);
  latest.current = flush;
  // Nothing runs after a page is closed or an app is put away, so store the last edits first.
  useEffect(() => {
    const element = frame.current as unknown as Element | null;
    if (!element) return;
    return onLeave(element, () => {
      const host = current();
      const { canvas: now } = bridge.store.get();
      if (host && now.dirty && !now.dialogs.length) void withFrames(host as unknown as Window, () => latest.current());
    });
  }, [frame, bridge]);
  useEffect(() => {
    if (!failure || !enabled) return;
    const timer = setTimeout(() => { void latest.current(); }, 15000);
    return () => clearTimeout(timer);
  }, [failure, enabled]);
  useEffect(() => {
    if (id !== undefined && !canvas.dirty && canvas.ready && savedAt.current.has(id) && !recovered.current.has(id)) settled(id);
  }, [id, canvas.dirty, canvas.ready]);
  /** Goes on saving a recovered document under its own history. */
  const adopt = async (docKey: string, timestamp: number) => {
    const { document: doc } = await current()!.wordcraft!.uiInspect({}) as { document: number };
    keys.current.set(doc, docKey);
    savedAt.current.set(doc, timestamp);
    recovered.current.add(doc);
    markUnsaved('quill', docKey);
    done(doc);
  };
  const remove = async (key: string) => {
    generation.current++;
    await saving.current;
    await deleteDraft(key);
    clearUnsaved('quill', key);
    for (const [doc, value] of keys.current) {
      if (value === key) {
        keys.current.delete(doc);
        hashes.current.delete(doc);
        saved.current.delete(doc);
        setStatus(previous => previous?.id === doc ? undefined : previous);
      }
    }
  };
  useEffect(() => {
    if (!enabled || !canvas.dirty || id === undefined || canvas.dialogs.length || canvas.backstage) return;
    if (saved.current.get(id) === input) return;
    const start = first.current ||= Date.now();
    setStatus({ id, text: 'Saving…' });
    const timer = setTimeout(() => { void flush(); }, Math.min(1200, Math.max(0, start + 5000 - Date.now())));
    return () => clearTimeout(timer);
  }, [id, enabled, canvas.dirty, canvas.backstage, canvas.dialogs.length, input]);
  const toggle = () => {
    try { browser.localStorage.setItem(preference, enabled ? 'off' : 'on'); } catch { /* Session only. */ }
    generation.current++;
    setEnabled(!enabled);
  };
  const label = failed.length ? 'Save failed · Retry in Export' : writing ? 'Writing file…'
    : canvas.dirty ? (enabled && status && status.id === id ? status.text : 'Unsaved changes')
    : id !== undefined && recovered.current.has(id) && status?.id === id ? status.text
    : active?.path ? 'Saved' : 'Not saved yet';
  return { enabled, toggle, label, flush, remove, retry, adopt, failure: canvas.dirty && failure?.id === id ? failure : undefined, retryName: failed[0]?.name };
}
export type AutoSave = ReturnType<typeof useAutoSave>;
