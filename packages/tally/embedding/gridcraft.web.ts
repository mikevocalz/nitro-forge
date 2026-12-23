import { base64ToBytes, bytesToBase64 } from '@nitro-forge/ignition';
import { clickCanvas, fitPanes } from '../../studio-workspace/office-web/panes.web';
import type { Clip, OfficeAdapter, OfficeCommand, OfficeEdit, OfficeState } from '../../studio-workspace/office-web/contract';

interface Workbook {
  title: string;
  dirty: boolean;
  activeCell: string;
  selection: string;
  activeSheet: number;
  sheets: Array<{
    name: string;
    tables: Array<{ range: string }>;
    charts: Array<{ id: number }>;
  }>;
  undo: string[];
  redo: string[];
}

interface GridUI {
  ui: { ribbonTab: string; interfaceScale: number };
  selectedChart: number | null;
  selectedObject: { id: number; kind: string } | null;
  editor: { text?: string } | null;
  backstage: string | null;
  dialog: unknown;
  message: unknown;
  activeDocument: number;
  documents: Array<{ title: string }>;
  grid: [number, number, number, number];
  window: [number, number];
  windows: Array<{ active: boolean; doc: number }>;
}

interface GridCraft {
  execute<T = unknown>(id: string, params: object): Promise<T>;
  request(method: string, params: object): Promise<unknown>;
  uiInspect(): Promise<GridUI>;
  docInspect(): Promise<Workbook>;
  commands(): Promise<Array<Omit<OfficeCommand, 'shortcut'> & { menu?: string[]; shortcut: string | null }>>;
}

function grid(win: Window) {
  return (win as Window & { gridcraft: GridCraft }).gridcraft;
}

const tabs = ['Home', 'Insert', 'Draw', 'Page Layout', 'Formulas', 'Data', 'Review', 'View', 'Automate'];

function coordinates(address: string) {
  const match = /^([A-Z]+)(\d+)$/.exec(address);
  if (!match) return;
  let column = 0;
  for (const letter of match[1]!) column = column * 26 + letter.charCodeAt(0) - 64;
  return { column, row: Number(match[2]) };
}

function contains(range: string, address: string) {
  const [start, end = start] = range.split(':');
  const a = coordinates(start!), b = coordinates(end!), cell = coordinates(address);
  return a && b && cell && cell.column >= a.column && cell.column <= b.column && cell.row >= a.row && cell.row <= b.row;
}

async function inspect(win: Window): Promise<OfficeState> {
  const api = grid(win);
  const [ui, book] = await Promise.all([api.uiInspect(), api.docInspect()]);
  const sheet = book.sheets[book.activeSheet];
  const tab = ui.ui.ribbonTab;
  const visible = [...tabs];
  if (sheet?.tables.some(table => contains(table.range, book.activeCell))) visible.push('Table Design');
  if (ui.selectedChart != null) visible.push('Chart Design');
  if (tab === 'Header & Footer') visible.push(tab);

  // document.inspect reports only the latest twenty labels on either side.
  const history = book.undo.length === 20 || book.redo.length === 20
    ? await api.execute<Pick<Workbook, 'undo' | 'redo'>>('history.list', {})
    : book;
  const modal = !!ui.backstage;
  return {
    docId: ui.windows.find(w => w.active)?.doc ?? ui.activeDocument,
    documents: ui.documents.map(({ title }, index) => ({ title, index, active: index === ui.activeDocument })),
    title: book.title,
    dirty: book.dirty,
    editing: !!(ui.editor || ui.dialog || ui.message),
    // A save enters the text of the open cell, which would reject an unfinished formula.
    fragile: !!(ui.dialog || ui.message || ui.editor?.text?.startsWith('=')),
    canUndo: history.undo.length > 0,
    canRedo: history.redo.length > 0,
    revision: JSON.stringify([history.undo, history.redo]),
    detail: [sheet?.name, book.activeCell].filter(Boolean).join(' · '),
    tabs: visible,
    tab,
    modal,
    // chrome=none removes GridCraft's title bar and File tab. Replace only the
    // remaining tab row, preserving its live scrollable ribbon and formula bar.
    top: modal ? 0 : Math.round(32 * ui.ui.interfaceScale / 100),
  };
}

