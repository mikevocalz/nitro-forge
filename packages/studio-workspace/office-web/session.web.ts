import { useEffect, useRef, useState } from 'react';
import { saveVersion, deleteDraft } from '../../quill/embedding/quill-draft-store.web';
import type { OfficeAdapter, OfficeState } from './contract';
import { download } from './download.web';
import { fitPanes } from './panes.web';
import { armFrames, clearUnsaved, clock, isFull, keepStorage, markUnsaved, onLeave, withFrames } from './unsaved.web';

const uniqueKey = () => Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
const identity = (s: OfficeState) => String(s.docId ?? s.title);
const stem = (s: OfficeState) => s.title.replace(/\.(xlsx|pptx|deckcraft|csv|tsv|json|pdf)$/i, '') || 'Untitled';
type Draft = { key: string; digest?: string; savedAt?: number; failed?: boolean; recovered?: boolean };
/** Why the last AutoSave did not reach the browser's storage. */
export interface SaveFailure { full: boolean; savedAt?: number | undefined }

// Save after a pause. Someone who hardly pauses is saved at a short breath, this long after the first unsaved change.
const PAUSE = 950, BREATH = 350, LONGEST = 5000, RETRY = 15000;
const saved = (draft: Draft) => draft.savedAt ? 'Saved ' + clock(draft.savedAt) : 'Not saved yet';

/** Only one operation can change the active document during a capture. The
 * editor can still receive keyboard input, so check its identity again after
 * serialization and queue a new capture if the user continued typing. */
