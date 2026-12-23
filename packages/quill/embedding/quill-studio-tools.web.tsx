import { useState } from 'react';
import { ChromeButton, FormatToolbar, Icon, controlRadius, inputValue, type IconName } from './quill-chrome.web';
import { Composer, InkBarContent, TextBarContent, useCommand } from './quill-context-bar.web';
import { useLiveRead, useQuillChrome } from './quill-live.web';
import { useWordCraftCanvas } from './wordcraft-bridge.web';
import type { WordCraftSelection } from './wordcraft-selection';

type Studio = 'Write' | 'Layout' | 'Draw' | 'Review';

export function StudioTools({ studio }: { studio: Studio }) {
  return <div className="qs-tools">
    <FormatToolbar key={studio}>
      {studio === 'Write' ? <Writing /> : studio === 'Layout' ? <Layout /> : studio === 'Draw' ? <Drawing /> : <Review />}
    </FormatToolbar>
  </div>;
}

const divider = <span className="qf-sep" aria-hidden="true" />;

function Tool({ id, label, icon, text, pressed, params, disabled }: {
  id: string; label: string; icon: IconName; text?: string; pressed?: boolean | undefined; params?: object; disabled?: boolean;
}) {
  const action = useCommand(id);
  const { focusCanvas } = useQuillChrome();
  return <ChromeButton label={label} icon={icon} className={text ? 'qf-text' : ''}
    disabled={!action.enabled || disabled} pressed={pressed}
    onPress={() => { void action.run(params).then(focusCanvas); }}>{text}</ChromeButton>;
}

/** Native selects keep the option list outside the scrolling strip, including on iPad. */
function Choices({ id, label, items, current, params, suffix = '' }: {
  id: string; label: string; items: readonly (number | string)[]; current?: number | string | undefined;
  params(value: string): object; suffix?: string;
}) {
  const action = useCommand(id);
  const { focusCanvas } = useQuillChrome();
  const choices = current !== undefined && !items.includes(current) ? [current, ...items] : items;
  return <select style={controlRadius} aria-label={label} title={label} value={current ?? ''} disabled={!action.enabled}
    onChange={event => { void action.run(params(inputValue(event.currentTarget))).then(focusCanvas); }}>
    {current === undefined && <option disabled value="">{label}</option>}
    {choices.map(item => <option key={item} value={item}>{item}{suffix}</option>)}
  </select>;
}

function Writing() {
  const { run, stack } = useQuillChrome();
  const selection = useLiveRead(async editor => {
    const state = await editor.execute('document.selection', {}) as WordCraftSelection & { format: { font?: string; size?: number } };
    const paragraph = await editor.execute('document.paragraph', { path: state.anchor.path }) as { resolved?: { align?: string } };
    return { ...state.format, align: paragraph.resolved?.align };
  });
  const marks = useLiveRead(async editor => (await editor.execute('view.state', {}) as { marks: boolean }).marks);
  return <>
    <Tool id="edit.paste" icon="paste" label="Paste" />
    <Tool id="edit.cut" icon="cut" label="Cut" />
    <Tool id="edit.copy" icon="copy" label="Copy" />
    {divider}
    <ChromeButton label="Choose font" className="qf-chip qs-font"
      onPress={() => { void run('ui.dialog', { name: 'font' }); }}>
      <span>{selection?.font ?? 'Font'}</span><Icon name="chevron" />
    </ChromeButton>
    <Choices id="format.size" label="Font size" current={selection?.size ?? undefined} suffix=" pt"
      items={[8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 48, 60, 72]} params={size => ({ size: Number(size) })} />
    <TextBarContent onOpenStyles={() => { stack.getState().dismissAll('host'); stack.getState().show('styles'); }} />
    {divider}
    <Tool id="para.alignLeft" icon="alignLeft" label="Align left" pressed={selection?.align === 'left'} />
    <Tool id="para.alignCenter" icon="alignCenter" label="Center" pressed={selection?.align === 'center'} />
    <Tool id="para.alignRight" icon="alignRight" label="Align right" pressed={selection?.align === 'right'} />
    <Tool id="para.justify" icon="justify" label="Justify" pressed={selection?.align === 'justify'} />
    {divider}
    <Tool id="para.bullets" icon="bullets" label="Bullets" />
    <Tool id="para.numbering" icon="numbering" label="Numbering" />
    <Tool id="para.outdent" icon="promote" label="Decrease indent" />
    <Tool id="para.indent" icon="demote" label="Increase indent" />
    <Tool id="view.marks" icon="marks" label="Formatting marks" pressed={marks ?? false} />
  </>;
}

