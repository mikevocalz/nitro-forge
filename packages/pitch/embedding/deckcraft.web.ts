import { base64ToBytes, bytesToBase64 } from '@nitro-forge/ignition';
import { fitPanes } from '../../studio-workspace/office-web/panes.web';
import type { ReadPart, ReadSource } from '../../studio-workspace/office-web/read-aloud.web';
import type { Clip, OfficeAdapter, OfficeCommand, OfficeEdit, OfficeState } from '../../studio-workspace/office-web/contract';

interface Presentation {
  title: string;
  path: string | null;
  dirty: boolean;
}

interface DocumentInfo extends Presentation {
  slides: unknown[];
  undo: string | null;
  redo: string | null;
  selection: {
    slide: number;
    target: { kind: string };
    shapes: number[];
    text: { cell?: unknown; anchor?: unknown; caret?: unknown } | null;
  };
}

interface DeckUI {
  ui: { tab: string; uiScale: number; view: string; thumbsWidth: number; ribbonCollapsed: boolean; pane: string | null; paneWidth: number };
  documents: Presentation[];
  home: boolean;
  backstage: string | null;
  showing: unknown;
  dialog: string | null;
}

interface DeckCraft {
  execute<T = unknown>(id: string, params?: object): Promise<T>;
  request(method: string, params: object): Promise<unknown>;
  commands(): Promise<(Omit<OfficeCommand, 'shortcut'> & { menu?: string[]; shortcut: string | null })[]>;
  docInspect(): Promise<DocumentInfo>;
  uiInspect(): Promise<DeckUI>;
}

function deck(win: Window) {
  return (win as Window & { deckcraft: DeckCraft }).deckcraft;
}

// DeckCraft 0.20.0 renders a 38 pt title row and a 28 pt tab strip above its live command band.
const tabs = ['Home', 'Insert', 'Draw', 'Design', 'Transitions', 'Animations', 'Slide Show', 'Record', 'Review', 'View'];
const displayTab = (id: string) => id === 'SmartArt Design' ? 'Diagram Design' : id;

interface Shape {
  kind: { type: string };
  diagram?: unknown;
}

// Mirror ribbon::contextual. Fetch only the selection, never the entire file or its media.
async function visibleTabs(api: DeckCraft, { target, text, shapes }: DocumentInfo['selection'], active: string) {
  const visible = [...tabs];
  if (target.kind === 'handout') visible.push('Handout Master');
  else if (target.kind === 'notesMaster') visible.push('Notes Master');
  else if (target.kind !== 'slides') visible.push('Slide Master');

  // A delete or document switch can invalidate the selection before the next frame.
  const results = await Promise.allSettled(shapes.map(id => api.execute<{ shape: Shape }>('shape.inspect', { id })));
  const selected = results.flatMap(result => result.status === 'fulfilled' ? [result.value.shape] : []);
  const has = (...kinds: string[]) => selected.some(shape => kinds.includes(shape.kind.type));
  if (text || has('shape', 'group', 'connector')) visible.push('Shape Format');
  if (has('picture')) visible.push('Picture Format');
  if (text?.cell || has('table')) visible.push('Table Design', 'Layout');
  if (selected.some(shape => shape.diagram)) visible.push('Diagram Design');
  if (has('chart')) visible.push('Chart Design');
  if (has('media')) visible.push('Playback');
  if (!visible.includes(active)) visible.push(active);
  return visible;
}

