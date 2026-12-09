/**
 * Quill's iPad-first shell on the web (direction A, "Tool column").
 *
 * WordCraft's page and both of its rulers fill the screen edge to edge; its
 * title bar, tab strip and status bar are clipped away. Forge's chrome floats
 * over the canvas in detached groups and never covers a ruler:
 * - the tool column, top left, 12 pt clear of both rulers;
 * - the document group, top right: documents, title, save state, export;
 * - the panel rail under it, opening Type, Styles, Outline, Review and Page as
 *   detached panels that slide in from the right edge over the canvas (the
 *   iframe and the page never move when a panel opens);
 * - the contextual bar, anchored to the selection;
 * - undo and redo, bottom right.
 * On WordCraft's File view the documents browser covers the frame; while a
 * WordCraft dialog is open the frame is shown whole and the chrome steps away.
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentRef, type ReactNode } from 'react';
import { View } from 'react-native';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { createPanelStack, type ChromeRect } from '@nitro-forge/editor-controls/chrome/chrome-model';
import { useReduceMotion } from '@nitro-forge/editor-controls/chrome/chrome-motion';
import { FloatingGroup } from '@nitro-forge/editor-controls/chrome/FloatingGroup';
import { ToolGroup, type ToolGroupTool } from '@nitro-forge/editor-controls/chrome/ToolGroup';
import { ContextBar } from '@nitro-forge/editor-controls/chrome/ContextBar';
import { DetachedPanel, DetachedPanelColumn, DetachedPanelLayer, type ChromeEventDocument } from '@nitro-forge/editor-controls/chrome/DetachedPanel';
import { useSelectionContext, useWordCraftBridge, useWordCraftCanvas, useWordCraftCommand, useWordCraftFrameRef } from './wordcraft-bridge.web';
import { WordCraftCanvasFrame } from './wordcraft-canvas.web';
import type { FrameClip, FrameRect } from './wordcraft-canvas-layout';
import type { SelectionContext } from './wordcraft-selection';
import { focusWordCraftCanvas } from './wordcraft-focus.web';
import { chromeCss, chromePalette, chromeVars, ChromeButton, clearInput, clickElement, frameWindow, groupSurface, Icon, inputFile, inputValue, type ChromeTheme, type IconName } from './quill-chrome.web';
import { QuillChrome, useLiveRead, useQuillChrome, type QuillChromeContext } from './quill-live.web';
import { ChangeBarContent, CommentBarContent, InkBarContent, TableBarContent, TextBarContent, useCommand } from './quill-context-bar.web';
import { OutlinePanel, PagePanel, ReviewPanel, StylesPanel, TypePanel } from './quill-panels.web';
import { StartScreen } from './quill-start.web';
import { CommandDeck, deckCss } from './quill-command-deck.web';

/**
 * WordCraft's rulers at 100% UI scale, measured in a browser on 2026-12-09:
 * the horizontal ruler is the top 17 pt of the canvas, the side ruler the left
 * 17 pt; its vertical scroll bar is the right 18 pt. Chrome keeps 12 pt clear.
 */
const RULER = 17;
const SCROLLBAR = 18;
const INSET = 12;
const GAP = 8;
/** A floating group of 44 pt controls: 4 pt padding and a 1 pt edge on each side. */
const GROUP = 44 + 2 * 4 + 2;

const panels: readonly { id: string; label: string; icon: IconName; render: () => ReactNode }[] = [
  { id: 'type', label: 'Type', icon: 'type', render: () => <TypePanel /> },
  { id: 'styles', label: 'Styles', icon: 'styles', render: () => <StylesPanel /> },
  { id: 'outline', label: 'Outline', icon: 'outline', render: () => <OutlinePanel /> },
  { id: 'review', label: 'Review', icon: 'review', render: () => <ReviewPanel /> },
  { id: 'page', label: 'Page', icon: 'page', render: () => <PagePanel /> },
];

