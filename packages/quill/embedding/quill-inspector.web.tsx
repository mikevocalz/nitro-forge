import { useState } from 'react';
import { ChromeButton, Icon, controlRadius, inputValue } from './quill-chrome.web';
import { useCommand } from './quill-context-bar.web';
import { useLiveRead, useQuillChrome } from './quill-live.web';
import { useWordCraftCanvas } from './wordcraft-bridge.web';
import { TypePanel } from './quill-panels.web';

type StyleEntry = { id: string; name: string; kind: string; quick: boolean };
type SelectionFormat = { style?: string; color?: string | null };

const swatches = [
  ['Automatic', 'auto'], ['Black', '17191B'], ['Graphite', '535762'], ['Blue', '196ACF'],
  ['Violet', '7757CC'], ['Berry', 'BA3868'], ['Red', 'CF4235'], ['Orange', 'D07121'],
  ['Green', '37834C'], ['Teal', '078583'],
] as const;

/** The dock shares the same commands and live selection as the compact type panel. */
export function DesktopInspector({ onClose }: { onClose(): void }) {
  const { run, focusCanvas } = useQuillChrome();
  const color = useCommand('format.color');
  const format = useLiveRead(editor => editor.execute('format.state', {}) as Promise<SelectionFormat>);
  const modal = useWordCraftCanvas().dialogs.length > 0;
  return <aside className="qd-inspector" aria-label="Inspector" inert={modal}>
    <div className="qi-heading">
      <Icon name="type" /><h2>Typography</h2>
      <ChromeButton label="Close inspector" icon="close" onPress={onClose} />
    </div>
    <div className="qi-type">
      <TypePanel />
      <ChromeButton label="Paragraph settings" className="qi-settings" icon="marks"
        onPress={() => { void run('ui.dialog', { name: 'paragraph' }); }}>
        Paragraph settings<Icon name="chevronRight" />
      </ChromeButton>
    </div>
    <div className="qi-heading">
      <Icon name="textColor" /><h2>Text color</h2>
      <span>{format?.color === 'auto' ? 'Automatic' : format?.color ? '#' + format.color : 'Mixed'}</span>
    </div>
    <div className="qi-swatches" role="group" aria-label="Text color">
      {swatches.map(([name, value]) => <ChromeButton key={value} label={name + ' text'} disabled={!color.enabled}
        pressed={format?.color?.toUpperCase() === value.toUpperCase()}
        onPress={() => { void color.run({ color: value }).then(focusCanvas); }}>
        <span aria-hidden="true" style={{ ...controlRadius, background: value === 'auto'
          ? 'linear-gradient(135deg, var(--qd-well) 45%, currentColor 45%, currentColor 55%, var(--qd-well) 55%)'
          : '#' + value }} />
      </ChromeButton>)}
    </div>
    <StyleGallery current={format?.style} />
  </aside>;
}

function StyleGallery({ current }: { current: string | undefined }) {
  const [filter, setFilter] = useState('quick');
  const { focusCanvas } = useQuillChrome();
  const paragraph = useCommand('para.style');
  const character = useCommand('format.charStyle');
  // styles.manage opens a modal. Use styles.list and suggest the built-in type
  // hierarchy in CSS without changing the document or interrupting typing.
  const styles = useLiveRead(editor => editor.execute('styles.list', {}) as Promise<StyleEntry[]>);
  const visible = styles?.filter(style => (style.kind === 'paragraph' || style.kind === 'character')
    && (filter === 'quick' ? style.quick : style.kind === filter));
  return <>
    <div className="qi-heading">
      <Icon name="styles" /><h2>Text styles</h2>
      <select aria-label="Filter text styles" style={controlRadius} value={filter}
        onChange={event => setFilter(inputValue(event.currentTarget))}>
        <option value="quick">Quick styles</option>
        <option value="paragraph">Paragraph</option>
        <option value="character">Character</option>
      </select>
    </div>
    <div key={filter} className="qi-styles" role="list" aria-label="Text styles">
      {!visible ? <p role="status">Loading styles…</p> : !visible.length ? <p>No matching styles</p> : visible.map(entry => {
        const command = entry.kind === 'paragraph' ? paragraph : character;
        return <div role="listitem" key={entry.id}>
          <button type="button" className="qf-btn" style={controlRadius} disabled={!command.enabled}
            title={entry.name} aria-current={entry.id === current ? 'true' : undefined}
            onClick={() => { void command.run({ style: entry.id }).then(focusCanvas); }}>
            <span aria-hidden="true">{entry.kind === 'paragraph' ? '¶' : 'a'}</span>
            <span data-style={entry.id}>{entry.name}</span>
            {entry.id === current && <Icon name="check" />}
          </button>
        </div>;
      })}
    </div>
  </>;
}

