import { batchTool } from '../../studio-workspace/office-web/pdf/batch-panel.web';
import { signTool } from '../../studio-workspace/office-web/pdf/sign-panel.web';
import { dragCanvas, fitPanes } from '../../studio-workspace/office-web/panes.web';
import type { Clip, OfficeAdapter, OfficeCommand, OfficeEdit, OfficeState } from '../../studio-workspace/office-web/contract';

interface PdfDocument { doc: number; name: string; active: boolean; dirty: boolean; pages: number }

interface PdfState {
  documents: PdfDocument[];
  active: {
    page: number; selected_pages: number[]; selected_comments: unknown[]; organize: boolean; find_open: boolean;
    fit: string; zoom_percent: number; viewport: [number, number, number, number];
  } | null;
  window: { width: number; height: number };
  side_panels: { tools_open: boolean; side_open: boolean; side_panel: string | null };
  quick_tool: string;
  mode: string;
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
  /** The side panel is open because it was asked for. */
  listed?: boolean;
  /** The color toolbar has been moved to the edge. */
  parked?: boolean;
  /** The last command that put a tool in hand. */
  tool?: string;
  tab: string;
  /** Commands that cannot run now. */
  off: string[];
}
const sessions = new WeakMap<Window, Session>();
const sessionOf = (win: Window): Session => {
  let session = sessions.get(win);
  if (!session) {
    session = { unexported: new Set(), dirty: new Set(), revision: 0, undo: false, redo: false, readAt: 0, scale: 1, saving: false, tab: 'View', off: [] };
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

/**
 * Host tab and the PdfCraft tool group behind it. PdfCraft's own panel, toolbar
 * and icon rail stay hidden: they name unfinished milestones and cover the page.
 */
const groups = [
  { tab: 'Edit', group: 'edit' },
  { tab: 'Comment', group: 'comment' },
  { tab: 'Organize', group: 'organize' },
  { tab: 'Sign', group: 'fill_sign' },
  { tab: 'Forms', group: 'form' },
  { tab: 'Scan & OCR', group: 'scan' },
  { tab: 'Protect', group: 'protect' },
  { tab: 'Redact', group: 'redact' },
  { tab: 'Convert', group: 'export' },
  { tab: 'View', group: null },
] as const;

// PdfCraft draws a 38 pt title row and a 42 pt menu row. Folio's own bar replaces both.
const ROWS = 80;
// Below them is an empty strip where side panels can be docked. The Find bar and the page grid need that space.
const STRIP = 25;
// The icon rail down the right side.
const RAIL = 53;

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
  // PdfCraft opens its comment list after every shape. Only a note needs it, to be typed in.
  const { side_open: listed, side_panel: list } = state.side_panels;
  if (!listed) session.listed = false;
  else if (list === 'Comments' && !session.listed && !['note', 'replace', 'caret'].includes(state.quick_tool)) {
    await call(win, 'ui.panel', { panel: 'side', open: false });
    state.side_panels.side_open = false;
  } else session.listed = true;
  // The whole command table is the only place that says whether Undo can run.
  if (doc && Date.now() - session.readAt > 1200) {
    const { commands } = await call<{ commands: PdfCommand[] }>(win, 'ui.commands');
    const enabled = (id: string) => commands.some(c => c.id === id && c.enabled);
    session.undo = enabled('edit.undo');
    session.redo = enabled('edit.redo');
    session.off = commands.filter(c => !c.enabled).map(c => c.id);
    session.readAt = Date.now();
  }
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
    tab: session.tab,
    crop: doc ? Math.round(RAIL * session.scale) : 0,
    ...(doc && state.active && { pdf: {
      tool: state.quick_tool, organize: state.active.organize, off: session.off, page: state.active.page, pages: doc.pages,
      zoom: Math.round(state.active.zoom_percent), side: state.side_panels.side_open ? state.side_panels.side_panel : null,
      width: state.side_panels.side_open ? Math.round((state.window.width - RAIL - state.active.viewport[2]) * session.scale) : 0,
    } }),
    tabs: doc ? groups.map(g => g.tab) : [],
    top: !doc || tall.has(state.dialog ?? '') ? 0
      : Math.round((state.active?.organize || state.active?.find_open || state.dialog ? ROWS : ROWS + STRIP) * session.scale),
  };
}

async function choose(win: Window, tab: string) {
  const target = groups.find(g => g.tab === tab);
  if (!target) return;
  sessionOf(win).tab = tab;
  if ((await inspectState(win)).active?.organize && tab !== 'Organize') await run(win, 'page.organize');
  // View changes nothing on the page, so it puts the last tool down.
  if (target.group) await set(win, 'tool', target.group);
  // The group can already be open with another tool in hand.
  if (tab === 'Edit') await run(win, 'edit.edit_text');
  if (!target.group || tab === 'Comment') await run(win, 'view.select_tool');
}

