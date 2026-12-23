import { batchTool } from '../../studio-workspace/office-web/pdf/batch-panel.web';
import { signTool } from '../../studio-workspace/office-web/pdf/sign-panel.web';
import type { OfficeAdapter, OfficeCommand, OfficeState } from '../../studio-workspace/office-web/contract';

interface PdfDocument { doc: number; name: string; active: boolean; dirty: boolean; pages: number }

interface PdfState {
  documents: PdfDocument[];
  active: { page: number } | null;
  dialog: string | null;
  password_prompt: boolean;
  progress: unknown;
  /** `Tool("edit")`, `AllTools`, or null while the panel is closed. */
  left_panel: string | null;
}

interface PdfCommand { id: string; label: string; menu?: string | null; shortcut?: string | null; enabled: boolean }

interface PdfCraft { request<T = unknown>(method: string, params?: object | null): Promise<T> }

interface HostSave { type: string; name: string; bytes: ArrayBuffer }

/** PdfCraft reports a boolean `dirty` and no history, so the host keeps the rest. */
interface Session {
  /** Documents with edits that exist only in this browser. */
  unexported: Set<number>;
  dirty: Set<number>;
  revision: number;
  undo: boolean;
  redo: boolean;
  readAt: number;
  scale: number;
  /** The host asked for the next save, so it is not a download. */
  saving: boolean;
}
const sessions = new WeakMap<Window, Session>();
const sessionOf = (win: Window): Session => {
  let session = sessions.get(win);
  if (!session) {
    session = { unexported: new Set(), dirty: new Set(), revision: 0, undo: false, redo: false, readAt: 0, scale: 1, saving: false };
    sessions.set(win, session);
  }
  return session;
};

const surface = (win: Window) => win.document.getElementById('pdfcraft') as (HTMLElement & Partial<PdfCraft>) | null;

/**
 * PdfCraft 0.23.2 answers a request on its next frame, and an idle page draws
 * none. It repaints on `hashchange`, which carries no input, so that wakes it.
 */
async function call<T = unknown>(win: Window, method: string, params: object | null = null): Promise<T> {
  const api = surface(win);
  if (!api?.request) throw new Error('Folio is still opening.');
  const wake = () => win.dispatchEvent(new Event('hashchange'));
  const timer = setInterval(wake, 40);
  const answer = api.request<T>(method, params);
  wake();
  try { return await answer; } finally { clearInterval(timer); }
}
const inspectState = (win: Window) => call<PdfState>(win, 'ui.state');
const run = (win: Window, id: string) => call(win, 'ui.command', { id });
const set = (win: Window, key: string, value: string) => call(win, 'ui.set', { key, value });

/** Host tab and the PdfCraft tool group it opens. All tools is the list of groups. */
const groups = [
  { tab: 'All tools', group: null },
  { tab: 'Edit', group: 'edit' },
  { tab: 'Comment', group: 'comment' },
  { tab: 'Organize', group: 'organize' },
  { tab: 'Sign', group: 'fill_sign' },
  { tab: 'Forms', group: 'form' },
  { tab: 'Scan & OCR', group: 'scan' },
  { tab: 'Protect', group: 'protect' },
  { tab: 'Redact', group: 'redact' },
  { tab: 'Convert', group: 'export' },
] as const;

// PdfCraft draws a 38 pt title row and a 42 pt menu row. Folio's own bar replaces both.
const ROWS = 80;

// These dialogs fill PdfCraft's height, so their titles sit behind the hidden rows. Show the rows while one is open.
const tall = new Set(['a11y.options', 'marks.header_footer', 'marks.watermark', 'ocr.recognize', 'optimize', 'preferences']);

async function inspect(win: Window): Promise<OfficeState> {
  const session = sessionOf(win);
  const state = await inspectState(win);
  const doc = state.documents.find(d => d.active);
  for (const { doc: id, dirty } of state.documents) {
    if (dirty && !session.dirty.has(id)) {
      session.dirty.add(id);
      session.unexported.add(id);
      session.revision++;
    } else if (!dirty) session.dirty.delete(id);
  }
  // The whole command table is the only place that says whether Undo can run.
  if (doc && Date.now() - session.readAt > 1200) {
    const { commands } = await call<{ commands: PdfCommand[] }>(win, 'ui.commands');
    const enabled = (id: string) => commands.some(c => c.id === id && c.enabled);
    session.undo = enabled('edit.undo');
    session.redo = enabled('edit.redo');
    session.readAt = Date.now();
  }
  const group = /^Tool\("(.+)"\)$/.exec(state.left_panel ?? '')?.[1];
  return {
    title: doc?.name ?? '',
    ...(doc && { docId: doc.doc }),
    documents: state.documents.map((d, index) => ({ index, title: d.name, active: d.active })),
    dirty: !!doc && (doc.dirty || session.unexported.has(doc.doc)),
    editing: !!state.dialog || state.password_prompt || !!state.progress,
    fragile: !!state.dialog || state.password_prompt || !!state.progress,
    canUndo: !!doc && session.undo,
    canRedo: !!doc && session.redo,
    revision: session.revision,
    detail: doc && state.active ? `Page ${state.active.page} of ${doc.pages}` : 'No PDF open',
    tab: groups.find(g => g.group === group)?.tab ?? 'All tools',
    tabs: doc ? groups.map(g => g.tab) : [],
    top: doc && !tall.has(state.dialog ?? '') ? Math.round(ROWS * session.scale) : 0,
  };
}