// Search invokes only menu commands that work on the current selection, or
// opens GridCraft's own settings dialog for commands that require arguments.
const direct = new Set([
  'edit.selectAll', 'edit.undo', 'edit.redo', 'edit.copy', 'edit.cut', 'edit.paste',
  'edit.clearAll', 'edit.clearFormats', 'edit.clearContents', 'edit.clearComments',
  'edit.fillDown', 'edit.fillRight', 'edit.fillUp', 'edit.fillLeft', 'edit.flashFill', 'edit.formatPainter',
  'home.bold', 'home.italic', 'home.underline', 'home.doubleUnderline', 'home.strikethrough',
  'home.increaseFontSize', 'home.decreaseFontSize', 'home.superscript', 'home.subscript',
  'home.alignLeft', 'home.alignCenter', 'home.alignRight', 'home.alignTop', 'home.alignMiddle',
  'home.alignBottom', 'home.wrapText', 'home.increaseIndent', 'home.decreaseIndent',
  'home.mergeCenter', 'home.mergeAcross', 'home.mergeCells', 'home.unmergeCells',
  'home.accounting', 'home.percent', 'home.comma', 'home.increaseDecimal', 'home.decreaseDecimal',
  'home.autofitRowHeight', 'home.autofitColumnWidth', 'home.hideRows', 'home.hideColumns',
  'home.unhideRows', 'home.unhideColumns', 'home.insertRows', 'home.insertColumns', 'home.insertSheet',
  'insert.table', 'insert.chart', 'insert.checkbox', 'insert.textBox', 'insert.pivotTable', 'insert.slicer',
  'draw.pen', 'draw.eraser', 'draw.lasso', 'draw.inkToShape',
  'data.group', 'data.ungroup', 'data.hideDetail', 'data.showDetail',
  'data.sortAscending', 'data.sortDescending', 'data.filter', 'data.clearFilter', 'data.reapply',
  'data.refreshAll', 'formulas.autoSum', 'formulas.showFormulas', 'formulas.calculateNow',
  'formulas.calculateSheet', 'formulas.tracePrecedents', 'formulas.traceDependents', 'formulas.removeArrows',
  'review.previousComment', 'review.nextComment', 'review.showComments', 'review.showAllNotes',
  'view.freezePanes', 'view.freezeFirstColumn', 'view.freezeTopRow', 'view.unfreezePanes',
  'view.gridlines', 'view.headings', 'view.zoom100', 'view.zoomToSelection', 'view.formulaBar',
  'view.normal', 'view.pageLayout', 'view.pageBreakPreview', 'view.split', 'view.expandFormulaBar',
]);

const dialogs: Record<string, string> = {
  'edit.find': 'find', 'edit.replace': 'find', 'edit.goTo': 'goTo', 'edit.goToSpecial': 'goToSpecial',
  'edit.pasteSpecial': 'pasteSpecial', 'edit.fillSeries': 'series', 'sheet.rename': 'renameSheet',
  'home.formatCells': 'formatCells', 'home.rowHeight': 'rowHeight', 'home.columnWidth': 'columnWidth',
  'home.conditionalFormat': 'newFormattingRule', 'home.manageRules': 'manageRules',
  'insert.sparkline': 'sparkline', 'insert.link': 'insertLink', 'insert.recommendedCharts': 'recommendedCharts',
  'insert.equation': 'equation', 'data.analysisToolPak': 'analysisToolPak', 'data.outlineSettings': 'outlineSettings',
  'data.validation': 'dataValidation', 'data.sort': 'sort', 'data.textToColumns': 'textToColumns',
  'data.removeDuplicates': 'removeDuplicates', 'data.goalSeek': 'goalSeek', 'data.solver': 'solver',
  'data.advancedFilter': 'advancedFilter', 'data.subtotal': 'subtotal', 'data.forecastSheet': 'forecastSheet',
  'formulas.nameManager': 'nameManager', 'formulas.insertFunction': 'insertFunction',
  'formulas.defineName': 'defineName', 'formulas.evaluateFormula': 'evaluateFormula',
  'review.protectSheet': 'protectSheet', 'review.protectWorkbook': 'protectWorkbook',
  'review.newComment': 'comment', 'review.newNote': 'comment', 'review.allowEditRanges': 'allowEditRanges',
  'view.macros': 'macros', 'automate.newScript': 'macroEditor',
  'review.spelling': 'spelling', 'review.workbookStatistics': 'statistics',
  'review.checkAccessibility': 'accessibility', 'view.zoom': 'zoom', 'pageLayout.pageSetup': 'pageSetup',
};

const dialogOptions: Record<string, object> = {
  'edit.replace': { replace: true },
  'review.newNote': { threaded: false },
  'insert.sparkline': { type: 'line' },
};

async function exportFile(win: Window, format: string) {
  const pdf = format === 'pdf';
  const result = await grid(win).execute<{ base64: string }>(
    pdf ? 'file.exportPdf' : 'file.saveBytes', pdf ? { sheets: 'all' } : { format },
  );
  return base64ToBytes(result.base64);
}

