import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { createPanelStack } from '@nitro-forge/editor-controls/chrome/chrome-model';
import { useReduceMotion } from '@nitro-forge/editor-controls/chrome/chrome-motion';
import { FloatingGroup } from '@nitro-forge/editor-controls/chrome/FloatingGroup';
import { DetachedPanel, DetachedPanelLayer, type ChromeEventDocument } from '@nitro-forge/editor-controls/chrome/DetachedPanel';
import { useSelectionContext, useWordCraftBridge, useWordCraftCanvas, useWordCraftFrameRef, type WordCraftPageApi } from './wordcraft-bridge.web';
import { WordCraftCanvasFrame } from './wordcraft-canvas.web';
import { focusWordCraftCanvas } from './wordcraft-focus.web';
import { chromeCss, chromePalette, chromeVars, ChromeButton, FormatToolbar, clearInput, clickElement, frameWindow, groupSurface, Icon, inputFile, type ChromeTheme, type IconName } from './quill-chrome.web';
import { QuillChrome, useEditorApi, useLiveRead, useQuillChrome, type QuillChromeContext } from './quill-live.web';
import { ChangeBarContent, CommentBarContent, InkBarContent, TableBarContent, TextBarContent, useCommand } from './quill-context-bar.web';
import { OutlinePanel, PagePanel, ReviewPanel, StylesPanel, TypePanel } from './quill-panels.web';
import { QuillMark, QuillName, StartScreen } from './quill-start.web';
import { QuillStartupNotice } from './quill-startup.web';
import { CommandDeck, deckCss } from './quill-command-deck.web';
import { quillExportTargets } from './quill-file-export';
import { DesktopInspector, inspectorCss } from './quill-inspector.web';
import { DesktopRail, desktopCss, useDesktopLayout } from './quill-desktop.web';
import { isTablet, useTablet } from '@nitro-forge/studio-workspace/tablet';
import { HoldHelp } from '@nitro-forge/studio-workspace/help';
import { QuillRibbon, ribbonCss, simpleTabs } from './quill-ribbon.web';
import { useAutoSave } from './quill-autosave.web';
import { tableTabs } from './quill-commands';
import { studioToolsCss } from './quill-studio-tools.web';
import { editorCss } from './quill-editor-style.web';
import { clickCanvas, fitPanes } from '../../studio-workspace/office-web/panes.web';
import { EditBar, editCss } from '../../studio-workspace/office-web/edit.web';
import { ReadAloudBar, ReadAloudButton, readAloudCss, useReadAloud, type ReadAloud } from '../../studio-workspace/office-web/read-aloud.web';
import { quillReader } from './quill-read.web';
import { editTarget, runEdit } from './quill-edit.web';
import { SaveFailed, recoveryCss } from '../../studio-workspace/office-web/recovery.web';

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


type ShellProps = { src: string; title: string; theme: ChromeTheme; leading?: ReactNode; trailing?: ReactNode };

