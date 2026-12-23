/**
 * Host plumbing between Quill's floating chrome and the embedded WordCraft
 * editor (same-origin iframe, `window.wordcraft` page API).
 *
 * One bridge per editor frame reads `uiInspect`, the selection and command
 * availability after every selection event in the iframe (`pointerup`,
 * `keyup`, `input`), on resize and on a slow poll, and publishes the result
 * through a Zustand-backed store. Components read it with
 * {@linkcode useWordCraftCanvas}, {@linkcode useWordCraftCommand} and
 * {@linkcode useSelectionContext} inside a {@linkcode WordCraftBridgeProvider}.
 */
import { createContext, use, useEffect, useRef, useSyncExternalStore, type ReactNode, type RefObject } from 'react';
// NYC-Tron's Zustand-backed store: Quill's embedding has no direct zustand dependency.
import { createLocalStore, type LocalStore } from '@nyc-tron/ui/components/local-store';
import { WORDCRAFT_HOST_SETTINGS, seedWordCraftStorage, type ConfigStorage, type WordCraftHostSettings } from './wordcraft-config';
import { nextHostDialog, readCanvasRect, readCaret, readWindowSize, scaleRect, scaleSize, type FrameRect, type FrameSize } from './wordcraft-canvas-layout';
import {
  classifySelection, type SelectionContext, type WordCraftChange, type WordCraftParagraph, type WordCraftSelection,
} from './wordcraft-selection';

/** The page API calls the bridge makes. */
export interface WordCraftPageApi {
  request?(method: 'ui.wheel', params: object): Promise<unknown>;
  execute(id: string, params: object): Promise<unknown>;
  commands(params: { search: string }): Promise<readonly { id: string; enabled: boolean }[]>;
  uiInspect(params: object): Promise<unknown>;
  docInspect(params: object): Promise<unknown>;
}

type EventTarget = {
  addEventListener(type: string, listener: () => void, capture?: boolean): void;
  removeEventListener(type: string, listener: () => void, capture?: boolean): void;
};
/** The iframe element, typed to what the bridge touches. */
export type WordCraftFrameElement = {
  readonly contentWindow: (EventTarget & { wordcraft?: WordCraftPageApi }) | null;
  readonly contentDocument: EventTarget | null;
};

/** What {@linkcode useWordCraftCanvas} returns. Rectangles are in iframe pixels. */
export interface WordCraftCanvasState {
  readonly tab: string | null;
  readonly ribbonCollapsed: boolean;
  readonly navigation: boolean;
  readonly theme: 'light' | 'dark' | null;
  readonly documents: readonly { id: number; title: string; path: string | null; active: boolean; dirty: boolean }[];
  /** Height of the continuous paper in web layout, in iframe pixels. */
  readonly paperHeight: number | null;
  readonly changeCount: number | null;
  readonly counts: { pages: number; words: number } | null;
  /** True once `window.wordcraft` answered. */
  readonly ready: boolean;
  /** True while a document is open (the selection API answers). */
  readonly documentOpen: boolean;
  /** The document canvas with both rulers; `null` on the start screen. */
  readonly canvasRect: FrameRect | null;
  /** The iframe's own size as WordCraft sees it. */
  readonly window: FrameSize | null;
  /** Frame pixels per WordCraft point: 1.25 on a tablet. */
  readonly scale: number;
  /** True on the start screen and in File. */
  readonly backstage: boolean;
  /** Open dialogs: WordCraft's `uiInspect().dialogs` plus a dialog the host opened with `ui.dialog`. */
  readonly dialogs: readonly string[];
  /** WordCraft's status line, e.g. `{text: "No document is open…", tone: "neutral"}`. */
  readonly status: { readonly text: string; readonly tone: string } | null;
  /** The caret as a zero-width rectangle. */
  readonly caret: FrameRect | null;
  readonly title: string | null;
  readonly dirty: boolean;
  /** WordCraft's own focus flag: false while a dialog or the start screen has focus. */
  readonly focused: boolean;
}

/** Bridge store state. */
export interface WordCraftBridgeState {
  /** A ribbon click or shortcut can change formatting without moving the caret. */
  readonly inputRevision: number;
  readonly editRevision: number;
  readonly canvas: WordCraftCanvasState;
  /** Enabled state of each watched command id, from `commands({search})` (exact id match). */
  readonly commands: Readonly<Record<string, boolean>>;
  /** `docInspect().canUndo / canRedo`, read only while `edit.undo` or `edit.redo` is watched. */
  readonly history: { readonly canUndo: boolean; readonly canRedo: boolean } | null;
  readonly selectionContext: SelectionContext;
  /** The last read failure, for diagnostics. */
  readonly error: string | null;
}