function Layout() {
  const { run } = useQuillChrome();
  const section = useLiveRead(editor => editor.execute('layout.section', {}) as Promise<{
    landscape: boolean; columns: { count: number };
  }>);
  const view = useLiveRead(editor => editor.execute('view.state', {}) as Promise<{ ruler: boolean; gridlines: boolean }>);
  return <>
    <ChromeButton icon="page" label="Page setup" className="qf-text"
      onPress={() => { void run('ui.dialog', { name: 'pageSetup' }); }}>Page setup</ChromeButton>
    {divider}
    <Choices id="layout.size" label="Paper size" items={['Letter', 'Legal', 'A3', 'A4', 'A5']} params={name => ({ name })} />
    <Choices id="layout.orientation" label="Orientation" items={['Portrait', 'Landscape']}
      current={section ? section.landscape ? 'Landscape' : 'Portrait' : undefined} params={value => ({ value: value.toLowerCase() })} />
    <Choices id="layout.margins" label="Margins" items={['Normal', 'Narrow', 'Moderate', 'Wide', 'Mirrored']} params={preset => ({ preset: preset.toLowerCase() })} />
    <span className="qf-label">Columns</span>
    <Choices id="layout.columns" label="Columns" items={[1, 2, 3, 4, 5, 6]} current={section?.columns.count} params={count => ({ count: Number(count) })} />
    {divider}
    <Tool id="insert.pageBreak" icon="pageBreak" label="Page break" text="Page break" />
    <Tool id="view.ruler" icon="fitWidth" label="Rulers" text="Rulers" pressed={view?.ruler} />
    <Tool id="view.gridlines" icon="table" label="Gridlines" text="Gridlines" pressed={view?.gridlines} />
  </>;
}

type Pen = 'pen' | 'pencil' | 'highlighter';
type Draw = { mode: string | { pen: Pen }; inkToShape: boolean } & Record<Pen, { color: number[]; width: number }>;

function Drawing() {
  const { run, focusCanvas } = useQuillChrome();
  const draw = useLiveRead(async editor => (await editor.execute('view.state', {}) as { draw: Draw }).draw);
  const mode = typeof draw?.mode === 'string' ? draw.mode : draw?.mode.pen;
  const tool = mode === 'pencil' || mode === 'highlighter' ? mode : 'pen';
  const pen = draw?.[tool];
  return <>
    <InkBarContent mode={mode ?? ''} />
    <Tool id="draw.lasso" icon="lasso" label="Lasso" pressed={mode === 'lasso'} />
    {divider}
    {pen && <input type="color" title="Ink color" aria-label="Ink color" style={controlRadius}
      value={'#' + pen.color.slice(0, 3).map(n => n.toString(16).padStart(2, '0')).join('')}
      onChange={event => { void run('draw.' + tool, { color: inputValue(event.currentTarget).slice(1) }).then(focusCanvas); }} />}
    <Choices id={'draw.' + tool} label="Ink width" suffix=" pt" items={[0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24]}
      current={pen?.width} params={width => ({ width: Number(width) })} />
    {divider}
    <Tool id="draw.inkToShape" icon="picture" label="Ink to shape" text="Ink to shape" pressed={draw?.inkToShape} />
    <Tool id="draw.replay" icon="next" label="Ink replay" text="Replay" />
  </>;
}

