import { useRef, useState } from 'react';
import { TabBar } from '@nitro-forge/studio-workspace/ui';
import { FloatingGroup } from '@nitro-forge/editor-controls/chrome/FloatingGroup';
import { useQuillChrome } from './quill-live.web';
import { useWordCraftCanvas } from './wordcraft-bridge.web';
import { tableTabs } from './quill-commands';
import { wordCraftRibbonTabs, type WordCraftRibbonTab } from './wordcraft-ribbon';
import { ChromeButton, Icon, type IconName } from './quill-chrome.web';
import { useCommand } from './quill-context-bar.web';
import { QuillMark } from './quill-start.web';
import { StudioTools } from './quill-studio-tools.web';

type RibbonTab = WordCraftRibbonTab | typeof tableTabs[number];
const icons: Record<RibbonTab, IconName> = {
  'Table Design': 'design', 'Table Layout': 'table',
  File: 'file', Home: 'home', Insert: 'insert', Draw: 'ink', Design: 'design', Layout: 'layout',
  References: 'book', Mailings: 'mail', Review: 'review', View: 'view', Developer: 'code', Citations: 'quote', Help: 'help',
};

export const simpleTabs = { Home: 'Write', Layout: 'Layout', Draw: 'Draw', Review: 'Review' } as const;

type Props = {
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
};