/** Keeps WordCraft's appearance in step with the host theme (light or dark). */
function useWordCraftTheme(theme: ChromeTheme, loads: number) {
  const frame = useWordCraftFrameRef();
  const previous = useRef(theme);
  useEffect(() => {
    if (!loads) return;
    const hostChanged = previous.current !== theme;
    previous.current = theme;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 120_000;
    async function sync() {
      const page = frameWindow(frame.current);
      if (!page?.wordcraft) {
        if (Date.now() < deadline) timer = setTimeout(() => void sync(), 250);
        return;
      }
      try {
        const key = 'nitro-quill.appearance-initialized';
        if (!hostChanged && page.localStorage.getItem(key)) return;
        const current = await page.wordcraft.execute('ui.theme', {}) as { theme: string };
        // Seed a fresh system-default editor once; later visits keep the user's WordCraft choice.
        if (cancelled) return;
        if (current.theme !== theme && (hostChanged || current.theme === 'system')) await page.wordcraft.execute('ui.theme', { value: theme });
        if (!cancelled) page.localStorage.setItem(key, '1');
      } catch { /* Restricted storage keeps WordCraft's own appearance. */ }
    }
    void sync();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [frame, loads, theme]);
}

/** Turns WordCraft's rulers back on if a document opens with them hidden. Quill never hides them. */
function useRulersStayOn(documentOpen: boolean, run: QuillChromeContext['run']) {
  const frame = useWordCraftFrameRef();
  useEffect(() => {
    if (!documentOpen) return;
    const editor = frameWindow(frame.current)?.wordcraft;
    void editor?.execute('view.state', {}).then(view => {
      if ((view as { ruler?: boolean }).ruler === false) void run('view.ruler', {});
    }).catch(() => {});
  }, [documentOpen]);
}

type Layout = { width: number; height: number };

/** The shell. Render inside `WordCraftBridgeProvider`. */
export function QuillShell({ src, title, theme, leading }: { src: string; title: string; theme: ChromeTheme; leading?: ReactNode }) {
  const bridge = useWordCraftBridge();
  const frame = useWordCraftFrameRef();
  const canvas = useWordCraftCanvas();
  const reduceMotion = useReduceMotion();
  const palette = chromePalette(theme);
  const stack = useMemo(() => createPanelStack(), []);
  const [revision, setRevision] = useState(0);
  const [alert, setAlert] = useState('');
  const [loads, setLoads] = useState(0);
  const run = useCallback(async (id: string, params: object = {}) => {
    try {
      const result = await bridge.run(id, params);
      return result ?? true;
    } catch (cause) {
      setAlert(cause instanceof Error ? cause.message : String(cause));
      return undefined;
    } finally {
      setRevision(value => value + 1);
    }
  }, [bridge]);
  const focusCanvas = useCallback(() => focusWordCraftCanvas(frame.current), [frame]);
  const context = useMemo<QuillChromeContext>(() => ({ palette, theme, stack, run, report: setAlert, revision, focusCanvas }),
    [theme, stack, run, revision, focusCanvas]);
  useWordCraftTheme(theme, loads);
  useRulersStayOn(canvas.documentOpen, run);
  useEffect(() => {
    if (!alert) return;
    const timer = setTimeout(() => setAlert(''), 7000);
    return () => clearTimeout(timer);
  }, [alert]);
  // Leaving the document closes its panels; they would describe nothing.
  useEffect(() => { if (!canvas.documentOpen || canvas.backstage) stack.getState().dismissAll('host'); }, [canvas.documentOpen, canvas.backstage, stack]);
  const canvasDocuments = useMemo(() => [(frame.current as unknown as { contentDocument?: ChromeEventDocument | null } | null)?.contentDocument ?? null], [frame, loads]);

  return <QuillChrome value={context}>
    <style>{chromeCss + deckCss}</style>
    <div className="qf" data-reduce-motion={reduceMotion ? 'true' : 'false'}
      style={{ ...chromeVars(palette, theme), flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0, minWidth: 0, position: 'relative', background: palette.desk, colorScheme: theme }}>
      {/* WordCraft's command flow sits in its own band above the canvas, so it never covers a ruler or the page. */}
      {canvas.ready && canvas.documentOpen && !canvas.backstage && <CommandDeck documentGroup={<DocumentGroup />} trailing={null} />}
      <DetachedPanelLayer stack={stack} canvasDocuments={canvasDocuments} style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
        <WordCraftCanvasFrame src={src} title={title} theme={theme} onLoad={() => setLoads(count => count + 1)}>
          {(clip, toHost) => <Overlay clip={clip} toHost={toHost} leading={leading} />}
        </WordCraftCanvasFrame>
      </DetachedPanelLayer>
      {!!alert && <div role="alert" className="qf-bar-rise" style={{
        position: 'absolute', left: '50%', bottom: INSET + GROUP + GAP, transform: 'translateX(-50%)', zIndex: 80,
        maxWidth: 'min(520px, calc(100% - 32px))', display: 'flex', alignItems: 'center', gap: 8, padding: '4px 4px 4px 14px',
        background: palette.surface, border: `1px solid ${palette.edge}`, borderRadius: forgeRadius.md, boxShadow: palette.groupShadow,
      }}>
        <span className="qf-alert" style={{ fontSize: 13 }}>{alert}</span>
        <ChromeButton label="Dismiss message" icon="close" onPress={() => setAlert('')} />
      </div>}
    </div>
  </QuillChrome>;
}

function Overlay({ clip, toHost, leading }: { clip: FrameClip; toHost: (rect: FrameRect) => FrameRect; leading?: ReactNode }) {
  const canvas = useWordCraftCanvas();
  const { palette } = useQuillChrome();
  // A WordCraft dialog opened from the File view (Save as, Options) shows over the document browser.
  if (canvas.backstage && !canvas.dialogs.length) return <StartScreen leading={leading} />;
  if (!canvas.ready) return <div className="qf" aria-live="polite" style={{ position: 'absolute', inset: 0, zIndex: 40, background: palette.desk,
    display: 'flex', alignItems: 'center', justifyContent: 'center', color: palette.muted, fontSize: 14 }}>Opening Quill…</div>;
  // A dialog, or no document: WordCraft is shown whole and Forge's chrome steps aside.
  if (!clip.clipped) return null;
  const width = clip.frame.width - clip.insets.left - clip.insets.right;
  const height = clip.frame.height - clip.insets.top - clip.insets.bottom;
  return <Chrome layout={{ width, height }} caret={canvas.caret ? toHost(canvas.caret) : null} />;
}

type Measured = Record<string, ChromeRect>;

function Chrome({ layout, caret }: { layout: Layout; caret: FrameRect | null }) {
  const { palette, stack } = useQuillChrome();
  const context = useSelectionContext();
  const open = useSyncExternalStore(stack.subscribe, () => stack.getState().open, () => stack.getState().open);
  const [measured, setMeasured] = useState<Measured>({});
  const panelColumn = useRef<ComponentRef<typeof View>>(null);
  useEffect(() => { if (!open.length) stack.getState().setRegion('panel-column', undefined); }, [open.length, stack]);
  const measure = (key: string) => (event: { nativeEvent: { layout: { x: number; y: number; width: number; height: number } } }) => {
    const { x, y, width, height } = event.nativeEvent.layout;
    setMeasured(current => {
      const prior = current[key];
      if (prior && prior.x === x && prior.y === y && prior.width === width && prior.height === height) return current;
      return { ...current, [key]: { x, y, width, height } };
    });
  };
  const top = RULER + INSET;
  const right = SCROLLBAR + INSET;
  // The document card moved into the command deck, so the panel rail starts at the top.
  const railTop = top;
  const panelRight = right + GROUP + GAP;
  const narrow = layout.width < 1000;
  const panelWidth = Math.min(288, layout.width - panelRight - RULER - INSET - GROUP - GAP);
  const panelLeft = layout.width - panelRight - panelWidth;
  // On a narrow canvas a panel takes the half of the height the selection is not in, so it never hides the selection.
  const caretInPanelLane = narrow && !!caret && caret.x + 8 >= panelLeft;
  const caretLow = !!caret && caret.y > layout.height / 2;
  // Chosen when the first panel opens and kept while any panel is open, so panels never jump as the caret moves.
  const [panelsAtBottom, setPanelsAtBottom] = useState(false);
  const wantsBottom = caretInPanelLane && !caretLow;
  const anyOpen = open.length > 0;
  useEffect(() => { if (anyOpen) setPanelsAtBottom(wantsBottom); }, [anyOpen]);
  const panelMaxHeight = narrow
    ? Math.max(220, Math.floor(layout.height / 2) - railTop)
    : Math.min(560, layout.height - railTop - SCROLLBAR - INSET - GROUP - GAP);
  const obstacles = [
    { x: 0, y: 0, width: layout.width, height: RULER },
    { x: 0, y: 0, width: RULER, height: layout.height },
    ...Object.values(measured),
  ];
  return <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, top: 0, width: layout.width, height: layout.height }}>
    <View pointerEvents="box-none" onLayout={measure('tools')} style={{ position: 'absolute', left: RULER + INSET, top, gap: GAP }}>
      <ToolColumn />
    </View>
    <View pointerEvents="box-none" onLayout={measure('rail')} style={{ position: 'absolute', right, top: railTop }}>
      <FloatingGroup label="Panels" role="toolbar" direction="column" enterFrom="right" stack={stack} regionKey="panel-rail"
        style={groupSurface(palette)}>
        {panels.map(panel => <ChromeButton key={panel.id} label={panel.label} icon={panel.icon} expanded={open.includes(panel.id)}
          onPress={() => stack.getState().toggle(panel.id)} />)}
      </FloatingGroup>
    </View>
    <View pointerEvents="box-none" ref={panelColumn} onLayout={() => {
      // Panels slide in, so their own measurement can land mid-flight; the column they sit in never moves.
      (panelColumn.current as unknown as { measureInWindow?(callback: (x: number, y: number, width: number, height: number) => void): void } | null)
        ?.measureInWindow?.((x, y, width, height) => stack.getState().setRegion('panel-column', open.length ? { x, y, width, height } : undefined));
    }} style={{ position: 'absolute', right: panelRight, width: panelWidth, zIndex: 60,
      ...(panelsAtBottom ? { bottom: SCROLLBAR + INSET + GROUP + GAP } : { top: railTop }) }}>
      <DetachedPanelColumn>
        {open.map(id => {
          const panel = panels.find(entry => entry.id === id);
          if (!panel) return null;
          return <div key={id} className="qf-panel-slide" style={{ width: panelWidth }}>
            <DetachedPanel stack={stack} id={id} label={panel.label} width={panelWidth} enterFrom="right"
              maxHeight={open.length > 1 ? Math.max(200, Math.floor(panelMaxHeight / open.length) - GAP) : panelMaxHeight}
              style={groupSurface(palette, 'panel')}>
              {panel.render()}
            </DetachedPanel>
          </div>;
        })}
      </DetachedPanelColumn>
    </View>
    <View pointerEvents="box-none" onLayout={measure('history')} style={{ position: 'absolute', right, bottom: SCROLLBAR + INSET }}>
      <HistoryGroup />
    </View>
    <SelectionBar context={context} caret={caret} layout={layout} obstacles={obstacles}
      rightLimit={open.length ? panelLeft - GAP : layout.width - SCROLLBAR - INSET} />
  </View>;
}

