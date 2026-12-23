import { ReadAloudButton, type ReadAloud } from '../../studio-workspace/office-web/read-aloud.web';
import { useRef, useState } from 'react';
import { TabBar } from '@nitro-forge/studio-workspace/ui';
import { FloatingGroup } from '@nitro-forge/editor-controls/chrome/FloatingGroup';
import { useTabInView } from './tab-in-view.web';
import { useQuillChrome } from './quill-live.web';
import { useWordCraftCanvas } from './wordcraft-bridge.web';
import { tableTabs } from './quill-commands';
import { wordCraftRibbonTabs, type WordCraftRibbonTab } from './wordcraft-ribbon';
import { ChromeButton, Icon, type IconName } from './quill-chrome.web';
import { useCommand } from './quill-context-bar.web';
import { accentVar } from '@nitro-forge/studio-workspace/brand';
import { QuillMark, QuillName } from './quill-start.web';
import { StudioTools } from './quill-studio-tools.web';

type RibbonTab = WordCraftRibbonTab | typeof tableTabs[number];
const icons: Record<RibbonTab, IconName> = {
  'Table Design': 'design', 'Table Layout': 'table',
  File: 'file', Home: 'home', Insert: 'insert', Draw: 'ink', Design: 'design', Layout: 'layout',
  References: 'book', Mailings: 'mail', Review: 'review', View: 'view', Developer: 'code', Citations: 'quote', Help: 'help',
};

export const simpleTabs = { Home: 'Write', Layout: 'Layout', Draw: 'Draw', Review: 'Review' } as const;

type Props = {
  reader: ReadAloud;
  tab: string;
  inTable: boolean;
  collapsed: boolean;
  onExpand(): void;
  simplified: boolean;
  onSimplify(): void;
  onDocuments(): void;
  onSearch(): void;
  searching: boolean;
  onExport(): void;
  exporting: boolean;
  /** On tablets the bar holds the inspector button and there is no side rail. */
  inspector?: boolean;
  onInspector?(): void;
};

/** Quill owns the tabs, WordCraft owns the command band and its menus. */
export function QuillRibbon({ reader, tab, inTable, collapsed, onExpand, simplified, onSimplify, onDocuments, onSearch, searching, onExport, exporting, inspector, onInspector }: Props) {
  const { run, stack, focusCanvas, autoSave } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const save = useCommand('file.save');
  const undo = useCommand('edit.undo');
  const redo = useCommand('edit.redo');
  const comments = useCommand('view.commentsPane');
  const pointer = useRef(false);
  const row = useRef<HTMLDivElement>(null);
  const [pending, setPending] = useState(false);
  const choose = async (next: RibbonTab) => {
    if (pending) return;
    if (collapsed && next !== 'File') onExpand();
    const restoreFocus = pointer.current;
    if (next === tab) {
      if (restoreFocus) focusCanvas();
      return;
    }
    setPending(true);
    stack.getState().dismissAll('host');
    try {
      if (tab === 'Draw' && next !== 'File') await run('draw.select');
      await run('ui.tab', { tab: next });
      if (restoreFocus) focusCanvas();
    } finally { setPending(false); }
  };
  useTabInView(row, tab);
  const studio = !inTable && Object.hasOwn(simpleTabs, tab) ? simpleTabs[tab as keyof typeof simpleTabs] : undefined;
  const tabs: readonly RibbonTab[] = inTable ? [...wordCraftRibbonTabs, ...tableTabs] : wordCraftRibbonTabs;
  return <header className="qr-header" data-tab={tab} inert={canvas.dialogs.length > 0}>
    <div className="qr-title">
      <div className="qr-actions">
        <ChromeButton label="Documents" icon="chevronLeft" onPress={onDocuments} />
        <span className="qr-brand"><QuillMark /><QuillName /></span>
        <span className="qr-divider" />
        <ChromeButton label="AutoSave" className="qr-auto" title="Keep the last five versions in this browser"
          pressed={autoSave.enabled} onPress={autoSave.toggle}>AutoSave<i aria-hidden="true" className="rounded-md"><b className="rounded-sm" /></i></ChromeButton>
        <ChromeButton label="Save" icon="save" disabled={!save.enabled} onPress={() => { void save.run(); }} />
      </div>
      <div className="qr-name"><strong>{canvas.title || 'Untitled'}</strong>
        <span>{autoSave.label}</span></div>
      <div className="qr-actions">
        <ChromeButton label="Undo" icon="undo" disabled={!undo.enabled} onPress={() => { void undo.run(); }} />
        <ChromeButton label="Redo" icon="redo" disabled={!redo.enabled} onPress={() => { void redo.run(); }} />
        <ReadAloudButton reader={reader} disabled={!canvas.documentOpen} />
        <FloatingGroup label="Command search" stack={stack} regionKey="ribbon-search" unstyled>
          <ChromeButton label="Search commands" title="Search commands (Alt+Q)" className="qr-search" icon="find" expanded={searching} onPress={onSearch}>Search commands</ChromeButton>
        </FloatingGroup>
        <ChromeButton label="Comments pane" icon="comment" disabled={!comments.enabled}
          onPress={() => { void comments.run(); }} />
        {onInspector && <ChromeButton label="Inspector" icon="inspector" pressed={inspector} onPress={onInspector} />}
        <span className="qr-divider" />
        <FloatingGroup label="Export options" stack={stack} regionKey="ribbon-export" unstyled>
          <ChromeButton label="Export" icon="export" className="qr-export" expanded={exporting} onPress={onExport}>Export</ChromeButton>
        </FloatingGroup>
      </div>
    </div>
    <div className="qr-tabs" ref={row} data-table={inTable} onPointerDownCapture={() => { pointer.current = true; }}
      onKeyDownCapture={() => { pointer.current = false; }}>
      <TabBar className="rounded-md" semantics="tabs" density="compact" aria-label="WordCraft ribbon"
        tabs={tabs.map(key => ({ key, label: key, icon: <Icon name={icons[key]} />,
          active: key === tab, onPress: () => { void choose(key); } }))} />
      {collapsed ? <ChromeButton label="Expand ribbon" className="qr-collapse" icon="chevron" expanded={false} onPress={onExpand} />
        : studio && <ChromeButton label={simplified ? 'Expand ribbon' : 'Simplify ribbon'} className="qr-collapse"
        icon="chevron" expanded={!simplified} onPress={onSimplify} />}
    </div>
    {studio && simplified && <StudioTools studio={studio} />}
  </header>;
}