/** One persistent rendering surface for Quill and the complete WordCraft tools. */
export function QuillShell({ src, title, theme, leading, trailing }: ShellProps) {
  const bridge = useWordCraftBridge();
  const frame = useWordCraftFrameRef();
  const canvas = useWordCraftCanvas();
  const reduceMotion = useReduceMotion();
  const palette = chromePalette(theme);
  const searchOnOpen = useRef(false);
  const stack = useMemo(() => createPanelStack(), []);
  const [revision, setRevision] = useState(0);
  const [alert, setAlert] = useState('');
  const autoSave = useAutoSave(setAlert);
  const [loads, setLoads] = useState(0);
  const layout = useDesktopLayout();
  const tablet = useTablet();
  const [simple, setSimple] = useState(false);
  const selection = useSelectionContext();
  // The rail opens Quill's document library. A desktop File tab press must
  // leave the original backstage visible, including Print and Options.
  const [library, setLibrary] = useState(true);
  const focusCanvas = useCallback(() => focusWordCraftCanvas(frame.current), [frame]);
  const flush = useRef(autoSave.flush);
  flush.current = autoSave.flush;
  const run = useCallback(async (id: string, params: object = {}) => {
    try {
      if ((id === 'ui.tab' && (params as { tab?: string }).tab === 'File') || id === 'view.switchWindows') await flush.current();
      const result = await bridge.run(id, params);
      if (id === 'ui.dialog' || id === 'edit.undo' || id === 'edit.redo') focusCanvas();
      return result ?? true;
    } catch (cause) {
      setAlert(cause instanceof Error ? cause.message : String(cause));
      return undefined;
    } finally {
      setRevision(value => value + 1);
    }
  }, [bridge, focusCanvas]);
  const readable = () => {
    const editor = (frame.current as unknown as { contentWindow?: { wordcraft?: WordCraftPageApi } } | null)?.contentWindow?.wordcraft;
    if (!editor) throw new Error('The editor is still opening. Try again when the page appears.');
    return quillReader(editor);
  };
  const reader = useReadAloud({ parts: () => readable().parts(), show: (part, span) => readable().show(part, span), hide: () => readable().hide?.(), paused: () => readable().hide?.() }, setAlert);
  const playing = reader.state === 'playing';
  const pauseReading = useRef(reader.pause);
  pauseReading.current = reader.pause;
  // The sentence being read is selected, so a key would replace it. The first key pauses instead.
  useEffect(() => {
    const page = (frame.current as unknown as { contentWindow?: Window } | null)?.contentWindow;
    if (!playing || !page) return;
    const key = (event: KeyboardEvent) => {
      if (['Shift', 'Control', 'Alt', 'Meta'].includes(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      pauseReading.current();
    };
    page.addEventListener('keydown', key, true);
    return () => page.removeEventListener('keydown', key, true);
  }, [playing, frame]);
  const drafts = useMemo(() => new Map<number, Map<string, string>>(), [loads]);
  useEffect(() => {
    for (const id of drafts.keys()) {
      if (!canvas.documents.some(doc => doc.id === id)) drafts.delete(id);
    }
  }, [canvas.documents, drafts]);
  const context = useMemo<QuillChromeContext>(() => ({ palette, theme, stack, run, report: setAlert, revision, focusCanvas, drafts, autoSave, searchOnOpen }),
    [theme, stack, run, revision, focusCanvas, drafts, autoSave]);
  useWordCraftTheme(theme, loads);
  usePhonePage(canvas.documentOpen && !canvas.backstage, canvas.window?.width, run);
  const [sized, setSized] = useState(false);
  const page = canvas.ready && canvas.documentOpen && !canvas.backstage;
  // The first document stays covered until the side panes have their width.
  const sizing = page && layout.desktop && !sized;
  const editing = !sizing && canvas.ready && canvas.documentOpen && !canvas.backstage && !canvas.dialogs.length;
  // The library keeps the iframe inert until it unmounts. Restore typing only
  // when entering the editor, never on a selection or command state refresh.
  useEffect(() => {
    if (editing) {
      setLibrary(false);
      focusCanvas();
    }
  }, [editing, focusCanvas]);
  useEffect(() => {
    if (canvas.status?.tone === 'error') setAlert(canvas.status.text);
  }, [canvas.status?.text, canvas.status?.tone]);
  const desktop = layout.desktop;
  const pane = canvas.canvasRect && canvas.window ? [canvas.canvasRect.x > 0, canvas.canvasRect.x + canvas.canvasRect.width < canvas.window.width - 1, canvas.window.width].join() : '';
  const fit = useCallback(async () => {
    const win = (frame.current as unknown as { contentWindow?: Window & { wordcraft?: WordCraftPageApi } } | null)?.contentWindow;
    const editor = win?.wordcraft;
    if (!win || !editor) return;
    const moved = await fitPanes(win, async () => {
      const { canvasRect: [x, , page], window: [width] } = await editor.uiInspect({}) as { canvasRect: [number, number, number, number]; window: [number, number] };
      return { left: Math.round(x), right: Math.round(width - x - page), edge: { left: x, right: x + page }, width, unit: win.innerWidth / width };
    }, tablet);
    if (moved.length) bridge.refresh();
  }, [frame, bridge, tablet]);
  useEffect(() => { if (sized && editing && desktop) void fit().catch(() => {}); }, [sized, editing, desktop, pane, fit]);
  // Each pane starts wide and forgets its width with the page. Size them once under cover, so none is seen to shrink.
  useEffect(() => {
    const editor = (frame.current as unknown as { contentWindow?: { wordcraft?: WordCraftPageApi } } | null)?.contentWindow?.wordcraft;
    if (!sizing || !editor) return;
    let live = true;
    const began = Date.now();
    void (async () => {
      for (const id of ['view.commentsPane', 'view.navigationPane', 'view.stylesPane']) {
        // A slow computer gets its document first, and sizes the rest as they open.
        if (Date.now() - began > 4000) break;
        await editor.execute(id, {});
        try { await fit(); } finally { await editor.execute(id, {}); }
        await fit();
      }
      // Dragging a divider takes the keyboard away from the page. A click gives it back, then the caret returns to its place.
      const win = (frame.current as unknown as { contentWindow: Window }).contentWindow;
      const { anchor, focus } = await editor.execute('document.selection', {}) as { anchor: object; focus: object };
      const { canvasRect: [x, y, width, height], window: [all] } = await editor.uiInspect({}) as { canvasRect: [number, number, number, number]; window: [number, number] };
      const unit = win.innerWidth / all;
      await clickCanvas(win, [(x + width / 2) * unit, (y + height / 2) * unit]);
      await editor.execute('select.range', { anchor, focus });
    })().catch(() => {}).then(() => { if (live) { setSized(true); bridge.refresh(); } });
    return () => { live = false; };
  }, [sizing, fit, frame, bridge]);
  useEffect(() => { if (!editing) stack.getState().dismissAll('host'); }, [editing, stack]);
  useEffect(() => {
    if (!alert) return;
    const timer = setTimeout(() => setAlert(''), 7000);
    return () => clearTimeout(timer);
  }, [alert]);
  const canvasDocuments = useMemo(() => [(frame.current as unknown as { contentDocument?: ChromeEventDocument | null } | null)?.contentDocument ?? null], [frame, loads]);
  // Listen in the same-origin editor too. Alt+Q should stay inside Quill.
  useEffect(() => {
    if (!editing) return;
    type Shortcut = { altKey: boolean; code: string; preventDefault(): void; stopPropagation(): void };
    type Target = {
      addEventListener(type: string, listener: (event: Shortcut) => void, capture: boolean): void;
      removeEventListener(type: string, listener: (event: Shortcut) => void, capture: boolean): void;
    };
    const search = (event: Shortcut) => {
      if (!event.altKey || event.code !== 'KeyQ') return;
      event.preventDefault();
      event.stopPropagation();
      searchOnOpen.current = true;
      if (stack.getState().open.at(-1) !== 'commands') {
        stack.getState().dismissAll('host');
        stack.getState().show('commands');
      }
      const host = layout.host.current as unknown as { querySelector(selector: string): { focus(): void } | null };
      host?.querySelector('.qf-deck-search input')?.focus();
    };
    const targets = [globalThis, ...canvasDocuments] as unknown as Target[];
    for (const target of targets) target.addEventListener('keydown', search, true);
    return () => { for (const target of targets) target.removeEventListener('keydown', search, true); };
  }, [canvasDocuments, editing, layout.host, stack]);
  // A modal belongs to the same frame. Keep both docks in place and inert
  // so WordCraft never has to move a dialog after the user starts typing.
  const showDesktop = desktop && canvas.documentOpen && !canvas.backstage && !sizing;
  const tab = canvas.tab ?? 'Home';
  const inTable = selection === 'table' || tableTabs.some(name => name === tab);
  const simplified = simple && !inTable && !canvas.ribbonCollapsed && Object.hasOwn(simpleTabs, tab);
  // WordCraft measures its two title rows at 64 of the 158 expanded pixels.
  // Scale the offset from the live ruler position, including fractional UI scales.
  const top = canvas.canvasRect?.y ?? 158;
  const ribbonInset = !showDesktop ? 0 : simplified || canvas.ribbonCollapsed ? top : Math.round(top * 64 / 158);
  const expand = () => {
    // The pinned web engine exposes Ctrl+F1 but no expand command in its API.
    const page = (frame.current as unknown as { contentDocument?: { getElementById(id: string): { dispatchEvent(event: unknown): void } | null } } | null)?.contentDocument;
    const surface = page?.getElementById('wordcraft_canvas');
    if (!surface) return;
    setSimple(false);
    focusCanvas();
    const { KeyboardEvent } = globalThis as unknown as { KeyboardEvent: new (type: string, options: object) => unknown };
    for (const type of ['keydown', 'keyup']) {
      surface.dispatchEvent(new KeyboardEvent(type, { key: 'F1', code: 'F1', ctrlKey: true, bubbles: true, cancelable: true }));
    }
    bridge.refresh();
  };
  const showLibrary = sizing || !canvas.ready || (!canvas.documentOpen && !canvas.dialogs.length) || (canvas.backstage && !canvas.dialogs.length
    && (!desktop || library || !canvas.documentOpen));
  const openLibrary = () => {
    setLibrary(true);
    void run('ui.tab', { tab: 'File' }).then(result => { if (result === undefined) setLibrary(false); });
  };
  const switchLayout = (compact: boolean) => {
    stack.getState().dismissAll('host');
    layout.setCompact(compact);
    focusCanvas();
  };
  return <QuillChrome value={context}>
    <style>{chromeCss + deckCss + editorCss + desktopCss + inspectorCss + ribbonCss + studioToolsCss + recoveryCss + editCss + readAloudCss}</style>
    <HoldHelp />
    <div ref={layout.host} className="qf qf-studio" data-scheme={theme} data-reduce-motion={reduceMotion ? 'true' : 'false'}
      style={{ ...chromeVars(palette, theme), colorScheme: theme }}>
      {editing && !desktop && <EditorHeader reader={reader} onRibbon={layout.wide ? () => switchLayout(false) : undefined} />}
      <div className={'qd-theme' + (showDesktop ? ' qr-mode' : '')} data-theme={canvas.theme ?? theme} data-tab={tab}
        style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, minWidth: 0 }}>
        {showDesktop && <Ribbon reader={reader} tab={tab} inTable={inTable} simplified={simplified} collapsed={canvas.ribbonCollapsed}
          {...(tablet && { inspector: layout.inspector, onInspector: () => { layout.setInspector(!layout.inspector); focusCanvas(); } })}
          onExpand={expand} onSimplify={() => { setSimple(!simple); focusCanvas(); }} onDocuments={openLibrary} />}
        {editing && autoSave.failure && <SaveFailed failure={autoSave.failure} disabled={false} free={openLibrary}
          download={() => { const { docx } = quillExportTargets(canvas.title, canvas.documents.find(doc => doc.active)?.path); void run(docx.command, docx.params); }} />}
        <div className={'qd-workspace' + (showDesktop ? ' qd-desktop' : '')}>
          {showDesktop && !tablet && <Rail inspector={layout.inspector}
            onInspector={() => layout.setInspector(!layout.inspector)} onCompact={() => switchLayout(true)} />}
          <DetachedPanelLayer stack={stack} canvasDocuments={canvasDocuments} style={{ flex: 1, minWidth: 0, minHeight: 0 }}>
            <WordCraftCanvasFrame src={src + (src.includes('?') ? '&' : '?') + 'host=parent'} title={title} theme={theme} ribbonInset={ribbonInset} wholeWorkspace={desktop} onLoad={() => setLoads(count => count + 1)}>
              {() => showLibrary
                ? <StartScreen leading={leading} trailing={trailing}
                    starting={sizing} startupNotice={canvas.ready ? undefined : <QuillStartupNotice />} />
                : editing ? <>{!desktop && <TouchScrollMargin />}<PanelSurface /></> : null}
            </WordCraftCanvasFrame>
          </DetachedPanelLayer>
          {showDesktop && layout.inspector && <DesktopInspector onClose={() => { layout.setInspector(false); focusCanvas(); }} />}
        </div>
        <ReadAloudBar reader={reader} />
        {showDesktop && tablet && <EditSelection disabled={!editing} />}
      </div>
      {editing && !desktop && <PanelDock />}
      {!!alert && <div role="alert" className="qe-alert" style={{ borderRadius: forgeRadius.sm }}><span>{alert}</span>
        <ChromeButton label="Dismiss message" icon="close" onPress={() => setAlert('')} /></div>}
    </div>
  </QuillChrome>;
}