async function inspect(win: Window): Promise<OfficeState> {
  const api = deck(win);
  // Inspect the UI and presentation in the same frame, including when switching windows.
  const [frame, doc] = await Promise.all([api.uiInspect(), api.docInspect().catch(error => ({ error }))]);
  if (!frame.documents.length) {
    return { title: '', dirty: false, tabs, tab: 'File', top: 0, modal: true };
  }
  if ('error' in doc) throw doc.error;
  const tab = displayTab(frame.ui.tab);
  const modal = !!(frame.home || frame.backstage || frame.showing || frame.dialog);
  const index = frame.documents.findIndex(d => d.path === doc.path && d.title === doc.title && d.dirty === doc.dirty);
  return {
    title: doc.title,
    docId: JSON.stringify([index, doc.title, doc.path]),
    documents: frame.documents.map(({ title }, i) => ({ index: i, title, active: i === index })),
    // Text is written through on every keystroke. A live caret needn't defer AutoSave.
    dirty: doc.dirty,
    // The web API exposes history labels and slide summaries, no monotonic change counter.
    revision: JSON.stringify([doc.undo, doc.redo, doc.slides]),
    canUndo: !!doc.undo,
    canRedo: !!doc.redo,
    ...(frame.ui.view === 'normal' && !modal ? { slide: {
      index: doc.selection.slide, count: doc.slides.length,
      inset: Math.round((frame.ui.thumbsWidth + 1) * frame.ui.uiScale),
      toolbar: Math.round((frame.ui.ribbonCollapsed ? 66 : 152) * frame.ui.uiScale),
    } } : {}),
    detail: doc.slides.length ? `Slide ${doc.selection.slide + 1} of ${doc.slides.length}` : 'No slides',
    tab,
    tabs: await visibleTabs(api, doc.selection, tab),
    top: modal ? 0 : Math.round(66 * frame.ui.uiScale),
    modal,
  };
}

async function open(win: Window, name: string, bytes: Uint8Array) {
  // The 0.20.0 bridge gives opened decks a title but no path or active index. A
  // recovered copy must have its own title so it won't share the original's history.
  const api = deck(win);
  const titles = new Set((await api.uiInspect()).documents.map(d => d.title.toLowerCase()));
  const stem = name.replace(/\.[^.]*$/, '');
  let title = stem;
  for (let i = 2; titles.has(title.toLowerCase()); i++) title = `${stem} (${i})`;
  return api.execute('file.openBytes', { name: title + name.slice(stem.length), data: bytesToBase64(bytes) });
}

// Expose commands with usable defaults or a native dialog. Other parameterised commands
// stay in the real ribbon, where DeckCraft supplies their fields and selection context.
const searchable = new Set([
  'edit.undo', 'edit.redo', 'edit.cut', 'edit.copy', 'edit.paste', 'edit.duplicate', 'edit.delete', 'edit.selectAll',
  'slide.new', 'slide.duplicate', 'slide.delete', 'slide.hide', 'slide.reset', 'slide.next', 'slide.previous',
  'slide.first', 'slide.last', 'insert.textBox', 'insert.slideNumber', 'arrange.group', 'arrange.ungroup',
  'arrange.bringToFront', 'arrange.sendToBack', 'arrange.bringForward', 'arrange.sendBackward',
  'arrange.rotateLeft', 'arrange.rotateRight', 'arrange.flipHorizontal', 'arrange.flipVertical',
  'format.fontDialog', 'format.paragraphDialog', 'format.bold', 'format.italic', 'format.underline',
  'format.grow', 'format.shrink', 'format.clear', 'format.alignLeft', 'format.alignCenter',
  'format.alignRight', 'format.justify', 'format.indent', 'format.outdent', 'format.bullets',
  'format.numbering', 'transition.applyAll', 'animation.preview', 'show.fromStart', 'show.fromCurrent',
  'view.normal', 'view.outline', 'view.sorter', 'view.notesPage', 'view.reading', 'view.notes',
  'view.ruler', 'view.gridlines', 'view.guides', 'view.zoomIn', 'view.zoomOut', 'view.zoomDialog',
  'view.fit', 'view.grayscale', 'view.slideMaster', 'view.handoutMaster', 'view.notesMaster', 'view.closeMaster',
  'app.find', 'app.replace', 'app.pasteSpecial', 'app.exportDialog', 'app.print', 'app.insertPictureDialog',
  'app.insertAudioDialog', 'app.insertVideoDialog', 'app.reuseSlidesDialog', 'app.browseThemeDialog',
]);

/** DeckCraft pastes and duplicates without selecting, so the next tap would act on the slide. Select what arrived. */
async function withNew(api: DeckCraft, paste: () => Promise<unknown>) {
  const ids = async () => (await api.execute<{ shapes: { id: number }[] }>('slide.inspect')).shapes.map(shape => shape.id);
  const { slides, selection } = await api.docInspect();
  const before = selection.text || !slides.length ? undefined : new Set(await ids());
  await paste();
  if (!before || (await api.docInspect()).slides.length !== slides.length) return;
  const added = (await ids()).filter(id => !before.has(id));
  if (added.length) await api.execute('edit.select', { ids: added });
}