/**
 * Shared by Quill, Tally and Pitch. The embedded editor paints its own command
 * band, so `--qr-band` repeats that band's grey (sampled from each editor) and
 * the tab row above it reads as the top of the same surface.
 */
export const ribbonCss = `
.qd-theme.qr-mode[data-theme="dark"] {
  --qd-panel:#2b2c31; --qd-well:#1c1d20; --qd-line:#0d0e10; --qd-text:#f1f1f4; --qd-muted:#b0b3bd;
  --qr-top:#28292d; --qr-band:#2c2c2c; --qr-tray:#1c1d20; --qr-desk:#141414; --qr-edge:#46484e; --qr-hover:#ffffff14;
  --qr-raise:inset 0 1px #ffffff0f,0 1px 2px #0006,0 8px 24px -10px #000a;
}
.qd-theme.qr-mode[data-theme="light"] {
  --qd-panel:#fcfcfd; --qd-well:#eceef2; --qd-line:#d5d8df;
  --qr-top:#f7f7f9; --qr-band:#f1f1f3; --qr-tray:#e2e4e9; --qr-desk:#e6e6e6; --qr-edge:#fff; --qr-hover:#0000000e;
  --qr-raise:0 0 0 1px #0000000f,0 1px 2px #1b1d2114,0 8px 24px -12px #1b1d2133;
}
.qd-theme.qr-mode[data-theme] {
  --qs-color:${accentVar('quill')}; --qd-active:color-mix(in srgb,var(--qs-color) 17%,var(--qd-well));
  --qd-accent:var(--qs-color);
  --qf-accent:var(--qd-accent); --qf-text:var(--qd-text); --qf-muted:var(--qd-muted); --qf-hover:var(--qr-hover);
}
.qd-theme.qr-mode[data-theme="light"] { --qd-accent:color-mix(in srgb,var(--qs-color) 42%,black); }
.qr-header { flex:none; background:var(--qr-band); color:var(--qd-text); }
.qr-header[inert] { opacity:.55; }
.qr-title { height:52px; padding:0 10px; display:grid; grid-template-columns:1fr minmax(0,34%) 1fr;
  align-items:center; background:var(--qr-top); border-bottom:1px solid var(--qd-line); }
.qr-actions,.qr-tabs { display:flex; align-items:center; }
.qr-actions { gap:2px; }
.qr-actions:last-child { justify-content:flex-end; }
.qr-name { display:flex; flex-direction:column; align-items:center; font-size:13px; line-height:1.3; white-space:nowrap; min-width:0; }
.qr-name > * { max-width:100%; overflow:hidden; text-overflow:ellipsis; }
.qr-name strong { font-weight:600; }
.qr-name span { color:var(--qd-muted); font-size:11px; }
.qr-divider { height:20px; width:1px; margin:0 6px; background:#80828b4d; }
.qr-actions .qf-btn,.qr-tabs .qf-btn { min-width:34px; height:34px; font-size:13px; font-weight:550; color:var(--qd-text); }
.qr-actions .qf-btn::after { content:''; position:absolute; inset:-5px 0; }
.qr-actions .qf-btn svg,.qr-tabs .qf-btn svg { width:17px; height:17px; stroke-width:2; }
.qr-actions .qr-brand { display:flex; align-items:center; padding:0 8px 0 4px; gap:9px; font-size:16px; font-weight:700; letter-spacing:-.5px; }
.qr-actions .qr-brand svg { width:28px; height:28px; }
.qr-actions .qr-search { padding:0; font-size:0; gap:0; }
.qr-actions .qr-auto { padding:0 8px; gap:8px; }
.qr-actions .qr-auto[aria-pressed=true] { color:var(--qd-text); background:transparent; box-shadow:none; }
.qr-auto i { width:28px; height:16px; background:#80828b; padding:2px; }
.qr-auto i b { display:block; width:12px; height:12px; background:#fff; transition:transform 140ms ease-out; }
.qr-auto[aria-pressed=true] i { background:var(--qd-accent); }
.qr-auto[aria-pressed=true] i b { transform:translateX(12px); }
.qr-actions .qr-export { font-weight:650; padding:0 13px; margin-left:4px; background:var(--qd-accent); color:#16171a; }
.qd-theme[data-theme="light"] .qr-actions .qr-export { color:#fff; }
.qr-actions .qr-export:hover:not(:disabled) { background:color-mix(in srgb,var(--qd-accent) 84%,white); }
.qr-tabs { min-height:48px; padding:7px 9px 5px; gap:8px; }
.qr-tabs [role=tablist] { flex-direction:row; min-width:0; flex-shrink:1; align-items:center; gap:2px; padding:2px;
  background:var(--qr-tray); overflow-x:auto; scrollbar-width:none; }
/* Match the layer used by the shared TabBar's important utility classes. */
@layer utilities {
.qr-tabs [role=tab] { display:flex; flex-direction:row; justify-content:center; align-items:center; flex:none!important;
  gap:6px!important; min-height:0!important; height:32px; padding:0 clamp(7px, .78cqi, 15px)!important;
  color:var(--qd-muted)!important; background:transparent!important; cursor:pointer; }
.qr-tabs [role=tab] * { font:550 12px/1.3 -apple-system,BlinkMacSystemFont,"Segoe UI",system-ui,sans-serif!important; color:inherit!important; }
.qr-tabs [role=tab] svg { width:16px; height:16px; stroke-width:1.9; }
.qr-tabs [role=tab]:hover { background:var(--qr-hover)!important; color:var(--qd-text)!important; }
.qr-tabs [role=tab][aria-selected=true] { background:var(--qs-color)!important; color:#14151a!important; box-shadow:0 1px 2px #0003; }
.qr-tabs [role=tab][aria-selected=true] * { font-weight:680!important; }
@container (max-width:1360px) {
  .qr-tabs [role=tab] { padding:0 7px!important; gap:4px!important; }
}
}
.qr-tabs [role=tab]:focus-visible { outline:2px solid var(--qd-text); outline-offset:-2px; }
.qr-tabs .qr-collapse { margin-left:auto; flex:none; }
.qr-tabs .qr-collapse[aria-expanded=true] { background:transparent; color:var(--qd-muted); box-shadow:none; }
.qr-collapse[aria-expanded=true] svg { transform:rotate(180deg); }
.qr-mode .qd-workspace { background:var(--qr-desk); }
.qr-mode .qd-rail,.qr-mode .qd-inspector { border:0; border-radius:var(--radius-md); background:var(--qd-panel); box-shadow:var(--qr-raise); margin:8px; }
.qr-mode .qd-rail { flex-basis:46px; padding:6px; align-self:flex-start; max-height:calc(100% - 16px); }
.qr-mode .qd-rule { background:#80828b4d; width:22px; align-self:center; margin:4px 0; }
.qr-mode .qd-rail .qf-btn { width:34px; height:34px; font-size:0; gap:0; }
.qr-mode .qd-rail .qf-btn svg { width:19px; height:19px; }
.qr-mode .qi-heading { height:40px; padding:0 8px 0 12px; background:none; border:0; }
.qr-mode .qi-heading:not(:first-child) { border-top:1px solid #80828b33; }
.qr-mode .qi-heading > svg { display:none; }
.qr-mode .qi-heading h2 { font-size:13px; font-weight:650; letter-spacing:-.1px; }
.qr-mode .qi-type { padding:0 12px 12px; }
.qr-mode .qi-swatches { padding:0 11px 12px; }
.qr-mode .qi-styles .qf-btn[aria-current=true] { font-weight:600; }
.qr-mode .qe-panel[data-panel="export"] { top:5px; bottom:auto; left:auto; right:6px; }
@container (max-width:1360px) {
  .qr-tabs [role=tab]:nth-child(n+7):not([aria-selected=true]) > [aria-hidden=true] { display:none; }
}
@container (max-width:1540px) {
  .qr-tabs[data-table=true] [role=tab]:not([aria-selected=true]) > [aria-hidden=true] { display:none; }
}
@container (max-width:1100px) {
  .qr-actions .qr-search { font-size:0; gap:0; }
  .qr-tabs [role=tab] { height:38px; }
  .qr-tabs [role=tab]:not([aria-selected=true]) > [aria-hidden=true] { display:none; }
  .qr-actions .qf-btn { height:36px; min-width:36px; }
  .qr-mode .qd-rail .qf-btn { height:42px; width:40px; }
}
/* Tablet: Word and Excel's touch bar. TABLET_QUERY in studio-workspace/src/tablet.ts. */
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .qr-mode .qr-title { height:56px; padding:0 8px; }
  .qr-mode .qr-actions .qf-btn,.qr-mode .qr-tabs .qf-btn { height:44px; min-width:44px; font-size:15px; }
  .qr-mode .qr-actions .qf-btn::after { inset:0; }
  .qr-mode .qr-actions .qf-btn svg { width:21px; height:21px; }
  .qr-mode .qr-actions .qr-brand { font-size:18px; }
  .qr-mode .qr-actions .qr-brand svg { width:30px; height:30px; }
  .qr-mode .qr-actions .qr-search { background:none; padding:0; font-size:0; gap:0; }
  .qr-mode .qr-actions .qr-export,.qr-mode .qr-actions .nf-present { height:40px; }
  .qr-mode .qr-name { font-size:15px; }
  .qr-mode .qr-name span { font-size:12px; }
  .qr-mode .qr-auto i { width:44px; height:26px; padding:3px; }
  .qr-mode .qr-auto i b { width:20px; height:20px; }
  .qr-mode .qr-auto[aria-pressed=true] i b { transform:translateX(18px); }
  .qr-mode .qr-divider { display:none; }
  .qr-mode .qr-tabs { min-height:52px; padding:4px 8px; justify-content:safe center; }
  .qr-mode .qr-tabs [role=tablist] { background:none; padding:0; gap:4px; }
  .qr-mode .qr-tabs .qr-collapse { margin-left:0; }
  .qr-mode .qd-inspector { font-size:15px; }
}
@layer utilities {
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .qr-mode .qr-tabs [role=tab] { height:44px; padding:0 13px!important; }
  .qr-mode .qr-tabs [role=tab] * { font-size:15px!important; }
  /* The open tab is tinted: a filled one is louder than the document. */
  .qr-mode .qr-tabs [role=tab][aria-selected=true] { background:var(--qd-active)!important; color:var(--qd-accent)!important; box-shadow:none; }
}
}
`;