export const inspectorCss = `
.qd-inspector {
  --qf-text:var(--qd-text); --qf-muted:var(--qd-muted); --qf-well:var(--qd-well);
  --qf-surface:var(--qd-panel); --qf-divider:var(--qd-line); --qf-accent:var(--qd-accent);
  --qf-selected:var(--qd-active);
  display:flex; flex-direction:column; flex:0 0 280px; width:280px; min-height:0;
  background:var(--qd-panel); border-left:1px solid var(--qd-line); color:var(--qd-text);
  font-size:13px; overflow:auto; scrollbar-width:thin;
}
.qd-inspector .qf-btn { min-width:28px; height:28px; font-size:13px; }
.qd-inspector .qf-btn svg,.qi-heading > svg { width:16px; height:16px; }
.qd-inspector .qf-btn:focus-visible { outline-offset:-2px; }
.qi-heading {
  display:flex; align-items:center; flex:none; gap:7px; height:40px; padding:0 8px 0 12px;
  background:color-mix(in srgb,var(--qd-panel),var(--qd-text) 5%);
  border-block:1px solid var(--qd-line);
}
.qi-heading:first-child { border-top:none; }
.qi-heading h2 { flex:1; color:inherit; font:inherit; font-weight:600; margin:0; }
.qi-heading > span,.qi-heading > svg { color:var(--qd-muted); }
.qi-heading select { font:inherit; color:inherit; background:var(--qd-well); border:0; height:28px; padding:0 6px; }
.qi-type { flex:none; display:flex; flex-direction:column; gap:5px; padding:8px 12px 10px; }
.qi-type .qf-row { min-height:28px; }
.qi-type .qf-note { font-size:12px; }
.qi-type .qf-label { font-size:13px; }
.qi-type .qf-seg { height:30px; }
.qi-type .qf-seg .qf-btn[aria-pressed=true] { color:var(--qd-accent); background:var(--qd-active); box-shadow:none; }
.qi-type .qf-stepper { height:28px; }
.qi-type .qf-stepper output { min-width:60px; font-size:13px; }
.qi-type .qf-sep-h { margin:3px 0; }
.qi-type .qf-text,.qi-type .qi-settings { background:var(--qd-well); }
.qi-type .qi-settings { margin-top:3px; padding:0 6px; }
.qi-type .qi-settings svg:last-child { margin-left:auto; }
.qi-swatches { flex:none; padding:10px 11px; display:grid; grid-template-columns:repeat(10,1fr); }
.qi-swatches .qf-btn { min-width:0; height:24px; }
.qi-swatches span { width:18px; height:18px; box-shadow:inset 0 0 0 1px var(--qd-line); }
.qi-styles { flex:1; overflow:auto; min-height:118px; padding:4px 6px; scrollbar-width:thin; }
.qi-styles p { margin:8px; color:var(--qd-muted); }
.qi-styles .qf-btn { width:100%; height:34px; padding:0 8px; justify-content:flex-start; gap:10px; font-size:13px; }
.qi-styles .qf-btn[aria-current=true] { color:var(--qd-accent); background:var(--qd-active); }
.qi-styles .qf-btn span:first-child { width:14px; flex:none; color:var(--qd-muted); }
.qi-styles svg { margin-left:auto; }
.qi-styles [data-style] { overflow:hidden; text-overflow:ellipsis; white-space:nowrap; }
.qi-styles [data-style="Title"] { font-size:20px; letter-spacing:-.02em; }
.qi-styles [data-style="Subtitle"] { letter-spacing:.05em; }
.qi-styles [data-style^="Heading"] { font-weight:600; font-size:14px; }
.qi-styles [data-style="Heading1"] { font-size:18px; }
.qi-styles [data-style="Heading2"] { font-size:16px; }
.qi-styles [data-style$="Quote"],.qi-styles [data-style$="Emphasis"] { font-style:italic; }
.qi-styles [data-style="Strong"] { font-weight:700; }
/* Tablet, as in quill-ribbon.web.tsx: 24% of an 1180 px screen, and nothing under 44 px to touch. */
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .qr-mode .qd-inspector { flex-basis:min(280px,calc(24vw - 16px)); width:min(280px,calc(24vw - 16px)); }
  .qr-mode .qd-inspector .qf-btn { min-width:44px; height:44px; font-size:15px; }
  .qr-mode .qd-inspector .qi-heading { height:44px; padding:0 4px 0 16px; }
  .qr-mode .qi-heading h2 { font-size:15px; }
  .qd-inspector .qi-heading select { height:44px; }
  .qd-inspector .qi-type { padding:0 16px 12px; gap:4px; }
  .qd-inspector .qi-type .qf-label { font-size:15px; }
  .qd-inspector .qi-type .qf-note { font-size:13px; }
  .qd-inspector .qi-type .qf-row { min-height:44px; }
  .qd-inspector .qi-type .qf-seg { height:48px; }
  .qd-inspector .qi-type .qf-stepper { height:44px; }
  .qd-inspector .qi-type .qf-stepper output { min-width:46px; font-size:15px; }
  .qr-mode .qi-swatches { grid-template-columns:repeat(5,1fr); padding:0 12px 8px; }
  .qr-mode .qi-swatches .qf-btn { min-width:0; }
  .qd-inspector .qi-swatches span { width:26px; height:26px; }
}
`;