function Review() {
  const { focusCanvas } = useQuillChrome();
  const { changeCount } = useWordCraftCanvas();
  const [adding, setAdding] = useState(false);
  const comment = useCommand('review.newComment');
  const tracking = useLiveRead(async editor => (await editor.docInspect({ text: false }) as { trackChanges: boolean }).trackChanges);
  if (adding) return <Composer label="Comment" placeholder="Add a comment" submit="Comment" onClose={() => { setAdding(false); focusCanvas(); }}
    onSubmit={text => comment.run({ text })} />;
  return <>
    <ChromeButton icon="comment" label="New comment" className="qf-text" disabled={!comment.enabled} onPress={() => setAdding(true)}>New comment</ChromeButton>
    <Tool id="review.previousComment" icon="chevronLeft" label="Previous comment" />
    <Tool id="review.nextComment" icon="chevronRight" label="Next comment" />
    {divider}
    <Tool id="review.trackChanges" icon="track" label="Track changes" text="Track changes" pressed={tracking ?? false} />
    <Tool id="review.previousChange" icon="chevronLeft" label="Previous change" disabled={!changeCount} />
    <Tool id="review.nextChange" icon="chevronRight" label="Next change" disabled={!changeCount} />
    <Tool id="review.accept" icon="check" label="Accept change" text="Accept" disabled={!changeCount} params={{ next: true }} />
    <Tool id="review.reject" icon="close" label="Reject change" text="Reject" disabled={!changeCount} params={{ next: true }} />
    {divider}
    <Tool id="review.spelling" icon="review" label="Spelling and grammar" text="Spelling" />
  </>;
}

export const studioToolsCss = `
.qs-tools {
  --qf-text:var(--qd-text); --qf-muted:var(--qd-muted); --qf-well:var(--qd-well); --qf-divider:var(--qd-line);
  --qf-accent:var(--qd-accent); --qf-selected:var(--qd-active); --qf-surface:var(--qd-panel);
  --qs-hit:30px; --qs-height:40px; flex:none; min-width:0; background:var(--qd-panel);
}
.qs-tools .qe-format-frame { min-height:var(--qs-height); height:var(--qs-height); background:transparent; color:var(--qd-text); border-color:var(--qd-line); }
.qs-tools .qe-format-track { padding:0 8px; justify-content:flex-start; gap:2px; align-items:center; }
.qs-tools .qf-btn,.qs-tools .qf-row { min-height:0; height:var(--qs-hit); font-size:12px; }
.qs-tools .qf-btn { min-width:var(--qs-hit); }
.qs-tools .qf-btn svg { width:17px; height:17px; stroke-width:1.85; }
.qs-tools .qf-chip { padding:0 8px; height:calc(var(--qs-hit) - 4px); min-width:72px; justify-content:space-between; }
.qs-tools .qf-chip svg { width:13px; height:13px; }
.qs-tools .qs-font { width:144px; }
.qs-tools .qf-glyph { font-size:15px; }
.qs-tools .qf-glyph-i { font-size:17px; }
.qs-tools .qf-color-bar { left:calc(50% - 8px); right:auto; bottom:calc(50% - 10px); width:16px; }
.qs-tools .qf-btn[aria-pressed=true] { background:var(--qd-active); color:var(--qd-accent); box-shadow:none; }
.qs-tools .qf-sep { height:20px; align-self:center; margin:0 6px; }
.qs-tools .qf-label { margin:0 4px 0 8px; }
.qs-tools select,.qs-tools input[type=color] { height:calc(var(--qs-hit) - 4px); width:auto; background:var(--qd-well);
  border:1px solid var(--qd-line); color:var(--qd-text); margin:0 2px; font:inherit; font-size:12px; padding:0 5px; cursor:pointer; }
.qs-tools input[type=color] { width:40px; padding:0 2px; }
.qs-tools .qe-format-track:has(form) > :not(form) { display:none; }
.qs-tools .qe-format-track:has(form) { justify-content:center; }
.qs-tools form { flex:1; max-width:620px; }
.qs-tools form .qf-field { height:var(--qs-hit); font-size:14px; }
@container (max-width:1100px) { .qs-tools { --qs-hit:44px; --qs-height:50px; } }
`;