const edit: OfficeEdit = {
  async target(win) {
    const { slides, selection: { shapes, text, slide } } = await deck(win).docInspect();
    if (text) {
      const range = JSON.stringify(text.anchor) !== JSON.stringify(text.caret);
      return { label: range ? 'Selected text' : 'Text box', can: { cut: range, copy: range, paste: true, delete: range, selectAll: true } };
    }
    const some = shapes.length > 0 || slides.length > 1;
    return {
      label: shapes.length > 1 ? shapes.length + ' objects' : shapes.length ? '1 object' : 'Slide ' + (slide + 1),
      can: { cut: some, copy: true, paste: true, duplicate: true, delete: some, selectAll: true },
    };
  },
  async run(win, action, clip) {
    const api = deck(win);
    const { slides, selection: { shapes, text } } = await api.docInspect();
    // With nothing selected on it, the slide itself is what people mean.
    const scope = text || shapes.length ? {} : { scope: 'slides' };
    // The bar can lag a moment behind the selection. Never take the only slide away.
    if ((action === 'cut' || action === 'delete') && !text && !shapes.length && slides.length < 2) return;
    switch (action) {
      case 'cut': case 'copy': return api.execute<Clip>('edit.' + action, scope);
      case 'paste':
        if (clip?.image) return api.execute('insert.picture', { data: clip.image.base64, name: 'Pasted picture' });
        return withNew(api, () => api.execute('edit.paste', clip ? { text: clip.text, ...(clip.html && { html: clip.html }) } : {}));
      case 'duplicate': return shapes.length ? withNew(api, () => api.execute('edit.duplicate')) : api.execute('slide.duplicate');
      case 'delete': return text ? api.execute('text.delete') : api.execute('edit.delete', scope);
      case 'selectAll': return api.execute(text ? 'text.selectAll' : 'edit.selectAll');
    }
  },
};

type SlideText = { notes?: string; shapes: { id: number; box: [number, number, number, number]; text?: string }[] };

/** Slides from the current one on. Slide text is read from top to bottom, as it is laid out. */
function reader(win: Window): ReadSource {
  const api = deck(win);
  let shown = '';
  return {
    async parts(mode = 'Slide text') {
      const { slides, selection } = await api.docInspect();
      const parts: ReadPart[] = [];
      let at = 0;
      for (let index = 0; index < slides.length; index++) {
        if (index === selection.slide) at = parts.length;
        const { notes, shapes } = await api.execute<SlideText>('slide.inspect', { index });
        if (mode === 'Speaker notes') parts.push({ id: index + ':', text: notes ?? '' });
        else for (const { id, text } of [...shapes].sort((a, b) => a.box[1] - b.box[1] || a.box[0] - b.box[0])) {
          if (text?.trim()) parts.push({ id: index + ':' + id, text });
        }
      }
      return { parts, at: { part: at, offset: 0 } };
    },
    async show({ id }) {
      if (id === shown) return;
      shown = String(id);
      const [slide, shape] = shown.split(':');
      if ((await api.docInspect()).selection.slide !== Number(slide)) await api.execute('slide.go', { index: Number(slide) });
      if (shape) await api.execute('edit.select', { ids: [Number(shape)] });
    },
    hide() { shown = ''; },
  };
}

async function snapshot(win: Window, format: 'pptx' | 'deckcraft') {
  // A query, unlike Save As, keeps the current path, undo stack and dirty flag intact.
  const { data } = await deck(win).execute<{ data: string }>('file.saveBytes', { format });
  return base64ToBytes(data);
}