/** Quill owns the tabs, WordCraft owns the command band and its menus. */
export function QuillRibbon({ tab, inTable, collapsed, onExpand, simplified, onSimplify, onDocuments, onSearch, searching, onExport, exporting }: Props) {
  const { run, stack, focusCanvas, autoSave } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const save = useCommand('file.save');
  const undo = useCommand('edit.undo');
  const redo = useCommand('edit.redo');
  const comments = useCommand('view.commentsPane');
  const pointer = useRef(false);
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
  const studio = !inTable && Object.hasOwn(simpleTabs, tab) ? simpleTabs[tab as keyof typeof simpleTabs] : undefined;
  const tabs: readonly RibbonTab[] = inTable ? [...wordCraftRibbonTabs, ...tableTabs] : wordCraftRibbonTabs;
  return <header className="qr-header" data-tab={tab} inert={canvas.dialogs.length > 0}>
    <div className="qr-title">
      <div className="qr-actions">
        <ChromeButton label="Documents" title="Quill documents" className="qr-brand" onPress={onDocuments}>
          <QuillMark size={25} />Quill
        </ChromeButton>
        <span className="qr-divider" />
        <ChromeButton label="AutoSave" className="qr-auto" title="Keep the last five versions in this browser"
          pressed={autoSave.enabled} onPress={autoSave.toggle}>AutoSave<i aria-hidden="true" className="rounded-md"><b className="rounded-sm" /></i></ChromeButton>
        <ChromeButton label="Save" icon="save" disabled={!save.enabled} onPress={() => { void save.run(); }} />
        <ChromeButton label="Undo" icon="undo" disabled={!undo.enabled} onPress={() => { void undo.run(); }} />
        <ChromeButton label="Redo" icon="redo" disabled={!redo.enabled} onPress={() => { void redo.run(); }} />
      </div>
      <div className="qr-name"><strong>{canvas.title || 'Untitled'}</strong>
        <span>{autoSave.label}</span></div>
      <div className="qr-actions">
        <FloatingGroup label="Command search" stack={stack} regionKey="ribbon-search" unstyled>
          <ChromeButton label="Search commands" title="Search commands (Alt+Q)" className="qr-search" icon="find" expanded={searching} onPress={onSearch}>Search commands</ChromeButton>
        </FloatingGroup>
        <ChromeButton label="Comments pane" icon="comment" disabled={!comments.enabled}
          onPress={() => { void comments.run(); }} />
        <span className="qr-divider" />
        <FloatingGroup label="Export options" stack={stack} regionKey="ribbon-export" unstyled>
          <ChromeButton label="Export" icon="export" className="qr-export" expanded={exporting} onPress={onExport}>Export</ChromeButton>
        </FloatingGroup>
      </div>
    </div>
    <div className="qr-tabs" data-table={inTable} onPointerDownCapture={() => { pointer.current = true; }}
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

export const ribbonCss = `
.qd-theme.qr-mode[data-theme="dark"] {
  --qd-panel:#303032; --qd-well:#202022; --qd-line:#18181a; --qd-text:#f3f3f4; --qd-muted:#c3c3c8;
  --qr-top:#252526; --qr-tray:#202022; --qr-edge:#49494c; --qr-hover:#ffffff12;
}
.qd-theme.qr-mode[data-theme="light"] {
  --qr-top:#f1f1f3; --qr-tray:#e2e3e7; --qr-edge:#fff; --qr-hover:#0000000e;
}
.qd-theme.qr-mode[data-theme] {
  --qs-color:#23cbe5; --qd-active:color-mix(in srgb,var(--qs-color) 23%,var(--qd-well));
  --qd-accent:color-mix(in srgb,var(--qs-color) 72%,var(--qd-text));
  --qf-accent:var(--qd-accent); --qf-text:var(--qd-text); --qf-muted:var(--qd-muted);
}
.qd-theme.qr-mode[data-theme="light"] { --qd-accent:color-mix(in srgb,var(--qs-color) 42%,black); }
.qd-theme.qr-mode:is([data-tab="Layout"],[data-tab="Insert"]) { --qs-color:#ff9844; }
.qd-theme.qr-mode:is([data-tab="Draw"],[data-tab="Design"]) { --qs-color:#ed97fc; }
.qd-theme.qr-mode:is([data-tab="Review"],[data-tab="References"],[data-tab="Citations"]) { --qs-color:#a0df67; }
.qd-theme.qr-mode:is([data-tab="Mailings"],[data-tab="Developer"],[data-tab="View"],[data-tab="Help"]) { --qs-color:#99baff; }
.qr-header { flex:none; background:var(--qd-panel); color:var(--qd-text); border-bottom:1px solid var(--qd-line); }
.qr-header[inert] { opacity:.55; }
.qr-title { height:39px; padding:0 10px; display:grid; grid-template-columns:1fr minmax(0,36%) 1fr;
  align-items:center; background:var(--qr-top); border-bottom:1px solid var(--qd-line); }
.qr-actions,.qr-name,.qr-tabs { display:flex; align-items:center; }
.qr-actions { gap:2px; }
.qr-actions:last-child { justify-content:flex-end; }
.qr-name { justify-content:center; gap:9px; font-size:12px; white-space:nowrap; min-width:0; }
.qr-name strong { overflow:hidden; text-overflow:ellipsis; font-weight:550; }
.qr-name span { color:var(--qd-muted); font-size:11px; }
.qr-name span::before { content:'·'; margin-right:8px; }
.qr-divider { height:18px; width:1px; margin:0 6px; background:var(--qd-line); }
.qr-actions .qf-btn,.qr-tabs .qf-btn { min-width:29px; height:28px; font-size:12px; color:var(--qd-text); }
.qr-actions .qf-btn svg,.qr-tabs .qf-btn svg { width:17px; height:17px; stroke-width:1.9; }
.qr-actions .qr-brand { padding-right:5px; font-size:15px; font-weight:650; letter-spacing:-.04em; }
.qr-actions .qr-brand svg { width:25px; height:25px; }
.qr-actions .qr-brand svg g { fill:var(--qs-color); }
.qr-actions .qr-search { padding:0 10px; color:var(--qd-muted); background:var(--qd-well); }
.qr-actions .qr-search svg { width:15px; height:15px; }
.qr-actions .qr-auto { padding:0 7px; font-weight:500; gap:7px; }
.qr-actions .qr-auto[aria-pressed=true] { color:var(--qd-text); background:transparent; box-shadow:none; }
.qr-auto i { width:25px; height:14px; background:var(--qd-muted); padding:2px;  }
.qr-auto i b { display:block; width:10px; height:10px; background:var(--qd-well);  }
.qr-auto[aria-pressed=true] i { background:var(--qd-accent); }
.qr-auto[aria-pressed=true] i b { transform:translateX(11px); }
.qr-actions .qr-export { font-weight:600; padding:0 11px; background:var(--qr-edge); box-shadow:inset 0 0 0 1px #87878f44; }
.qr-actions .qr-export:hover:not(:disabled) { background:var(--qs-color); color:#101114; }
.qr-tabs { min-height:43px; padding:5px 9px; gap:8px; box-shadow:inset 0 1px var(--qr-edge); }
.qr-tabs [role=tablist] { flex-direction:row; min-width:0; flex-shrink:1; align-items:center; gap:2px; padding:2px;
  background:var(--qr-tray); overflow-x:auto; scrollbar-width:thin; }
/* Match the layer used by the shared TabBar's important utility classes. */
@layer utilities {
.qr-tabs [role=tab] { display:flex; flex-direction:row; justify-content:center; align-items:center; flex:none!important;
  gap:6px!important; min-height:0!important; height:29px; padding:0 clamp(7px, .78cqi, 15px)!important;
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
.qr-mode .qd-rail { flex-basis:44px; padding-top:7px; }
.qr-mode .qd-rail .qf-btn { width:34px; height:34px; font-size:0; gap:0; }
.qr-mode .qd-rail .qf-btn svg { width:19px; height:19px; }
.qr-mode .qd-rail .qf-btn[aria-pressed=true] { box-shadow:inset 0 0 0 1px var(--qd-line); }
.qr-mode .qd-inspector .qi-heading > svg { color:var(--qd-accent); }
.qr-mode .qd-inspector .qi-heading { background:var(--qr-top); }
.qr-mode .qd-inspector .qi-heading h2 { font-size:12px; }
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
  .qr-title { height:44px; }
  .qr-mode .qd-rail .qf-btn { height:42px; width:40px; }
}
`;