function EditSelection({ disabled }: { disabled: boolean }) {
  const bridge = useWordCraftBridge();
  const { report, focusCanvas } = useQuillChrome();
  const editor = useEditorApi();
  const execute = (id: string, params: object = {}) => bridge.run(id, params);
  return <EditBar disabled={disabled} target={async () => {
    const api = editor();
    return api && !disabled ? editTarget((id, params = {}) => api.execute(id, params)) : undefined;
  }} act={async (action, clip) => {
    try { return await runEdit(execute, action, await clip); }
    catch (cause) { report(cause instanceof Error ? cause.message : String(cause)); }
    finally { focusCanvas(); }
  }} />;
}

/** The browser view reflows type to a phone's width without changing document formatting. */
function usePhonePage(editing: boolean, width: number | undefined, run: QuillChromeContext['run']) {
  const frame = useWordCraftFrameRef();
  const seen = useRef(new Set<number>());
  useEffect(() => {
    // An upright tablet keeps the page and fits its width, as word processors do there.
    const upright = !!width && width >= 600 && width < 1000 && isTablet();
    if (!editing || !width || (width >= 600 && !upright)) return;
    let current = true;
    const editor = (frame.current as unknown as { contentWindow?: { wordcraft?: { uiInspect(params: object): Promise<{document: number}> } } } | null)?.contentWindow?.wordcraft;
    void editor?.uiInspect({}).then(async ({ document }) => {
      if (!current || seen.current.has(document)) return;
      seen.current.add(document);
      await (upright ? run('view.zoom', { value: 'pageWidth' }) : run('view.webLayout'));
    }).catch(() => {});
    return () => { current = false; };
  }, [editing, width, run, frame]);
}