function drawToolOf(mode: unknown): string {
  if (typeof mode === 'string') return mode;
  if (mode && typeof mode === 'object') {
    const [key, value] = Object.entries(mode)[0] ?? [];
    return typeof value === 'string' ? value : key ?? 'select';
  }
  return 'select';
}

const tools: readonly ToolGroupTool[] = [
  { id: 'select', label: 'Write', icon: <Icon name="write" size={20} /> },
  { id: 'lasso', label: 'Lasso select ink', icon: <Icon name="lasso" size={20} /> },
  { id: 'ink', label: 'Ink', icon: <Icon name="ink" size={20} />, variants: [
    { id: 'pen', label: 'Pen', icon: <Icon name="ink" size={20} /> },
    { id: 'pencil', label: 'Pencil', icon: <Icon name="pencil" size={20} /> },
    { id: 'highlighter', label: 'Highlighter', icon: <Icon name="highlighter" size={20} /> },
  ] },
  { id: 'eraser', label: 'Eraser', icon: <Icon name="eraser" size={20} /> },
];
const toolCommands: Record<string, string> = {
  select: 'draw.select', lasso: 'draw.lasso', pen: 'draw.pen', pencil: 'draw.pencil', highlighter: 'draw.highlighter', eraser: 'draw.eraser',
};