/** A bridge between the host and one WordCraft frame. */
export interface WordCraftBridge {
  readonly store: LocalStore<WordCraftBridgeState>;
  /** Starts listening and polling. Returns the stop function. */
  start(): () => void;
  /** Schedules a read soon; repeated calls within the debounce collapse into one. */
  refresh(): void;
  /** Reports whether `id` is enabled, and keeps reporting it until the returned function is called. */
  currentEdit(): number;
  watchCommand(id: string): () => void;
  /**
   * Runs a WordCraft command and refreshes. Rejects when WordCraft is not
   * ready or reported the command disabled. `ui.dialog` results are tracked
   * so the frame shows the dialog unclipped.
   */
  run(id: string, params?: object): Promise<unknown>;
}

const INITIAL_CANVAS: WordCraftCanvasState = {
  tab: null, ribbonCollapsed: false, navigation: false, theme: null, documents: [], changeCount: null, paperHeight: null, counts: null, ready: false, documentOpen: false, canvasRect: null, window: null, scale: 1, backstage: false, dialogs: [],
  status: null, caret: null, title: null, dirty: false, focused: false,
};
/** Commands that never open a dialog, whatever has the focus. */
const quiet = /^(edit\.(cut|copy|paste|undo|redo)$|select\.|text\.)/;
const TABLE_PROBE = 'table.insertRowBelow';
const HISTORY_IDS = new Set(['edit.undo', 'edit.redo']);
const SELECTION_EVENTS = ['pointerup', 'keyup', 'input'] as const;
/** How long a dialog the host opened may take to take focus before it is assumed closed. */
const DIALOG_FOCUS_GRACE_MS = 1500;

export interface WordCraftBridgeOptions {
  /** Delay between a selection event and the read. @default 120 */
  readonly debounceMs?: number;
  /** Slow poll for changes no event reports (autosave, WordCraft's own panes). @default 1500 */
  readonly pollMs?: number;
}

const record = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : null;
const sameJson = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const settle = async <T,>(call: () => Promise<T>): Promise<T | null> => { try { return await call(); } catch { return null; } };