/**
 * In reflow, WordCraft draws a narrow scrollbar in the right paper margin.
 * Give touch users a wider drag area without forwarding a text selection.
 * Keep only one wheel request in flight, combining deltas while it paints.
 */
function TouchScrollMargin() {
  const getEditor = useEditorApi();
  const editor = getEditor();
  const { canvasRect, paperHeight, window: size, scale: points } = useWordCraftCanvas();
  const { report } = useQuillChrome();
  const drag = useRef<{ pointer: number; lastY: number; pending: number; busy: boolean } | null>(null);
  useEffect(() => () => { drag.current = null; }, [editor]);
  if (!canvasRect || !size || canvasRect.width !== size.width || !paperHeight ||
      paperHeight <= canvasRect.height || !editor?.request) return null;
  const send = editor.request.bind(editor);
  const scale = paperHeight / canvasRect.height;
  const { x, y, width, height } = canvasRect;
  async function flush(state: NonNullable<typeof drag.current>) {
    if (state.busy) return;
    state.busy = true;
    try {
      while (drag.current === state && state.pending) {
        const dy = -state.pending * scale;
        state.pending = 0;
        await send('ui.wheel', { x: (x + width / 2) / points, y: (y + height / 2) / points, dx: 0, dy: dy / points, unit: 'points' });
      }
    } catch {
      drag.current = null;
      report('Could not scroll the document. Try dragging again.');
    } finally { state.busy = false; }
  }
  return <div className="qe-scroll-margin" aria-hidden="true"
    onPointerDown={event => {
      if (!event.isPrimary) return;
      (event.currentTarget as unknown as { setPointerCapture(id: number): void }).setPointerCapture(event.pointerId);
      drag.current = { pointer: event.pointerId, lastY: event.clientY, pending: 0, busy: false };
    }}
    onPointerMove={event => {
      const state = drag.current;
      if (!state || state.pointer !== event.pointerId || !event.buttons) return;
      state.pending += event.clientY - state.lastY;
      state.lastY = event.clientY;
      void flush(state);
    }}
    onLostPointerCapture={() => { if (drag.current) drag.current.pointer = -1; }} />;
}