function ToolColumn() {
  const { palette, stack, run, focusCanvas } = useQuillChrome();
  const view = useLiveRead(editor => editor.execute('view.state', {}) as Promise<{ draw?: { mode?: unknown } }>);
  const active = drawToolOf(view?.draw?.mode);
  const [inkVariant, setInkVariant] = useState('pen');
  const table = useCommand('insert.table');
  const comment = useCommand('review.newComment');
  const [flyout, setFlyout] = useState<'comment' | 'insert' | null>(null);
  return <>
    <View style={{ borderRadius: forgeRadius.md, boxShadow: palette.groupShadow } as object}>
      <ToolGroup tools={tools} edge="left" label="Tools" stack={stack}
        selectedId={['pen', 'pencil', 'highlighter'].includes(active) ? active : active}
        groupSelection={{ ink: ['pen', 'pencil', 'highlighter'].includes(active) ? active : inkVariant }}
        onSelect={id => {
          if (['pen', 'pencil', 'highlighter'].includes(id)) setInkVariant(id);
          const command = toolCommands[id];
          if (command) void run(command, {}).then(() => { if (id === 'select') focusCanvas(); });
        }} />
    </View>
    <View style={{ position: 'relative' }}>
      <FloatingGroup label="Add to the document" role="toolbar" direction="column" enterFrom="left" stack={stack} regionKey="tool-actions"
        style={groupSurface(palette)}>
        <ChromeButton label="Comment" icon="comment" expanded={flyout === 'comment'} disabled={!comment.enabled}
          onPress={() => setFlyout(value => value === 'comment' ? null : 'comment')} />
        <ChromeButton label="Insert table, 3 by 3" icon="table" disabled={!table.enabled}
          onPress={() => { setFlyout(null); void table.run({ rows: 3, cols: 3 }); }} />
        <ChromeButton label="Insert" icon="insert" expanded={flyout === 'insert'}
          onPress={() => setFlyout(value => value === 'insert' ? null : 'insert')} />
      </FloatingGroup>
      {flyout && <div className="qf-bar-rise" style={{ position: 'absolute', left: GROUP + GAP, top: flyout === 'comment' ? 0 : 2 * 46 }}>
        <FloatingGroup label={flyout === 'comment' ? 'New comment' : 'Insert'} role="group" direction={flyout === 'comment' ? 'row' : 'column'}
          enterFrom="left" stack={stack} regionKey="tool-flyout" style={{ ...groupSurface(palette), alignItems: 'stretch' }}>
          {flyout === 'comment' ? <CommentComposer onDone={() => setFlyout(null)} /> : <InsertMenu onDone={() => setFlyout(null)} />}
        </FloatingGroup>
      </div>}
    </View>
  </>;
}