export function useSession(app: OfficeAdapter, percent = 100) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [state, setState] = useState<OfficeState>();
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [failure, setFailure] = useState<SaveFailure>();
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
    let lastInput = 0, lastChange = 0, firstChange = 0, retryAt = 0, cost = 0, pending = false;
    const started = Date.now();
    const prefix = { tally: 'gridcraft:', pitch: 'deckcraft:', folio: 'pdfcraft:' }[app.id];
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
        if (!app.capturing?.(e.source as Window)) download(data.name, data.bytes);
      }
    }
    function warn(e: BeforeUnloadEvent) {
      if (!dirty && !previous?.dirty && !previous?.editing && !manual.current && !capture.current) return;
      e.preventDefault();
      e.returnValue = '';
    }
    function mark() {
      lastInput++;
      lastChange = Date.now();
      if (!pending) firstChange = lastChange;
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
      const input = lastInput, began = Date.now();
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
          markUnsaved(app.id, draft.key);
          keepStorage();
        }
        draft.savedAt = Date.now();
        draft.failed = false;
        setFailure(undefined);
        if (input === lastInput && before.revision === after.revision) setStatus(saved(draft));
        else if (!pending) { pending = true; firstChange = Date.now(); }
      } catch (e) {
        ((window as unknown as { __leave?: string[] }).__leave ??= []).push(app.id + ' save-error ' + String(e));
        draft.failed = true;
        setStatus('Not saved');
        setFailure({ full: isFull(e), savedAt: draft.savedAt });
        pending = true;
        retryAt = Date.now() + RETRY;
      } finally { cost = Date.now() - began; }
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
      if (!pending && draft.savedAt && previous?.revision === before.revision) return;
      await save(win, before, draft);
      if (draft.failed) throw new Error('Save a copy before switching files or turn off AutoSave.');
    };
    /** The page may never come back, so whatever is not stored yet goes in now. */
    async function leave() {
      const win = owner;
      const trail = ((window as unknown as { __leave?: string[] }).__leave ??= []);
      const note = (m: string) => { trail.push(app.id + ' ' + m); if (trail.length > 40) trail.shift(); };
      note('enter win=' + !!win + ' closed=' + closed + ' manual=' + manual.current + ' auto=' + auto.current);
      if (!win || closed || manual.current || !auto.current) return;
      await withFrames(win, async () => {
        await capture.current;
        note('capture-done');
        // A dialog or progress can be a frame or two behind a just-answered
        // command, so give it a moment to clear before leaving without a save.
        let state = await app.inspect(win);
        note('inspected dirty=' + state.dirty + ' fragile=' + state.fragile);
        for (let wait = 0; state.fragile && wait < 10; wait++) {
          await new Promise(done => setTimeout(done, 300));
          state = await app.inspect(win);
        }
        note('fragile-cleared fragile=' + state.fragile + ' capture=' + !!capture.current + ' manual=' + manual.current);
        // Dirty and pending can both lag a just-answered command, so the leave
        // path always snapshots; save() skips the write when the digest matches.
        if (state.fragile || manual.current || capture.current) return;
        pending = false;
        capture.current = save(win, state, forDocument(identity(state))).finally(() => { capture.current = null; });
        await capture.current;
        note('saved');
      }).catch(e => note('error ' + String(e)));
    }
    async function poll() {
      const win = frame.current?.contentWindow;
      // A hidden editor draws no frames, so it cannot answer.
      if (!frame.current?.getClientRects().length) return;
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
          armFrames(win);
          watch(win, true);
        }
        const next = await app.inspect(win);
        if (closed || manual.current) return;
        const id = identity(next);
        if (!previous || id !== identity(previous) || previous.revision !== next.revision || previous.dirty !== next.dirty) mark();
        if (JSON.stringify(next) !== JSON.stringify(previous)) setState(next);
        previous = next;
        if (!next.editing && !next.modal && next.title) {
          const moved = await fitPanes(win, () => app.panes(win), scale.current > 100);
          if (moved.length) await app.arrange?.(win, moved);
        }
        if (closed || manual.current) return;
        const draft = forDocument(id);
        if (!next.dirty) {
          setStatus(draft.recovered ? saved(draft) : '');
          if (draft.savedAt && !draft.recovered) clearUnsaved(app.id, draft.key);
          return;
        }
        if (draft.failed) setStatus('Not saved');
        else setStatus(!auto.current || pending ? 'Not saved yet' : saved(draft));
        const now = Date.now();
        // Serializing takes the engine's attention, so never between two keys of one word.
        const due = now - lastChange >= PAUSE || (now - lastChange >= BREATH && now - firstChange >= Math.max(LONGEST, cost * 10));
        if (!auto.current || !pending || next.editing || next.modal || !due || now < retryAt) return;
        pending = false;
        capture.current = save(win, next, draft).finally(() => { capture.current = null; });
      } catch (e) {
        if (connected || Date.now() - started > 30000) report(e);
      } finally { inspecting = false; }
    }
    window.addEventListener('message', onMessage);
    window.addEventListener('beforeunload', warn);
    const stopLeave = onLeave(frame.current!, () => { void leave(); });
    const timer = setInterval(() => { void poll(); }, 350);
    return () => {
      closed = true;
      if (owner) watch(owner, false);
      clearInterval(timer);
      stopLeave();
      window.removeEventListener('message', onMessage);
      window.removeEventListener('beforeunload', warn);
    };
  }, [app]);

  async function removeDraft(docKey: string) {
    await capture.current;
    await deleteDraft(docKey, app.id);
    clearUnsaved(app.id, docKey);
    for (const [id, draft] of drafts.current.entries()) {
      if (draft.key !== docKey) continue;
      drafts.current.delete(id);
      if (state && id === identity(state)) setStatus(state.dirty ? 'Not saved yet' : '');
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
      if (switching) setStatus(after.dirty ? 'Not saved yet' : '');
      if (changed || before.revision !== after.revision) refresh.current();
      win.focus();
      win.document.querySelector('canvas')?.focus();
    } catch (e) { report(e); }
    finally { manual.current = false; setBusy(false); }
  }
  /** Opens a recovered version and goes on saving under the same history, until the file is downloaded. */
  function recover(docKey: string, timestamp: number, open: (win: Window) => Promise<unknown>) {
    return execute(async win => {
      await open(win);
      drafts.current.set(identity(await app.inspect(win)), { key: docKey, savedAt: timestamp, recovered: true });
      markUnsaved(app.id, docKey);
    }, true, true);
  }
  function saveFile(format: string = app.extension) {
    return execute(async win => {
      const title = stem(await app.inspect(win));
      if (format === 'pdf') pdf.current = Date.now() + 60000;
      try {
        const bytes = format === app.extension ? await app.snapshot(win) : await app.exportFile?.(win, format);
        if (!bytes?.length) throw new Error('No file was returned.');
        download(title + '.' + format, bytes.slice().buffer);
        if (format === app.extension) {
          const draft = drafts.current.get(identity(await app.inspect(win)));
          if (draft) { draft.recovered = false; clearUnsaved(app.id, draft.key); }
        }
      } finally { if (format === 'pdf' && pdf.current) pdf.current = Date.now() + 1000; }
    }, false);
  }
  return { frame, state, enabled, toggle, status, busy, error, setError, report, execute, saveFile, removeDraft, recover, failure };
}