function usePanels() {
  const { stack, searchOnOpen } = useQuillChrome();
  const open = useSyncExternalStore(stack.subscribe, () => stack.getState().open, () => stack.getState().open);
  const selected = open.at(-1);
  const toggle = (id: string, search = false) => {
    searchOnOpen.current = search;
    stack.getState().dismissAll('host');
    if (selected !== id) stack.getState().show(id);
  };
  return { stack, selected, toggle };
}

function Ribbon(props: Omit<Parameters<typeof QuillRibbon>[0], 'onExport' | 'exporting' | 'onSearch' | 'searching'>) {
  const { selected, toggle } = usePanels();
  return <QuillRibbon {...props} searching={selected === 'commands'} onSearch={() => toggle('commands', true)}
    exporting={selected === 'export'} onExport={() => toggle('export')} />;
}

function Rail({ inspector, onInspector, onCompact }: { inspector: boolean; onInspector(): void; onCompact(): void }) {
  const { selected, toggle, stack } = usePanels();
  const { focusCanvas } = useQuillChrome();
  return <DesktopRail inspector={inspector} selected={selected} toggle={toggle}
    onInspector={() => { stack.getState().dismissAll('host'); onInspector(); focusCanvas(); }} onCompact={onCompact} />;
}

function EditorHeader({ onRibbon, reader }: { onRibbon: (() => void) | undefined; reader: ReadAloud }) {
  const { run, stack } = useQuillChrome();
  const { selected, toggle } = usePanels();
  const canvas = useWordCraftCanvas();
  const undo = useCommand('edit.undo');
  const redo = useCommand('edit.redo');
  const { autoSave } = useQuillChrome();
  return <>
    <header className="qe-header">
      <ChromeButton label="Documents" className="qe-brand" onPress={() => { void run('ui.tab', { tab: 'File' }); }}>
        <QuillMark /><span><QuillName /></span></ChromeButton>
      <div className="qe-document"><strong>{canvas.title || 'Untitled'}</strong>
        <span>{autoSave.label}</span></div>
      <div className="qe-history" role="group" aria-label="History">
        <ChromeButton label="Undo" icon="undo" disabled={!undo.enabled} onPress={() => { void undo.run({}); }} />
        <ChromeButton label="Redo" icon="redo" disabled={!redo.enabled} onPress={() => { void redo.run({}); }} />
      </div>
      <div className="qe-header-actions">
        <ReadAloudButton reader={reader} disabled={!canvas.documentOpen} />
        {onRibbon && <ChromeButton label="Show ribbon" icon="compact" className="qf-text" onPress={onRibbon}>Ribbon</ChromeButton>}
        <FloatingGroup role="group" label="Export options" stack={stack} regionKey="export-opener" style={{ padding: 0, borderWidth: 0, backgroundColor: 'transparent', boxShadow: 'none' }}>
          <ChromeButton label="Export" icon="export" className="qe-export" expanded={selected === 'export'} onPress={() => toggle('export')}><span>Export</span></ChromeButton>
        </FloatingGroup>
      </div>
    </header>
    <FormatToolbar><FormatActions /></FormatToolbar>
  </>;
}