function CommentComposer({ onDone }: { onDone: () => void }) {
  const comment = useCommand('review.newComment');
  const [text, setText] = useState('');
  return <form className="qf-row" style={{ gap: 6, paddingLeft: 6 }} onSubmit={event => {
    event.preventDefault();
    if (text.trim()) void comment.run({ text: text.trim() }).then(result => { if (result !== undefined) onDone(); });
  }}>
    <input className="qf-field" style={{ borderRadius: forgeRadius.sm }} aria-label="Comment on the selection" placeholder="Comment on the selection" autoFocus value={text}
      onChange={event => setText(inputValue(event.currentTarget))} onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); onDone(); } }} />
    <button type="submit" className="qf-btn qf-primary" style={{ borderRadius: forgeRadius.sm }} disabled={!text.trim() || !comment.enabled}>Comment</button>
  </form>;
}

function InsertMenu({ onDone }: { onDone: () => void }) {
  const { report } = useQuillChrome();
  const items: { id: string; label: string; icon: IconName; params?: object }[] = [
    { id: 'insert.pageBreak', label: 'Page break', icon: 'pageBreak' },
    { id: 'insert.horizontalLine', label: 'Horizontal line', icon: 'rule' },
    { id: 'insert.dateTime', label: 'Today’s date', icon: 'date' },
    { id: 'insert.textBox', label: 'Text box', icon: 'textBox' },
  ];
  const picture = useCommand('insert.picture');
  const picker = useRef<HTMLInputElement>(null);
  return <div role="menu" aria-label="Insert" style={{ display: 'flex', flexDirection: 'column', minWidth: 200 }}>
    {items.map(item => <InsertItem key={item.id} {...item} onDone={onDone} />)}
    <button type="button" role="menuitem" className="qf-btn qf-list-btn" style={{ borderRadius: forgeRadius.sm }} disabled={!picture.enabled}
      onClick={() => clickElement(picker.current)}><Icon name="picture" /><span>Picture</span></button>
    <input ref={picker} type="file" accept="image/png,image/jpeg,image/gif,image/svg+xml,image/webp" hidden onChange={async event => {
      const file = inputFile(event.currentTarget);
      clearInput(event.currentTarget);
      if (!file) return;
      try {
        const bytes = new Uint8Array(await file.arrayBuffer());
        let binary = '';
        for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
        const result = await picture.run({ path: file.name, data: btoa(binary), alt: file.name.replace(/\.[^.]+$/, '') });
        if (result !== undefined) onDone();
      } catch (cause) { report(`${file.name} could not be read. ${cause instanceof Error ? cause.message : ''}`.trim()); }
    }} />
  </div>;
}