/** Creates a bridge for the frame `getFrame` returns. Call `start()` to begin reading. */
export function createWordCraftBridge(getFrame: () => WordCraftFrameElement | null, options: WordCraftBridgeOptions = {}): WordCraftBridge {
  const debounceMs = options.debounceMs ?? 120;
  const pollMs = options.pollMs ?? 1500;
  const store = createLocalStore<WordCraftBridgeState>({
    inputRevision: 0, editRevision: 0, canvas: INITIAL_CANVAS, commands: {}, history: null, selectionContext: 'none', error: null,
  });
  const watched = new Map<string, number>();
  let hostDialog: { name: string; since: number; sawUnfocused: boolean; inferred: boolean } | null = null;
  let revision = 0;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let running = false;
  let observed: { doc: EventTarget | null; win: EventTarget | null } = { doc: null, win: null };

  const schedule = (delay = debounceMs) => {
    if (!running) return;
    clearTimeout(timer);
    timer = setTimeout(() => { void read(); }, delay);
  };
  // In WordCraft 0.20.2 even reading review.changes scrolls the caret into
  // view. Reuse the ranges across idle polls, selection and scrollbar drags.
  let revisions: { document: unknown; changes: WordCraftChange[] } | undefined;
  let editVersion = 0;
  const invalidateChanges = () => { revisions = undefined; editVersion++; };
  let inputRevision = 0;
  const onEvent = (event?: { type: string; clientY?: number }) => {
    if (event && event.type !== 'resize') inputRevision++;
    // Never rescan review ranges on ordinary canvas or scrollbar presses.
    const ribbon = event?.type === 'pointerup' && typeof event.clientY === 'number'
      && event.clientY < (store.get().canvas.canvasRect?.y ?? 0);
    if (ribbon || event?.type === 'input' || event?.type === 'keyup') invalidateChanges();
    schedule();
  };

  function observe(frame: WordCraftFrameElement | null) {
    const doc = frame?.contentDocument ?? null;
    const win = frame?.contentWindow ?? null;
    if (observed.doc !== doc) {
      invalidateChanges();
      for (const type of SELECTION_EVENTS) {
        observed.doc?.removeEventListener(type, onEvent, true);
        doc?.addEventListener(type, onEvent, true);
      }
    }
    if (observed.win !== win) {
      observed.win?.removeEventListener('resize', onEvent);
      win?.addEventListener('resize', onEvent);
    }
    observed = { doc, win };
  }

  function publish(next: Partial<WordCraftBridgeState>) {
    const current = store.get();
    const changed = (Object.keys(next) as (keyof WordCraftBridgeState)[]).some(key => !sameJson(current[key], next[key]));
    if (changed) store.set({ ...current, ...next });
  }

  async function read() {
    const id = ++revision;
    const inputAtStart = inputRevision;
    const frame = getFrame();
    observe(frame);
    const editor = frame?.contentWindow?.wordcraft;
    if (!editor) {
      publish({ canvas: INITIAL_CANVAS });
      schedule(500);
      return;
    }
    try {
      const inspect = record(await editor.uiInspect({}));
      if (id !== revision) return;
      const ui = record(inspect?.ui);
      const backstage = ui?.backstage === true;
      // File and the browser save picker both take focus away from the document.
      // An inferred document dialog cannot describe a newly opened File view.
      if (backstage && hostDialog?.inferred) hostDialog = null;
      if (hostDialog) {
        const step = nextHostDialog(hostDialog.name, inspect, hostDialog.sawUnfocused);
        const expired = !step.sawUnfocused && Date.now() - hostDialog.since > DIALOG_FOCUS_GRACE_MS;
        hostDialog = step.dialog === null || expired ? null : { ...hostDialog, sawUnfocused: step.sawUnfocused };
      }
      const reported = Array.isArray(inspect?.dialogs) ? inspect.dialogs.map(entry => typeof entry === 'string' ? entry : JSON.stringify(entry)) : [];
      const dialogs = hostDialog ? [...reported, hostDialog.name] : reported;
      const statusRecord = record(inspect?.status);
      const watchedIds = [...watched.keys()].filter(key => !HISTORY_IDS.has(key));
      const probeIds = [...new Set([...watchedIds, TABLE_PROBE])];
      const wantsHistory = [...watched.keys()].some(key => HISTORY_IDS.has(key));
      const version = editVersion;
      const restored = revisions && revisions.document === inspect?.document ? revisions.changes : null;
      const [selection, changes, found, history] = await Promise.all([
        settle(() => editor.execute('document.selection', {}) as Promise<WordCraftSelection>),
        backstage || dialogs.length ? null : restored ?? settle(() => editor.execute('review.changes', {}) as Promise<WordCraftChange[]>),
        // The command deck watches a whole tab at once; past a handful of ids one full listing is cheaper than a search each.
        probeIds.length > 6
          ? settle(() => editor.commands({} as { search: string })).then(list => probeIds.map(probe => [probe, list] as const))
          : Promise.all(probeIds.map(async probe => [probe, await settle(() => editor.commands({ search: probe }))] as const)),
        wantsHistory && !backstage ? settle(() => editor.docInspect({ text: false })) : null,
      ]);
      if (id !== revision) return;
      if (Array.isArray(changes) && version === editVersion) revisions = { document: inspect?.document, changes };
      const anchorPath = selection?.anchor?.path;
      const paragraph = !backstage && anchorPath
        ? record(await settle(() => editor.execute('document.paragraph', { path: anchorPath })))?.paragraph as WordCraftParagraph | undefined
        : undefined;
      if (id !== revision) return;
      const commands: Record<string, boolean> = {};
      for (const [probe, list] of found) {
        // `search` matches labels too; only the exact id counts.
        const match = list?.find(entry => entry.id === probe);
        if (match) commands[probe] = match.enabled;
      }
      const documentOpen = !!selection;
      const historyRecord = record(history);
      // WordCraft answers in its own points. Its interface size turns them into frame pixels.
      const scale = typeof ui?.uiScale === 'number' && ui.uiScale > 0 ? ui.uiScale / 100 : 1;
      const canvas: WordCraftCanvasState = {
        ribbonCollapsed: ui?.ribbonCollapsed === true,
        tab: typeof ui?.tab === 'string' ? ui.tab : null,
        navigation: record(inspect?.view)?.navPane === true,
        theme: ui?.theme === 'light' || ui?.theme === 'dark' ? ui.theme : null,
        documents: Array.isArray(inspect?.documents) ? inspect.documents.flatMap(entry => {
          const doc = record(entry);
          if (!doc || typeof doc.id !== 'number' || typeof doc.title !== 'string') return [];
          return [{ id: doc.id, title: doc.title, path: typeof doc.path === 'string' ? doc.path : null,
            dirty: doc.dirty === true, active: doc.active === true }];
        }) : [],
        changeCount: Array.isArray(changes) ? changes.length : null,
        paperHeight: record(inspect?.view)?.mode === 'web' && Array.isArray(inspect?.pages) && inspect.pages.length === 1
          ? scaleRect(readCanvasRect(inspect.pages[0]), scale)?.height ?? null : null,
        counts: typeof historyRecord?.pages === 'number' && typeof historyRecord.words === 'number'
          ? { pages: historyRecord.pages, words: historyRecord.words } : null,
        ready: true,
        documentOpen,
        canvasRect: scaleRect(readCanvasRect(inspect?.canvasRect), scale),
        window: scaleSize(readWindowSize(inspect?.window), scale),
        scale,
        backstage,
        dialogs,
        status: statusRecord && typeof statusRecord.text === 'string'
          ? { text: statusRecord.text, tone: typeof statusRecord.tone === 'string' ? statusRecord.tone : 'neutral' } : null,
        caret: scaleRect(readCaret(inspect?.caret), scale),
        title: typeof inspect?.title === 'string' ? inspect.title : null,
        dirty: inspect?.dirty === true,
        focused: inspect?.focused === true,
      };
      publish({
        inputRevision: inputAtStart, editRevision: version,
        canvas,
        commands,
        history: historyRecord ? { canUndo: historyRecord.canUndo === true, canRedo: historyRecord.canRedo === true } : null,
        selectionContext: classifySelection({
          editing: documentOpen && !backstage && dialogs.length === 0,
          selection,
          paragraph: paragraph ?? null,
          changes: Array.isArray(changes) ? changes : null,
          drawMode: record(record(inspect?.view)?.draw)?.mode ?? null,
          tableCommandsEnabled: TABLE_PROBE in commands ? commands[TABLE_PROBE]! : null,
        }),
        error: null,
      });
    } catch (cause) {
      if (id === revision) publish({ error: cause instanceof Error ? cause.message : String(cause) });
    } finally {
      if (id === revision) schedule(pollMs);
    }
  }

  return {
    store,
    start() {
      running = true;
      schedule(0);
      return () => {
        running = false;
        clearTimeout(timer);
        observe(null);
      };
    },
    refresh: () => schedule(),
    currentEdit: () => editVersion,
    watchCommand(id) {
      watched.set(id, (watched.get(id) ?? 0) + 1);
      schedule();
      return () => {
        const count = (watched.get(id) ?? 1) - 1;
        if (count <= 0) watched.delete(id); else watched.set(id, count);
      };
    },
    async run(id, params = {}) {
      const editor = getFrame()?.contentWindow?.wordcraft;
      if (!editor) throw new Error('The editor is still opening. Try again when the page appears.');
      const state = store.get();
      const known = HISTORY_IDS.has(id) && state.history
        ? (id === 'edit.undo' ? state.history.canUndo : state.history.canRedo)
        : state.commands[id];
      if (known === false) throw new Error('This command is unavailable for the current selection.');
      try {
        const result = await editor.execute(id, params);
        if (!id.startsWith('view.') && !id.startsWith('ui.') && !/^file\.(save|saveAs|exportPdf)$/.test(id)) invalidateChanges();
        const name = record(params)?.name;
        if (id === 'ui.dialog' && typeof name === 'string' && record(result)?.dialog === name) {
          hostDialog = { name, since: Date.now(), sawUnfocused: false, inferred: false };
        } else if (!hostDialog && !quiet.test(id) && !id.startsWith('file.') && id !== 'ui.tab' && !Object.keys(params).length && state.canvas.documentOpen && !state.canvas.backstage) {
          // Many commands run with no value open WordCraft's own dialog (Paragraph, Margins, Symbol...),
          // which `uiInspect().dialogs` does not list. Clicking host chrome leaves WordCraft focused
          // (checked 2026-12-09), so losing focus right after a command means a dialog is up.
          await new Promise(resolve => setTimeout(resolve, 80));
          const after = record(await settle(() => editor.uiInspect({})));
          if (after?.focused === false && after.ui && record(after.ui)?.backstage !== true) {
            hostDialog = { name: id, since: Date.now(), sawUnfocused: true, inferred: true };
          }
        }
        return result;
      } finally {
        schedule();
      }
    },
  };
}