function FormatActions() {
  const { stack } = useQuillChrome();
  const context = useSelectionContext();
  const showStyles = () => { stack.getState().dismissAll('host'); stack.getState().show('styles'); };
  if (context === 'table') return <TableBarContent />;
  if (context === 'trackedChange') return <ChangeBarContent />;
  if (context === 'comment') return <CommentBarContent />;
  if (context === 'ink') return <InkTools />;
  return <TextBarContent onOpenStyles={showStyles} />;
}

function InkTools() {
  const mode = useLiveRead(async editor => {
    const { draw } = await editor.execute('view.state', {}) as { draw?: { mode?: string | Record<string, unknown> } };
    if (typeof draw?.mode === 'string') return draw.mode;
    const [tool, variant] = Object.entries(draw?.mode ?? {})[0] ?? [];
    return typeof variant === 'string' ? variant : tool ?? '';
  });
  return <InkBarContent mode={mode ?? ''} />;
}

const panels: readonly { id: string; label: string; icon: IconName; body: () => ReactNode }[] = [
  { id: 'type', label: 'Type', icon: 'type', body: () => <TypePanel /> },
  { id: 'styles', label: 'Styles', icon: 'styles', body: () => <StylesPanel /> },
  { id: 'insert', label: 'Insert', icon: 'insert', body: () => <InsertPanel /> },
  { id: 'review', label: 'Review', icon: 'review', body: () => <ReviewPanel /> },
  { id: 'page', label: 'Page', icon: 'page', body: () => <PageTools /> },
  { id: 'commands', label: 'Commands', icon: 'docs', body: () => <CommandDeck /> },
];