/** PdfCraft keeps color, line and opacity on its floating toolbar and has no command for them. */
export async function showStyles(win: Window, on: boolean) {
  const state = await inspectState(win);
  if ((state.mode === 'Read') === !on) return;
  // Its tool list would come back too, unfinished labels and all.
  await call(win, 'ui.panel', { panel: 'tools', open: false });
  await run(win, 'view.read_mode');
  const session = sessionOf(win);
  if (!on || session.parked) return;
  session.parked = true;
  // It starts mid-page. Put the tool down while it moves to the edge, or the drag would draw.
  await run(win, 'view.select_tool');
  await pause(150);
  const unit = win.innerWidth / state.window.width;
  await dragCanvas(win, [308 * unit, 94 * unit], [34 * unit, (94 + STRIP) * unit]);
  if (session.tool) await run(win, session.tool);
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

/** PdfCraft puts copied text on the clipboard itself, so take it on the way. */
async function copyText(win: Window): Promise<Clip> {
  const { clipboard } = win.navigator;
  let text = '';
  const own = Object.getOwnPropertyDescriptor(clipboard, 'writeText');
  Object.defineProperty(clipboard, 'writeText', { configurable: true, value: async (value: string) => { text = value; } });
  try {
    await run(win, 'edit.copy');
    for (let wait = 0; !text && wait < 20; wait++) await pause(50);
  } finally {
    if (own) Object.defineProperty(clipboard, 'writeText', own);
    else Reflect.deleteProperty(clipboard, 'writeText');
  }
  if (!text) throw new Error('No text could be read from this selection.');
  return { text };
}
const key = (win: Window, name: string, held: object = {}) => call(win, 'ui.key', { key: name, ...held });
const copyable = async (win: Window) => (await call<{ commands: PdfCommand[] }>(win, 'ui.commands')).commands.some(c => c.id === 'edit.copy' && c.enabled);

const edit: OfficeEdit = {
  async target(win) {
    const { active } = await inspectState(win);
    if (!active) return { label: '', can: {} };
    if (active.selected_comments.length) return {
      label: active.selected_comments.length > 1 ? active.selected_comments.length + ' comments' : '1 comment',
      can: { cut: true, copy: true, paste: true, duplicate: true, delete: true },
    };
    // Text on a PDF page can be copied. Changing it belongs to the Edit tab.
    if (await copyable(win)) return { label: 'Selected text', can: { copy: true } };
    const pages = active.selected_pages;
    return {
      label: pages.length > 1 ? pages.length + ' pages' : 'Page ' + (pages[0] ?? active.page),
      can: { cut: true, copy: true, paste: true, duplicate: true, delete: true, selectAll: active.organize },
    };
  },
  async run(win, action) {
    const { active } = await inspectState(win);
    if (active?.selected_comments.length) {
      if (action === 'copy' || action === 'cut' || action === 'duplicate') await run(win, 'comment.copy');
      if (action === 'paste' || action === 'duplicate') await run(win, 'comment.paste');
      if (action === 'delete' || action === 'cut') await key(win, 'Delete');
      return;
    }
    if (action === 'copy' && await copyable(win)) return copyText(win);
    if (action === 'selectAll') await key(win, 'a', { ctrl: true });
    else await run(win, 'page.' + action);
  },
};

async function activate(win: Window, index: number) {
  for (let step = 0; step < 100; step++) {
    const { documents } = await inspectState(win);
    if (!documents[index] || documents[index].active) return;
    await run(win, 'view.next_tab');
  }
}

async function open(win: Window, name: string, bytes: Uint8Array) {
  // A new file opens with no tool in hand.
  sessionOf(win).tab = 'View';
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
    await run(win, 'view.select_tool');
    // A side panel starts at about half the window. Size it now, out of sight, so it never opens that wide.
    await call(win, 'ui.panel', { panel: 'comments', open: true });
    await pause(250);
    await fitPanes(win, () => folio.panes(win), scale > 100);
    await call(win, 'ui.panel', { panel: 'side', open: false });
    if ((await inspectState(win)).mode !== 'Read') await run(win, 'view.read_mode');
    await run(win, 'view.zoom.page_level');
  },
  inspect,
  edit,
  async panes(win) {
    const { active, side_panels: open, window: { width } } = await inspectState(win);
    const [left, , right] = active?.viewport ?? [0, 0, width - RAIL];
    return {
      left: open.tools_open ? left : 0, right: open.side_open ? width - RAIL - right : 0,
      edge: { left: left - 2, right: right + 1 }, width, unit: win.innerWidth / width,
    };
  },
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
  async run(win, id) {
    const panel = /^panel\.(.+)$/.exec(id)?.[1];
    if (!panel) {
      await run(win, id);
      if (/^(comment|sign\.fill|redact\.mark|edit|form\.add|view\.(select|hand)_tool)/.test(id) && (await inspectState(win)).quick_tool !== 'select') sessionOf(win).tool = id;
      return;
    }
    const { side_open: open, side_panel: name } = (await inspectState(win)).side_panels;
    sessionOf(win).listed = true;
    await call(win, 'ui.panel', open && name?.toLowerCase() === panel ? { panel: 'side', open: false } : { panel, open: true });
  },
  tools: [signTool, batchTool],
  recognize,
  undo: win => run(win, 'edit.undo'),
  redo: win => run(win, 'edit.redo'),
};