async function sample(win: Window) {
  const api = deck(win);
  await api.execute('file.new', { blank: true });
  // The control channel consumes each batch in order. Each item remains editable in Pitch.
  const queue: [string, object][] = [];
  const add = (id: string, params: object) => queue.push([id, params]);
  const next = (color: string, notes: string) => {
    add('slide.new', { layout: 'blank' });
    add('design.background', { color });
    add('slide.notes', { text: notes });
  };
  const label = (text: string, x: number, y: number, size: number, color: string) => {
    add('insert.textBox', { rect: [x, y, 480, size * 1.25], text });
    add('format.fontDialog', { family: 'Inter', size, color });
  };
  const circle = (x: number, y: number, diameter: number, color: string) => {
    add('shape.insert', { preset: 'ellipse', rect: [x, y, diameter, diameter] });
    add('shape.fill', { color });
    add('shape.line', { none: true });
  };
  const ink = '191921', cream = 'FFF4EA', coral = 'FF593F';
  next(ink, 'Which shape caught your eye first? Look at the same colors in the next two arrangements.');
  label('STUDIO NORTH     /     FIELD NOTES   01', 45, 40, 14, coral);
  label('Signal', 40, 122, 104, cream);
  label('& Form', 40, 225, 104, cream);
  label('How contrast directs the eye', 45, 447, 22, cream);
  [coral, 'FB3D36', 'D02649', '952747', '60233E', '352038', ink].forEach((color, i) => {
    circle(461 + i * 52, 44 + i * 35, 452 - i * 64, color);
  });
  circle(663, 198, 76, cream);

  next(cream, 'One warm point interrupts the pattern. Move the coral circle to change the entry point.');
  label('01     /     COLOR', 45, 40, 14, ink);
  label('One point', 40, 153, 74, ink);
  label('stands out.', 40, 225, 74, ink);
  for (let i = 0; i < 9; i++) circle(513 + (i % 3) * 135, 81 + Math.floor(i / 3) * 135, 108, i === 5 ? coral : ink);

  next(coral, 'The same color now fills the slide. A change of scale gives the eye a new destination.');
  label('02     /     SCALE', 45, 40, 14, ink);
  label('Size shifts', 40, 153, 74, ink);
  label('the focus.', 40, 225, 74, ink);
  circle(484, 65, 410, ink);
  circle(740, 230, 80, cream);
  add('slide.go', { index: 0 });
  while (queue.length) await Promise.all(queue.splice(0, 24).map(([id, params]) => api.execute(id, params)));
  await api.request('ui.set', { tab: 'Home', view: 'normal', zoom: null });
}

export const pitch: OfficeAdapter = {
  id: 'pitch',
  name: 'Pitch',
  extension: 'pptx',
  localExtension: 'deckcraft',
  src: '/engines/deckcraft/index.html?host=parent&webgl',
  ready: win => typeof deck(win)?.execute === 'function',
  // DeckCraft 0.20.0 has an interface size slider in Preferences but no command for it.
  magnify: true,
  async initialize(win, scale) {
    await deck(win).request('ui.set', { dark: true, tab: 'Home' });
    // Task panes share one width and start wide. Size it now, behind the loading screen, so none is seen to shrink.
    if ((await deck(win).uiInspect()).home) return;
    await deck(win).execute('view.pane', { pane: 'format' });
    await fitPanes(win, () => pitch.panes(win), scale > 100);
    await deck(win).execute('view.pane', { pane: null });
  },
  inspect,
  edit,
  reader,
  async panes(win) {
    const { ui } = await deck(win).uiInspect();
    const width = win.innerWidth / ui.uiScale;
    const right = ui.pane ? ui.paneWidth : 0;
    return { left: ui.view === 'normal' ? ui.thumbsWidth : 0, right, edge: { left: ui.thumbsWidth, right: width - right }, width, unit: ui.uiScale };
  },
  choose: (win, tab) => tab === 'File'
    ? deck(win).execute('app.backstage', { page: 'home' })
    : deck(win).request('ui.set', { tab: tab === 'Diagram Design' ? 'SmartArt Design' : tab }),
  create: win => deck(win).execute('file.new'),
  activate: (win, index) => deck(win).execute('window.next', { index }),
  sample,
  open,
  snapshot: win => snapshot(win, 'pptx'),
  localSnapshot: win => snapshot(win, 'deckcraft'),
  commands: async win => (await deck(win).commands()).filter(c => searchable.has(c.id)).map(c => ({
    id: c.id, label: c.label, group: c.menu?.[0] ?? (c.id.startsWith('view.') ? 'View' : 'Presentation'),
    enabled: c.enabled !== false, ...(c.shortcut ? { shortcut: c.shortcut } : {}),
  })),
  run: (win, id) => deck(win).execute(id),
  undo: win => deck(win).execute('edit.undo'),
  redo: win => deck(win).execute('edit.redo'),
  present: win => deck(win).execute('show.fromStart'),
};