function PanelDock() {
  const { stack, selected, toggle } = usePanels();
  const stats = useWordCraftCanvas().counts;
  return <footer className="qe-footer">
    <span className="qe-page-count">{stats?.pages !== undefined && `${stats.pages} ${stats.pages === 1 ? 'page' : 'pages'}`}</span>
    <FloatingGroup label="Document tools" role="toolbar" stack={stack} regionKey="editor-dock" direction="row"
      style={{ padding: 0, gap: 0, boxShadow: 'none', backgroundColor: 'transparent', borderWidth: 0 }}>
      {panels.map(panel => <ChromeButton key={panel.id} label={panel.label} icon={panel.icon} className="qe-dock-button"
        expanded={selected === panel.id} onPress={() => toggle(panel.id)}><span>{panel.label}</span></ChromeButton>)}
    </FloatingGroup>
    <span className="qe-word-count">{stats?.words !== undefined && `${stats.words.toLocaleString()} ${stats.words === 1 ? 'word' : 'words'}`}</span>
  </footer>;
}

function PanelSurface() {
  const { stack, selected } = usePanels();
  const { palette, focusCanvas } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const active = panels.find(panel => panel.id === selected);
  if (!selected || (!active && selected !== 'export')) return null;
  const width = Math.min(active?.id === 'commands' ? 490 : 350, (canvas.window?.width ?? 390) - 16);
  const height = Math.max(140, (canvas.canvasRect?.height ?? 450) - 16);
  return <div className="qe-panel" data-panel={selected}>
    <DetachedPanel key={selected} stack={stack} id={selected} label={active?.label ?? 'Export'} width={width} maxHeight={height}
      style={{ ...groupSurface(palette, 'panel'), backgroundColor: palette.surface, borderRadius: forgeRadius.sm }}>
      {active ? active.body() : <ExportPanel />}
    </DetachedPanel>
    <div className="qe-panel-close"><ChromeButton label="Close panel" icon="close" onPress={() => {
      stack.getState().dismissAll('host');
      focusCanvas();
    }} /></div>
  </div>;
}

function PageTools() {
  const { run } = useQuillChrome();
  return <><div className="qf-row">
    <ChromeButton label="Reflow text to screen" icon="fitWidth" className="qf-text" onPress={() => { void run('view.webLayout'); }}>Reflow</ChromeButton>
    <ChromeButton label="Print layout" icon="page" className="qf-text" onPress={() => { void run('view.printLayout'); }}>Print layout</ChromeButton>
  </div><PagePanel /><details className="qe-details"><summary>Document outline</summary><OutlinePanel /></details></>;
}

function InsertPanel() {
  const { run, stack, focusCanvas } = useQuillChrome();
  return <>
    <ChromeButton label="Insert table" icon="table" className="qf-list-btn" onPress={() => {
      stack.getState().dismissAll('host');
      void run('ui.dialog', { name: 'insertTable' }).then(result => { if (result !== undefined) focusCanvas(); });
    }}>Table</ChromeButton>
    <InsertMenu onDone={() => stack.getState().dismissAll('host')} />
  </>;
}

function ExportPanel() {
  const { stack } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const targets = quillExportTargets(canvas.title, canvas.documents.find(doc => doc.active)?.path);
  const { autoSave } = useQuillChrome();
  const saveFile = useCommand('file.save');
  const save = useCommand(targets.docx.command);
  const pdf = useCommand(targets.pdf.command);
  return <div className="qe-export-options">
    {autoSave.retryName && <ChromeButton label="Retry save" icon="saveAs" className="qf-list-btn"
      onPress={autoSave.retry}>Retry save · {autoSave.retryName}</ChromeButton>}
    <ChromeButton label="AutoSave in this browser" icon="save" className="qf-list-btn" pressed={autoSave.enabled}
      onPress={autoSave.toggle}>AutoSave in this browser · {autoSave.enabled ? 'On' : 'Off'}</ChromeButton>
    <ChromeButton label="Save document" icon="save" className="qf-list-btn" disabled={!saveFile.enabled}
      onPress={() => { stack.getState().dismissAll('host'); void saveFile.run(); }}>Save document</ChromeButton>
    <div className="qf-sep-h" aria-hidden="true" />
    <ChromeButton label="Word document (.docx)" icon="file" className="qf-list-btn" disabled={!save.enabled}
      onPress={() => { stack.getState().dismissAll('host'); void save.run(targets.docx.params); }}>Word document (.docx)</ChromeButton>
    <ChromeButton label="PDF" icon="export" className="qf-list-btn" disabled={!pdf.enabled}
      onPress={() => { stack.getState().dismissAll('host'); void pdf.run(targets.pdf.params); }}>PDF</ChromeButton>
  </div>;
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