async function sample(win: Window) {
  const api = grid(win);
  await api.execute('file.new', { sample: 'sales' });
  const sheet = (await api.docInspect()).sheets[0]!;
  const [revenue, share] = sheet.charts;
  // The sample includes a real table with quarterly totals, growth formulas,
  // sparklines and charts. Keep the total formula visible in the formula bar.
  await Promise.all([
    api.execute('home.rowHeight', { rows: '2:2', height: 38 }),
    api.execute('home.rowHeight', { rows: '3:3', height: 28 }),
    api.execute('home.rowHeight', { rows: '4:11', height: 34 }),
    api.execute('home.rowHeight', { rows: '14:17', height: 29 }),
    api.execute('home.columnWidth', { cols: 'A:A', width: 30 }),
    api.execute('home.columnWidth', { cols: 'C:I', width: 105 }),
    api.execute('home.columnWidth', { cols: 'G:G', width: 138 }),
    api.execute('home.fontColor', { range: 'B2', color: '#0B574C' }),
    api.execute('home.fillColor', { range: 'B14:C17', color: '#E8F7F2' }),
    api.execute('cell.set', { cell: 'B17', input: 'Q1 to Q4 growth' }),
    api.execute('table.style', { table: 'Sales', style: 'TableStyleMedium4' }),
    revenue && api.execute('chart.changeColors', { chart: revenue.id, colors: ['#184F5A', '#0B937B', '#48C896', '#FAAE43'] }),
    revenue && api.execute('chart.set', { chart: revenue.id, at: 'K4', width: 490, height: 272 }),
    share && api.execute('chart.set', { chart: share.id, at: 'K13', width: 490, height: 270, style: 10 }),
    api.execute('selection.set', { range: 'G5' }),
  ]);
}

const edit: OfficeEdit = {
  async target(win) {
    const [ui, book] = await Promise.all([grid(win).uiInspect(), grid(win).docInspect()]);
    // GridCraft copies cells only, even while a chart or picture is selected.
    if (ui.selectedObject) return { label: 'Selected ' + ui.selectedObject.kind, can: { delete: true, selectAll: true } };
    return { label: book.selection.replace(':', ' to '), can: { cut: true, copy: true, paste: true, duplicate: !book.selection.includes(','), delete: true, selectAll: true } };
  },
  async run(win, action, clip) {
    const api = grid(win);
    switch (action) {
      case 'cut': case 'copy': return api.execute<Clip>('edit.' + action, { html: true });
      case 'paste':
        if (clip?.image) return api.execute('insert.picture', { base64: clip.image.base64, mime: clip.image.type });
        return api.execute('edit.paste', clip ? { text: clip.text, ...(clip.html && { html: clip.html }) } : {});
      case 'duplicate': {
        // The copy goes straight below, and the cells there move down.
        const range = (await api.docInspect()).selection;
        const [first, last = first] = range.split(':');
        await api.execute('edit.copy', { range });
        await api.execute('home.insertCopiedCells', { at: /^\D*/.exec(first!)![0] + (Number(/\d+$/.exec(last!)![0]) + 1), shift: 'down' });
        await api.execute('edit.clearClipboard', {});
        return;
      }
      case 'delete': {
        const { selectedObject } = await api.uiInspect();
        return selectedObject ? api.execute('object.delete', selectedObject) : api.execute('edit.clearContents', {});
      }
      case 'selectAll': return api.execute('edit.selectAll', {});
    }
  },
};

export const tally: OfficeAdapter = {
  id: 'tally',
  name: 'Tally',
  extension: 'xlsx',
  src: '/engines/gridcraft/index.html?host=parent&chrome=none&webgl',
  ready: win => typeof grid(win)?.execute === 'function',
  initialize: async (win, percent) => {
    await grid(win).request('ui.set', { dark: true, ribbonCollapsed: false });
    await grid(win).execute('view.interfaceScale', { percent });
    // Side panes share one width and start wide. Size it now, behind the loading screen, so none is seen to shrink.
    await grid(win).request('ui.dialog', { name: 'selectionPane' });
    await fitPanes(win, () => tally.panes(win), percent > 100);
    const { grid: [, top], window: [width] } = await grid(win).uiInspect();
    const unit = win.innerWidth / width;
    // GridCraft closes a pane only from its own button.
    await clickCanvas(win, [(width - 22) * unit, (top - 1) * unit]);
  },
  inspect,
  edit,
  async panes(win) {
    const { grid: [x, , cells], window: [width] } = await grid(win).uiInspect();
    // The scroll bar and its edge sit between the cells and a pane.
    const edge = x + cells + 15;
    return { left: 0, right: Math.max(0, Math.round(width - edge)), edge: { left: 0, right: edge }, width, unit: win.innerWidth / width };
  },
  activate: (win, index) => grid(win).execute('window.activate', { index }),
  choose: (win, tab) => grid(win).request('ui.ribbon', { tab }),
  create: win => grid(win).execute('file.new', {}),
  sample,
  open: (win, name, bytes) => grid(win).execute('file.open', { name, base64: bytesToBase64(bytes) }),
  snapshot: win => exportFile(win, 'xlsx'),
  formats: ['pdf', 'csv', 'tsv', 'html', 'json'],
  exportFile,
  async commands(win) {
    const entries = await grid(win).commands();
    return entries.filter(c => direct.has(c.id) || Object.hasOwn(dialogs, c.id))
      .map(({ id, label, menu, shortcut, enabled }) => ({
        id, label, group: menu?.[0] ?? 'View', shortcut: shortcut ?? '', enabled: enabled !== false,
      }));
  },
  run(win, id) {
    const name = dialogs[id];
    return name ? grid(win).request('ui.dialog', { name, ...dialogOptions[id] }) : grid(win).execute(id, {});
  },
  undo: win => grid(win).execute('edit.undo', {}),
  redo: win => grid(win).execute('edit.redo', {}),
};
