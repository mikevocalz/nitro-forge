import { useEffect, useRef, useState } from 'react';
import { saveVersion, deleteDraft } from '../../quill/embedding/quill-draft-store.web';
import type { OfficeAdapter, OfficeState } from './contract';

export function download(name: string, bytes: ArrayBuffer) {
  const link = document.createElement('a');
  link.download = name.replace(/[/\\]/g, '-');
  link.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }));
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
}

const uniqueKey = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const identity = (s: OfficeState) => String(s.docId ?? s.title);
const stem = (s: OfficeState) => s.title.replace(/\.(xlsx|pptx|deckcraft|csv|tsv|json)$/i, '') || 'Untitled';
type Draft = { key: string; digest?: string; status?: string };

/** Only one operation can change the active document during a capture. The
 * editor can still receive keyboard input, so check its identity again after
 * serialization and queue a new capture if the user continued typing. */
export function useSession(app: OfficeAdapter, percent = 100) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<OfficeState>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const pref = 'nitro-' + app.id + '.autosave';
  const [enabled, setEnabled] = useState(() => {
    try { return localStorage.getItem(pref) !== 'off'; } catch { return true; }
  });
  const auto = useRef(enabled);
  const drafts = useRef(new Map<string, Draft>());
  const flush = useRef<(win: Window, before: OfficeState) => Promise<void>>(async () => {});
  const manual = useRef(false);
  const capture = useRef<Promise<void> | null>(null);
  const pdf = useRef(0);
  const scale = useRef(percent);
  scale.current = percent;
  const refresh = useRef<() => void>(() => {});
  const report = (e: unknown) => setError(e instanceof Error ? e.message : String(e));

  function toggle() {
    auto.current = !auto.current;
    setEnabled(auto.current);
    try { localStorage.setItem(pref, auto.current ? 'on' : 'off'); }
    catch { setError('The AutoSave setting will last only for this session.'); }
    refresh.current();
  }

  useEffect(() => {
    let closed = false, connected = false, inspecting = false, dirty = false;
    let previous: OfficeState | undefined, owner: Window | undefined;
    let lastInput = 0, lastChange = 0, pending = false;
    const started = Date.now();
    const prefix = app.id === 'tally' ? 'gridcraft:' : 'deckcraft:';
    function onMessage(e: MessageEvent) {
      if (!frame.current || e.source !== frame.current.contentWindow || e.origin !== location.origin) return;
      const data = e.data;
      if (data?.type === prefix + 'failed') setError(data.error || 'The editor could not start.');
      if (data?.type === prefix + 'dirty') dirty = !!data.dirty;
      if (data?.type === prefix + 'save' && data.bytes instanceof ArrayBuffer && typeof data.name === 'string') {
        // GridCraft also returns the PDF bytes to the initiating call.
        if (app.id === 'tally' && /\.pdf$/i.test(data.name) && Date.now() < pdf.current) {
          pdf.current = 0;
          return;
        }
        download(data.name, data.bytes);
      }
    }
    function onLeave(e: BeforeUnloadEvent) {
      if (!dirty && !previous?.dirty && !previous?.editing && !manual.current && !capture.current) return;
      e.preventDefault();
      e.returnValue = '';
    }
    function mark() {
      lastInput++;
      lastChange = Date.now();
      pending = true;
    }
    refresh.current = mark;
    function watch(win: Window, add: boolean) {
      for (const type of ['keydown', 'input', 'compositionend', 'paste', 'cut', 'pointerup', 'drop']) {
        if (add) win.addEventListener(type, mark, true);
        else win.removeEventListener(type, mark, true);
      }
    }
    async function save(win: Window, before: OfficeState, draft: Draft) {
      const input = lastInput;
      setStatus('Saving…');
      try {
        const bytes = (await (app.localSnapshot ?? app.snapshot)(win)).slice().buffer;
        if (!bytes.byteLength) throw new Error('The editor returned an empty file.');
        const after = await app.inspect(win);
        if (closed || !auto.current || identity(after) !== identity(before)) return;
        const digest = crypto.subtle
          ? Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))).join(',')
          : uniqueKey();
        if (draft.digest !== digest) {
          await saveVersion({ id: uniqueKey(), docKey: draft.key, title: stem(before),
            bytes, timestamp: Date.now() }, app.id);
          draft.digest = digest;
        }
        if (input === lastInput && before.revision === after.revision) {
          draft.status = 'Saved in browser';
          setStatus(draft.status);
        } else pending = true;
      } catch {
        draft.status = 'AutoSave failed';
        setStatus(draft.status);
        setError('Could not save a local version. Download a copy and check browser storage.');
      }
    }
    function forDocument(id: string) {
      let draft = drafts.current.get(id);
      if (!draft) {
        draft = { key: uniqueKey() };
        drafts.current.set(id, draft);
      }
      return draft;
    }
    flush.current = async (win, before) => {
      if (before.editing) throw new Error('Finish editing the current cell or dialog before switching files.');
      if (!auto.current || !before.dirty) return;
      const draft = forDocument(identity(before));
      if (!pending && draft.status === 'Saved in browser' && previous?.revision === before.revision) return;
      await save(win, before, draft);
      if (draft.status !== 'Saved in browser') throw new Error('Save a copy before switching files or turn off AutoSave.');
    };
    async function poll() {
      const win = frame.current?.contentWindow;
      if (!win || closed || inspecting || manual.current || capture.current) return;
      inspecting = true;
      try {
        if (!connected) {
          if (!app.ready(win)) {
            if (Date.now() - started > 30000) setError('The editor did not start. Check the web assets and WebGL support.');
            return;
          }
          await app.initialize?.(win, scale.current);
          if (closed) return;
          connected = true;
          owner = win;
          watch(win, true);
        }
        const next = await app.inspect(win);
        if (closed || manual.current) return;
        const id = identity(next);
        if (!previous || id !== identity(previous) || previous.revision !== next.revision || previous.dirty !== next.dirty) mark();
        if (JSON.stringify(next) !== JSON.stringify(previous)) setState(next);
        previous = next;
        const draft = forDocument(id);
        if (!next.dirty) { setStatus(''); return; }
        setStatus(!auto.current || pending ? 'Unsaved changes' : draft.status ?? 'Unsaved changes');
        if (!auto.current || !pending || next.editing || next.modal || Date.now() - lastChange < 950) return;
        pending = false;
        capture.current = save(win, next, draft).finally(() => { capture.current = null; });
      } catch (e) {
        if (connected || Date.now() - started > 30000) report(e);
      } finally { inspecting = false; }
    }
    window.addEventListener('message', onMessage);
    window.addEventListener('beforeunload', onLeave);
    const timer = setInterval(() => { void poll(); }, 350);
    return () => {
      closed = true;
      if (owner) watch(owner, false);
      clearInterval(timer);
      window.removeEventListener('message', onMessage);
      window.removeEventListener('beforeunload', onLeave);
    };
  }, [app]);

  async function removeDraft(docKey: string) {
    await capture.current;
    await deleteDraft(docKey, app.id);
    for (const [id, draft] of drafts.current.entries()) {
      if (draft.key !== docKey) continue;
      drafts.current.delete(id);
      if (state && id === identity(state)) setStatus(state.dirty ? 'Unsaved changes' : '');
    }
  }
  async function execute(action: (win: Window) => Promise<unknown>, changed = true, switching = false) {
    const win = frame.current?.contentWindow;
    if (!win || !state || manual.current) return;
    manual.current = true;
    setBusy(true);
    setError('');
    try {
      await capture.current;
      const before = await app.inspect(win);
      if (switching) await flush.current(win, before);
      await action(win);
      const after = await app.inspect(win);
      setState(after);
      if (switching) setStatus(after.dirty ? 'Unsaved changes' : '');
      if (changed || before.revision !== after.revision) refresh.current();
      win.focus();
      win.document.querySelector('canvas')?.focus();
    } catch (e) { report(e); }
    finally { manual.current = false; setBusy(false); }
  }
  function saveFile(format: string = app.extension) {
    return execute(async win => {
      const title = stem(await app.inspect(win));
      if (format === 'pdf') pdf.current = Date.now() + 60000;
      try {
        const bytes = format === app.extension ? await app.snapshot(win) : await app.exportFile?.(win, format);
        if (!bytes?.length) throw new Error('No file was returned.');
        download(title + '.' + format, bytes.slice().buffer);
      } finally { if (format === 'pdf' && pdf.current) pdf.current = Date.now() + 1000; }
    }, false);
  }
  return { frame, state, enabled, toggle, status, busy, error, setError, report, execute, saveFile, removeDraft };
}