const BridgeContext = createContext<{ bridge: WordCraftBridge; frame: RefObject<HTMLIFrameElement | null> } | null>(null);

/** Props for {@linkcode WordCraftBridgeProvider}. */
export interface WordCraftBridgeProviderProps {
  children: ReactNode;
  /**
   * Settings written to WordCraft's stored config before the editor loads.
   * `false` leaves the stored config alone.
   * @default WORDCRAFT_HOST_SETTINGS (tab strip collapsed, no quick-access toolbar, no Discord link)
   */
  seed?: WordCraftHostSettings | false;
  /** Storage to seed; the page's `localStorage` by default (the iframe shares its origin). */
  storage?: ConfigStorage | null;
  options?: WordCraftBridgeOptions;
}

/**
 * Owns the WordCraft frame ref and its bridge. Render the editor iframe with
 * {@linkcode useWordCraftFrameRef} (or `WordCraftCanvasFrame`) inside it. The
 * config is seeded during the provider's first render, before the iframe
 * element exists, because WordCraft reads it once at startup.
 */
export function WordCraftBridgeProvider({ children, seed = WORDCRAFT_HOST_SETTINGS, storage, options }: WordCraftBridgeProviderProps) {
  const frame = useRef<HTMLIFrameElement | null>(null);
  const holder = useRef<{ bridge: WordCraftBridge; frame: RefObject<HTMLIFrameElement | null> } | null>(null);
  if (!holder.current) {
    if (seed !== false) {
      let target: ConfigStorage | null | undefined = storage;
      if (target === undefined) {
        try { target = (globalThis as { localStorage?: ConfigStorage }).localStorage ?? null; } catch { target = null; }
      }
      seedWordCraftStorage(target, seed);
    }
    holder.current = { bridge: createWordCraftBridge(() => frame.current as unknown as WordCraftFrameElement | null, options), frame };
  }
  const value = holder.current;
  useEffect(() => value.bridge.start(), [value]);
  return <BridgeContext value={value}>{children}</BridgeContext>;
}