function InsertItem({ id, label, icon, params, onDone }: { id: string; label: string; icon: IconName; params?: object; onDone: () => void }) {
  const command = useCommand(id);
  return <button type="button" role="menuitem" className="qf-btn qf-list-btn" style={{ borderRadius: forgeRadius.sm }} disabled={!command.enabled}
    onClick={() => { void command.run(params ?? {}).then(result => { if (result !== undefined) onDone(); }); }}>
    <Icon name={icon} /><span>{label}</span>
  </button>;
}

function DocumentGroup() {
  const { palette, stack, run } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const [exporting, setExporting] = useState(false);
  const save = useCommand('file.save');
  const pdf = useCommand('file.exportPdf');
  const info = useLiveRead(async editor => {
    const inspect = await editor.uiInspect({}) as { document?: number; documents?: { id: number; path: string | null }[] };
    return { path: inspect.documents?.find(entry => entry.id === inspect.document)?.path ?? null };
  });
  const name = canvas.title ?? 'Untitled';
  const state = canvas.dirty ? 'Unsaved changes' : info?.path ? 'Saved' : 'Not saved yet';
  return <View style={{ position: 'relative', alignItems: 'flex-start' }}>
    <FloatingGroup label="Document" role="toolbar" direction="row" enterFrom="top" stack={stack} regionKey="document" style={groupSurface(palette)}>
      <ChromeButton label="Documents" icon="docs" onPress={() => { void run('ui.tab', { tab: 'File' }); }} />
      <div className="qf-title" aria-live="polite">
        <b>{name}</b>
        <span>{state}</span>
      </div>
      <span className="qf-sep" aria-hidden="true" />
      <ChromeButton label="Export" icon="export" expanded={exporting} onPress={() => setExporting(value => !value)} />
    </FloatingGroup>
    {exporting && <div className="qf-bar-rise" style={{ position: 'absolute', left: 0, top: GROUP + GAP, zIndex: 95 }}>
      <FloatingGroup label="Export" role="group" direction="column" enterFrom="top" stack={stack} regionKey="export-menu"
        style={{ ...groupSurface(palette), alignItems: 'stretch' }}>
        <div role="menu" aria-label="Export" style={{ display: 'flex', flexDirection: 'column', minWidth: 230 }}>
          <button type="button" role="menuitem" className="qf-btn qf-list-btn" style={{ borderRadius: forgeRadius.sm }} disabled={!save.enabled}
            onClick={() => { setExporting(false); void save.run({}); }}><Icon name="file" /><span>Word document (.docx)</span></button>
          <button type="button" role="menuitem" className="qf-btn qf-list-btn" style={{ borderRadius: forgeRadius.sm }} disabled={!pdf.enabled}
            onClick={() => { setExporting(false); void pdf.run({ path: name.replace(/[\\/:*?"<>|]/g, '') + '.pdf' }); }}><Icon name="export" /><span>PDF</span></button>
        </div>
      </FloatingGroup>
    </div>}
  </View>;
}

function HistoryGroup() {
  const { palette, stack } = useQuillChrome();
  const undo = useWordCraftCommand('edit.undo');
  const redo = useWordCraftCommand('edit.redo');
  const { run } = useQuillChrome();
  return <FloatingGroup label="History" role="toolbar" direction="row" enterFrom="bottom" stack={stack} regionKey="history" style={groupSurface(palette)}>
    <ChromeButton label="Undo" icon="undo" disabled={!undo.enabled} onPress={() => { void run('edit.undo', {}); }} />
    <ChromeButton label="Redo" icon="redo" disabled={!redo.enabled} onPress={() => { void run('edit.redo', {}); }} />
  </FloatingGroup>;
}

function SelectionBar({ context, caret, layout, obstacles, rightLimit }: {
  context: SelectionContext; caret: FrameRect | null; layout: Layout; obstacles: ChromeRect[]; rightLimit: number;
}) {
  const { stack } = useQuillChrome();
  const view = useLiveRead(editor => editor.execute('view.state', {}) as Promise<{ draw?: { mode?: unknown } }>, context === 'ink');
  const range = useLiveRead(async editor => {
    const selection = await editor.execute('document.selection', {}) as { anchor: { path: number[]; off: number }; focus: { path: number[]; off: number } };
    return selection.anchor.off !== selection.focus.off || selection.anchor.path.join('.') !== selection.focus.path.join('.');
  });
  const showText = context === 'text' && !!range;
  if (!caret || context === 'none' || (context === 'text' && !showText)) return null;
  // Open panels own the right of the canvas; the bar stays to their left.
  const bounds = { x: RULER + INSET, y: RULER + INSET, width: Math.max(0, rightLimit - RULER - INSET), height: layout.height - RULER - SCROLLBAR - 2 * INSET };
  return <ContextBar context={context} label="Selection" stack={stack}
    anchor={{ rect: caret, bounds, obstacles }}
    announce={{ table: 'Table tools', trackedChange: 'Tracked change', comment: 'Comment', ink: 'Ink tools', text: 'Text tools' }}
    contexts={{
      text: <BarSurface><TextBarContent onOpenStyles={() => stack.getState().show('styles')} /></BarSurface>,
      table: <BarSurface><TableBarContent /></BarSurface>,
      trackedChange: <BarSurface><ChangeBarContent /></BarSurface>,
      comment: <BarSurface><CommentBarContent /></BarSurface>,
      ink: <BarSurface><InkBarContent mode={drawToolOf(view?.draw?.mode)} /></BarSurface>,
    }} />;
}

/** The bar's contents rise into place when the bar appears. */
function BarSurface({ children }: { children: ReactNode }) {
  return <div className="qf-bar-rise" style={{ display: 'flex' }}>{children}</div>;
}