async function choose(win: Window, tab: string) {
  const target = groups.find(g => g.tab === tab);
  if (!target) return;
  if (target.group) await set(win, 'tool', target.group);
  else {
    // 0.23.2 has no request for All tools. Closing the page grid returns to it.
    await set(win, 'mode', 'all');
    await set(win, 'tool', 'organize');
    await run(win, 'page.organize');
  }
}

/** `file.save` hands the PDF to the host page. */
async function save(win: Window) {
  const host = window;
  const session = sessionOf(win);
  session.saving = true;
  let stop = () => {};
  const file = new Promise<Uint8Array>((resolve, reject) => {
    const receive = (event: MessageEvent<HostSave>) => {
      if (event.source !== win || event.origin !== location.origin || event.data?.type !== 'pdfcraft:save') return;
      resolve(new Uint8Array(event.data.bytes));
    };
    const timer = setTimeout(() => reject(new Error('Folio did not return the PDF. Finish any open dialog and save again.')), 60_000);
    host.addEventListener('message', receive);
    stop = () => { session.saving = false; clearTimeout(timer); host.removeEventListener('message', receive); };
  });
  try {
    const [bytes] = await Promise.all([file, run(win, 'file.save')]);
    return bytes;
  } finally { stop(); }
}

async function activate(win: Window, index: number) {
  for (let step = 0; step < 100; step++) {
    const { documents } = await inspectState(win);
    if (!documents[index] || documents[index].active) return;
    await run(win, 'view.next_tab');
  }
}

async function open(win: Window, name: string, bytes: Uint8Array) {
  const known = new Set((await inspectState(win)).documents.map(d => d.doc));
  const buffer = bytes.slice().buffer;
  win.postMessage({ type: 'pdfcraft:open', name, bytes: buffer }, location.origin, [buffer]);
  const deadline = Date.now() + 60_000;
  for (;;) {
    await pause(120);
    const state = await inspectState(win);
    const added = state.documents.findIndex(d => !known.has(d.doc));
    // A PDF can open behind the one in front.
    if (added >= 0) return activate(win, added);
    if (state.password_prompt || state.dialog) return;
    if (Date.now() > deadline) throw new Error('Folio could not open ' + name + '.');
  }
}

const sample = async (win: Window) => open(win, 'Field Notes.pdf', await (await import('../../studio-workspace/office-web/pdf/sample.web')).samplePdf());

const pause = (ms: number) => new Promise(done => setTimeout(done, ms));

/** Opens the file, recognizes every page that has no text, and closes it again. */
async function recognize(win: Window, name: string, bytes: Uint8Array) {
  await open(win, name, bytes);
  await set(win, 'dialog', 'recognize-text');
  // The first use loads the recognition models, and the dialog ignores Enter until then.
  let state = await inspectState(win);
  for (const deadline = Date.now() + 120_000; state.dialog; state = await inspectState(win)) {
    if (Date.now() > deadline) throw new Error('Text recognition did not start. Check the connection and try again.');
    await call(win, 'ui.key', { key: 'Enter' });
    await pause(400);
  }
  // There is no finished signal, so wait for the progress to stay away.
  for (let quiet = 0; quiet < 10;) {
    await pause(150);
    quiet = (await inspectState(win)).progress ? 0 : quiet + 1;
  }
  const result = await save(win);
  await run(win, 'file.close');
  return result;
}

// These open PdfCraft's own site, community and updater, need a desktop window, or
// (certificates) fail in a browser. Folio signs with its own window.
const hidden = /^(sign\.(digital|certify|certify_invisible)|ocr\.recognize_batch|help\.(discord|app_page|github|website|check_updates|about)|file\.(open|open_recent|clear_recent|pin_folder|save|save_as|close_all)|view\.palette|ui\.)/;

export const folio: OfficeAdapter = {
  id: 'folio',
  name: 'Folio',
  extension: 'pdf',
  src: '/engines/pdfcraft/index.html?host=parent&control&webgl',
  ready: win => typeof surface(win)?.request === 'function',
  async initialize(win, scale) {
    sessionOf(win).scale = scale / 100;
    // A chosen size counts screen pixels, so it includes the display's own density.
    await set(win, 'ui-scale', scale === 100 ? 'auto' : String(Math.min(300, scale * win.devicePixelRatio)));
    await run(win, 'view.theme.dark');
    if (!(await inspectState(win)).documents.length) await sample(win);
    // Narrow windows start on the page. Any tab opens the tools again.
    await set(win, 'left', win.innerWidth < 1000 ? 'closed' : 'open');
  },
  inspect,
  choose,
  create: win => run(win, 'create.blank'),
  activate,
  sample,
  open,
  async snapshot(win) {
    const bytes = await save(win);
    const active = (await inspectState(win)).documents.find(d => d.active);
    if (active) sessionOf(win).unexported.delete(active.doc);
    return bytes;
  },
  localSnapshot: save,
  capturing: win => sessionOf(win).saving,
  async commands(win): Promise<OfficeCommand[]> {
    const { commands } = await call<{ commands: PdfCommand[] }>(win, 'ui.commands');
    return commands.filter(c => !hidden.test(c.id)).map(c => ({
      id: c.id, label: c.label, group: c.menu ?? 'PDF', enabled: c.enabled, ...(c.shortcut && { shortcut: c.shortcut }),
    }));
  },
  run,
  tools: [signTool, batchTool],
  recognize,
  undo: win => run(win, 'edit.undo'),
  redo: win => run(win, 'edit.redo'),
};