function useBridgeState<T>(select: (state: WordCraftBridgeState) => T): T {
  const { store } = useBridgeContext().bridge;
  return useSyncExternalStore(store.subscribe, () => select(store.get()), () => select(store.get()));
}

function useBridgeContext() {
  const value = use(BridgeContext);
  if (!value) throw new Error('Wrap WordCraft hooks in <WordCraftBridgeProvider>.');
  return value;
}

/** The bridge for the surrounding provider. */
export function useWordCraftBridge(): WordCraftBridge {
  return useBridgeContext().bridge;
}

/** The ref to attach to the WordCraft `<iframe>`. */
export function useWordCraftFrameRef(): RefObject<HTMLIFrameElement | null> {
  return useBridgeContext().frame;
}

/** WordCraft's canvas geometry and document state, refreshed after selection events. */
export function useWordCraftCanvas(): WordCraftCanvasState {
  return useBridgeState(state => state.canvas);
}

/** The current selection context: `text`, `table`, `trackedChange`, `comment`, `ink` or `none`. */
export function useSelectionContext(): SelectionContext {
  return useBridgeState(state => state.selectionContext);
}

/** What {@linkcode useWordCraftCommand} returns. */
export interface WordCraftCommand {
  /**
   * Whether WordCraft reports the command enabled. False until the first read
   * and whenever no document is open. `edit.undo` and `edit.redo` follow
   * `docInspect().canUndo / canRedo`.
   */
  readonly enabled: boolean;
  /** Runs the command with `params`. Rejects when it is disabled or the editor is not ready. */
  run(params?: object): Promise<unknown>;
}

/** A WordCraft command by exact id, with its live enabled state. */
export function useWordCraftCommand(id: string): WordCraftCommand {
  const { bridge } = useBridgeContext();
  useEffect(() => bridge.watchCommand(id), [bridge, id]);
  const enabled = useBridgeState(state => {
    if (!state.canvas.documentOpen && id !== 'file.new' && id !== 'file.open') return false;
    if (HISTORY_IDS.has(id)) return state.history ? (id === 'edit.undo' ? state.history.canUndo : state.history.canRedo) : false;
    return state.commands[id] === true;
  });
  return { enabled, run: params => bridge.run(id, params) };
}
