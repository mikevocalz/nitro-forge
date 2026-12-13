import { useLayoutEffect, useRef, useState } from 'react';
import { FloatingGroup } from '@nitro-forge/editor-controls/chrome/FloatingGroup';
import { ChromeButton, type IconName } from './quill-chrome.web';
import { QuillMark } from './quill-start.web';
import { useQuillChrome } from './quill-live.web';
import { useWordCraftCanvas } from './wordcraft-bridge.web';

/** Measure the host, never the iframe. Opening a dock changes only the latter. */
export function useDesktopLayout() {
  const host = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [inspector, setInspector] = useState<boolean | null>(null);
  const [compact, setCompact] = useState(false);
  useLayoutEffect(() => {
    const node = host.current as unknown as { clientWidth: number };
    const measure = () => setWidth(node.clientWidth);
    measure();
    const Resize = (globalThis as unknown as {
      ResizeObserver?: new (callback: () => void) => { observe(target: unknown): void; disconnect(): void };
    }).ResizeObserver;
    if (!Resize) return;
    const observer = new Resize(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  // Keep room for WordCraft's native menus and a full print sheet.
  const wide = width >= 1024;
  return { host, wide, desktop: wide && !compact, setCompact, setInspector,
    inspector: inspector ?? width >= 1360 };
}

type RailProps = {
  branded: boolean;
  inspector: boolean;
  onInspector(): void;
  onCompact(): void;
  onDocuments(): void;
  selected: string | undefined;
  toggle(id: string): void;
};

/** Forge shortcuts sit outside WordCraft. The ribbon owns its own hit-testing,
 * keyboard navigation, menus, contextual tools and status bar. */
export function DesktopRail({ branded, inspector, onInspector, onCompact, onDocuments, selected, toggle }: RailProps) {
  const { stack, run, focusCanvas } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const panel = (id: string, label: string, icon: IconName) =>
    <ChromeButton icon={icon} label={label} expanded={selected === id} onPress={() => toggle(id)}>{label}</ChromeButton>;
  const command = (id: string, params: object = {}) => {
    stack.getState().dismissAll('host');
    void run(id, params).then(focusCanvas);
  };
  return <div className="qd-rail" inert={canvas.dialogs.length > 0} onKeyDown={event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (!['ArrowUp', 'ArrowDown', 'Home', 'End'].includes(event.key)) return;
    const root = event.currentTarget as unknown as { querySelectorAll(selector: string): ArrayLike<{ focus(): void }> };
    const buttons = Array.from(root.querySelectorAll('button:enabled'));
    const index = buttons.findIndex(button => button === (event.target as unknown));
    if (index < 0) return;
    event.preventDefault();
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? buttons.length - 1
      : (index + (event.key === 'ArrowDown' ? 1 : -1) + buttons.length) % buttons.length;
    buttons[next]?.focus();
  }}>
    <FloatingGroup label="Quill tools" role="toolbar" direction="column" stack={stack} regionKey="desktop-rail"
      unstyled style={{ gap: 2, flexGrow: 1, width: '100%' }}>
      {!branded && <><ChromeButton className="qd-mark" label="Documents" title="Quill documents" onPress={onDocuments}>
        <QuillMark size={30} />Quill
      </ChromeButton>
      <div className="qd-rule" /></>}
      <ChromeButton label="Navigation pane" icon="outline" pressed={canvas.navigation}
        onPress={() => command('view.navigationPane')}>Outline</ChromeButton>
      <ChromeButton label="Find and replace" icon="find" onPress={() => command('ui.dialog', { name: 'replace' })}>Find</ChromeButton>
      <div className="qd-rule" />
      <ChromeButton label="Inspector" icon="inspector" pressed={inspector} onPress={onInspector}>Inspector</ChromeButton>
      {panel('insert', 'Insert', 'insert')}
      <ChromeButton label="Draw" icon="ink" pressed={canvas.tab === 'Draw'}
        onPress={() => command('ui.tab', { tab: canvas.tab === 'Draw' ? 'Home' : 'Draw' })}>Draw</ChromeButton>
      {panel('page', 'Page', 'page')}
      {panel('review', 'Review', 'review')}
      {panel('commands', 'Commands', 'docs')}
      <div style={{ flex: 1 }} />
      <ChromeButton label="Compact toolbar" icon="compact" onPress={onCompact}>Compact</ChromeButton>
      {!branded && <><div className="qd-rule" />
      <ChromeButton className="qd-export" label="Export" icon="export" expanded={selected === 'export'}
        onPress={() => toggle('export')}>Export</ChromeButton></>}
    </FloatingGroup>
  </div>;
}

export const desktopCss = `
.qd-workspace { display:flex; flex:1; min-height:0; min-width:0; position:relative; }
.qd-theme[data-theme="dark"] {
  --qd-panel:#2c2c2d; --qd-well:#202021; --qd-line:#141415;
  --qd-text:#f4f4f6; --qd-muted:#bfc0c6; --qd-accent:#a8baff; --qd-active:#354675;
}
.qd-theme[data-theme="light"] {
  --qd-panel:#f1f1f3; --qd-well:#fff; --qd-line:#cdced3;
  --qd-text:#23242a; --qd-muted:#565963; --qd-accent:#2946be; --qd-active:#dce4ff;
}
.qd-workspace :is(.qd-inspector,.qd-rail)[inert] { opacity:.55; }
.qd-theme[data-theme="dark"] { color-scheme:dark; }
.qd-theme[data-theme="light"] { color-scheme:light; }
.qd-rail {
  display:flex; flex-direction:column; flex:0 0 68px; background:var(--qd-panel); border-right:1px solid var(--qd-line);
  min-height:0; overflow-y:auto; scrollbar-width:thin; padding:5px 0 8px; color:var(--qd-text);
}
.qd-rail .qf-btn {
  width:calc(100% - 8px); min-width:0; height:50px; flex-direction:column; gap:4px; line-height:1.15;
  font-size:10px; font-weight:500; color:inherit; letter-spacing:-.01em;
}
.qd-rail .qf-btn svg { width:21px; height:21px; stroke-width:1.85; }
.qd-rail .qf-btn.qd-mark { font-size:13px; font-weight:650; height:58px; letter-spacing:-.04em; }
.qd-rail .qd-mark svg { width:30px; height:30px; }
.qd-rail .qd-mark svg g { fill:#84a4ff; }
.qd-rail .qf-btn:is([aria-pressed="true"],[aria-expanded="true"]) {
  color:var(--qd-accent); background:var(--qd-active); box-shadow:none;
}
.qd-rail .qf-btn.qd-export { background:#3b59d8; color:white; }
.qd-rail .qf-btn.qd-export:hover { background:#314bc0; }
.qd-rule { width:70%; height:1px; background:var(--qd-line); margin:5px 0; flex:none; }
.qd-desktop .qe-panel { left:6px; right:auto; bottom:28px; }
.qd-desktop .qe-panel[data-panel="export"] { top:auto; bottom:8px; }
`;
