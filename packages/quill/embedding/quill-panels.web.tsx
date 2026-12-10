/**
 * Contents of Quill's detached panels: Type, Styles, Outline, Review and Page.
 * Each value shown is read from WordCraft (`format.state`, the paragraph's
 * resolved properties, `styles.manage`, `outline.state`, `docInspect`,
 * `review.comments`, `view.state`) and each control runs a WordCraft command.
 */
import { useState } from 'react';
import { useWordCraftCanvas, type WordCraftPageApi } from './wordcraft-bridge.web';
import type { WordCraftSelection } from './wordcraft-selection';
import { ChromeButton, controlRadius, Icon, type IconName } from './quill-chrome.web';
import { useCommand } from './quill-context-bar.web';
import { useLiveRead, useQuillChrome } from './quill-live.web';

type FormatState = { bold: boolean; size: number | null; font: string | null; fontShownAs?: string | null; style?: string; styleName?: string };
type ParagraphProps = { lineSpacing?: { rule: string; value: number } | null; spaceBefore?: number; spaceAfter?: number; indentFirst?: number; style?: string };

async function readParagraph(editor: WordCraftPageApi): Promise<ParagraphProps> {
  const selection = await editor.execute('document.selection', {}) as WordCraftSelection;
  const result = await editor.execute('document.paragraph', { path: selection.anchor.path }) as { resolved?: ParagraphProps };
  return result.resolved ?? {};
}

const round = (value: number, step = 0.01) => Number((Math.round(value / step) * step).toFixed(4));
const sizeLadder = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 32, 36, 40, 48, 60, 72];
const spacingLadder = [1, 1.15, 1.5, 2, 2.5, 3];
function stepThrough(ladder: readonly number[], current: number, direction: 1 | -1): number | null {
  if (direction > 0) return ladder.find(value => value > current + 1e-6) ?? null;
  return [...ladder].reverse().find(value => value < current - 1e-6) ?? null;
}

/** A labelled value with 44 pt minus and plus buttons. */
function Stepper({ label, value, onStep, disabled, canDecrease = true, canIncrease = true }: {
  label: string; value: string; onStep: (direction: 1 | -1) => void; disabled?: boolean; canDecrease?: boolean; canIncrease?: boolean;
}) {
  return <div className="qf-row qf-row-between" role="group" aria-label={label}>
    <span className="qf-label" style={{ whiteSpace: 'nowrap' }}>{label}</span>
    <span className="qf-stepper" style={controlRadius}>
      <ChromeButton label={'Decrease ' + label.toLowerCase()} icon="minus" disabled={disabled || !canDecrease} onPress={() => onStep(-1)} />
      <output aria-live="polite" aria-label={label}>{value}</output>
      <ChromeButton label={'Increase ' + label.toLowerCase()} icon="plus" disabled={disabled || !canIncrease} onPress={() => onStep(1)} />
    </span>
  </div>;
}

function PanelAction({ label, icon, onPress, disabled }: { label: string; icon: IconName; onPress: () => void; disabled?: boolean }) {
  return <ChromeButton label={label} icon={icon} className="qf-text qf-list-btn" disabled={disabled} onPress={onPress}>
    <span style={{ fontWeight: 500 }}>{label}</span>
  </ChromeButton>;
}

export function TypePanel() {
  const { run } = useQuillChrome();
  const size = useCommand('format.size');
  const bold = useCommand('format.bold');
  const lineSpacing = useCommand('para.lineSpacing');
  const spacing = useCommand('para.spacing');
  const indents = useCommand('para.indents');
  // `ui.dialog` is a host command outside `commands()`; it works whenever a document is open.
  const dialog = { enabled: useWordCraftCanvas().documentOpen };
  const format = useLiveRead(editor => editor.execute('format.state', {}) as Promise<FormatState>);
  const paragraph = useLiveRead(readParagraph);
  const fontSize = format?.size ?? null;
  const multiple = paragraph?.lineSpacing?.rule === 'multiple' ? paragraph.lineSpacing.value : null;
  const before = paragraph?.spaceBefore ?? 0;
  const after = paragraph?.spaceAfter ?? 0;
  const firstLine = paragraph?.indentFirst ?? 0;
  const shownAs = format?.fontShownAs && format.font && format.fontShownAs !== format.font ? format.fontShownAs : null;
  return <>
    <div className="qf-row qf-row-between" style={{ alignItems: 'center' }}>
      <div style={{ minWidth: 0 }}>
        <div style={{ fontSize: 15, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{format?.font ?? 'Mixed fonts'}</div>
        {shownAs && <div className="qf-note">Drawn with {shownAs}</div>}
      </div>
      <ChromeButton label="Font settings" className="qf-text" disabled={!dialog.enabled}
        onPress={() => { void run('ui.dialog', { name: 'font' }); }}><span>Fonts</span></ChromeButton>
    </div>
    <div className="qf-seg" style={controlRadius} role="group" aria-label="Weight">
      <ChromeButton label="Regular" pressed={format ? !format.bold : undefined} disabled={!bold.enabled}
        onPress={() => { void bold.run({ value: false }); }}><span>Regular</span></ChromeButton>
      <ChromeButton label="Bold" pressed={format ? !!format.bold : undefined} disabled={!bold.enabled}
        onPress={() => { void bold.run({ value: true }); }}><span style={{ fontWeight: 700 }}>Bold</span></ChromeButton>
    </div>
    <Stepper label="Size" value={fontSize === null ? 'Mixed' : `${round(fontSize, 0.5)} pt`} disabled={!size.enabled || fontSize === null}
      canDecrease={fontSize !== null && stepThrough(sizeLadder, fontSize, -1) !== null}
      canIncrease={fontSize !== null && stepThrough(sizeLadder, fontSize, 1) !== null}
      onStep={direction => { const next = fontSize === null ? null : stepThrough(sizeLadder, fontSize, direction); if (next !== null) void size.run({ size: next }); }} />
    <Stepper label="Line spacing" value={multiple === null ? (paragraph?.lineSpacing ? `${round(paragraph.lineSpacing.value, 0.5)} pt` : '–') : String(round(multiple))}
      disabled={!lineSpacing.enabled}
      canDecrease={multiple === null || stepThrough(spacingLadder, multiple, -1) !== null}
      canIncrease={multiple === null || stepThrough(spacingLadder, multiple, 1) !== null}
      onStep={direction => { const next = stepThrough(spacingLadder, multiple ?? 1, direction) ?? 1; void lineSpacing.run({ value: next }); }} />
    <div className="qf-sep-h" aria-hidden="true" />
    <Stepper label="Space before" value={`${round(before, 0.5)} pt`} disabled={!spacing.enabled} canDecrease={before > 0}
      onStep={direction => { void spacing.run({ before: Math.max(0, before + direction * 6) }); }} />
    <Stepper label="Space after" value={`${round(after, 0.5)} pt`} disabled={!spacing.enabled} canDecrease={after > 0}
      onStep={direction => { void spacing.run({ after: Math.max(0, after + direction * 6) }); }} />
    <Stepper label="First-line indent" value={`${round(firstLine / 72, 0.01)} in`} disabled={!indents.enabled}
      onStep={direction => { void indents.run({ firstLine: round(firstLine + direction * 18, 0.5) }); }} />
  </>;
}

type ListedStyle = { id: string; name: string; kind: string; quick: boolean };

/**
 * The document's gallery styles from `styles.list`. Each row names its style;
 * there are no rendered previews because WordCraft 0.20.2 reports a style's
 * formatting only through `styles.manage`, which opens its Manage Styles dialog.
 */
export function StylesPanel() {
  const style = useCommand('para.style');
  const styles = useLiveRead(async editor => {
    const list = await editor.execute('styles.list', {}) as ListedStyle[];
    return list.filter(entry => entry.kind === 'paragraph' && entry.quick);
  });
  const format = useLiveRead(editor => editor.execute('format.state', {}) as Promise<FormatState>);
  if (!styles) return <p className="qf-note">Open a document to see its styles.</p>;
  return <div role="list" aria-label="Paragraph styles" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
    {styles.map(entry => {
      const current = format?.style === entry.id;
      const preview = { fontSize: 14, fontWeight: current ? 600 : 400, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' } as const;
      return <div role="listitem" key={entry.id}>
        <button type="button" className="qf-btn qf-list-btn" style={controlRadius} aria-current={current ? 'true' : undefined}
          aria-label={entry.name + (current ? ', in use' : '')} disabled={!style.enabled}
          onClick={() => { void style.run({ style: entry.id }); }}>
          <span style={preview}>{entry.name}</span>
          {current && <span className="qf-tag" aria-hidden="true">In use</span>}
        </button>
      </div>;
    })}
  </div>;
}

type Block = { index: number; type: string; text?: string; style?: string };

export function OutlinePanel() {
  const { run, focusCanvas } = useQuillChrome();
  const promote = useCommand('outline.promote');
  const demote = useCommand('outline.demote');
  const [chosen, setChosen] = useState<number | null>(null);
  const outline = useLiveRead(async editor => {
    const [doc, state] = await Promise.all([
      editor.docInspect({}) as Promise<{ blocks: Block[] }>,
      editor.execute('outline.state', {}) as Promise<{ levels: number[] }>,
    ]);
    return doc.blocks.flatMap(block => {
      const level = state.levels[block.index] ?? 10;
      return block.type === 'paragraph' && level < 10 && block.text?.trim() ? [{ index: block.index, level, text: block.text }] : [];
    });
  });
  const selection = useLiveRead(editor => editor.execute('document.selection', {}) as Promise<WordCraftSelection>);
  const caretBlock = selection?.anchor.path.length === 1 ? selection.anchor.path[0] : null;
  const go = async (index: number) => {
    setChosen(index);
    // Moving the caret onto the heading lets WordCraft scroll it into view.
    await run('select.range', { anchor: { story: 'body', path: [index], off: 0 }, focus: { story: 'body', path: [index], off: 0 } });
    await run('caret.end', {});
    await run('caret.home', {});
    focusCanvas();
  };
  if (!outline) return <p className="qf-note">Open a document to see its outline.</p>;
  if (!outline.length) return <p className="qf-note">This document has no headings yet. Apply a heading style from Styles to build the outline.</p>;
  const onHeading = caretBlock !== null && outline.some(entry => entry.index === caretBlock);
  return <>
    <div role="list" aria-label="Headings" style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
      {outline.map(entry => <div role="listitem" key={entry.index}>
        <button type="button" className="qf-btn qf-list-btn" aria-current={entry.index === (caretBlock ?? chosen) ? 'true' : undefined}
          aria-label={`Heading level ${entry.level}: ${entry.text}`}
          style={{ ...controlRadius, paddingLeft: 10 + (entry.level - 1) * 14, fontWeight: entry.level === 1 ? 600 : 400 }}
          onClick={() => { void go(entry.index); }}>
          <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{entry.text}</span>
        </button>
      </div>)}
    </div>
    <div className="qf-sep-h" aria-hidden="true" />
    <div className="qf-row" style={{ gap: 4 }}>
      <ChromeButton label="Promote heading" icon="promote" className="qf-text" disabled={!promote.enabled || !onHeading}
        onPress={() => { void promote.run({}); }}><span>Promote</span></ChromeButton>
      <ChromeButton label="Demote heading" icon="demote" className="qf-text" disabled={!demote.enabled || !onHeading}
        onPress={() => { void demote.run({}); }}><span>Demote</span></ChromeButton>
    </div>
    {!onHeading && <p className="qf-note">Choose a heading to promote or demote it.</p>}
  </>;
}

type Comment = { id: number; author: string; text: string; resolved: boolean; parent: number | null; anchor: { story: string; path: number[]; off: number } };

export function ReviewPanel() {
  const { run, focusCanvas } = useQuillChrome();
  const track = useCommand('review.trackChanges');
  const previous = useCommand('review.previousChange');
  const next = useCommand('review.nextChange');
  const accept = useCommand('review.accept');
  const reject = useCommand('review.reject');
  const resolve = useCommand('review.resolveComment');
  const tracking = useLiveRead(async editor => (await editor.docInspect({}) as { trackChanges: boolean }).trackChanges);
  const changes = useLiveRead(editor => editor.execute('review.changes', {}) as Promise<unknown[]>);
  const comments = useLiveRead(editor => editor.execute('review.comments', {}) as Promise<Comment[]>);
  const open = (comments ?? []).filter(comment => comment.parent === null);
  return <>
    <div className="qf-row qf-row-between">
      <span id="qf-track-label" style={{ fontSize: 14, fontWeight: 500 }}>Track changes</span>
      <button type="button" role="switch" className="qf-btn qf-text" aria-checked={!!tracking} aria-labelledby="qf-track-label"
        disabled={!track.enabled} onClick={() => { void track.run({ value: !tracking }); }}
        style={{ ...controlRadius, minWidth: 64, background: tracking ? 'var(--qf-accent)' : 'var(--qf-well)', color: tracking ? 'var(--qf-on-accent)' : 'var(--qf-muted)' }}>
        {tracking ? 'On' : 'Off'}
      </button>
    </div>
    <div className="qf-row qf-row-between">
      <span className="qf-label">{changes === null ? 'Changes' : changes.length === 1 ? '1 change' : `${changes.length} changes`}</span>
      <span className="qf-row" style={{ gap: 2 }}>
        <ChromeButton label="Previous change" icon="chevronLeft" disabled={!previous.enabled || !changes?.length} onPress={() => { void previous.run({}); }} />
        <ChromeButton label="Next change" icon="chevronRight" disabled={!next.enabled || !changes?.length} onPress={() => { void next.run({}); }} />
      </span>
    </div>
    <div className="qf-row" style={{ gap: 4 }}>
      <ChromeButton label="Accept change and go to the next" icon="check" className="qf-text" disabled={!accept.enabled || !changes?.length}
        onPress={() => { void accept.run({ next: true }); }}><span>Accept</span></ChromeButton>
      <ChromeButton label="Reject change and go to the next" icon="close" className="qf-text" disabled={!reject.enabled || !changes?.length}
        onPress={() => { void reject.run({ next: true }); }}><span>Reject</span></ChromeButton>
    </div>
    <div className="qf-sep-h" aria-hidden="true" />
    <span className="qf-label" role="heading" aria-level={3}>{open.length === 1 ? '1 comment' : `${open.length} comments`}</span>
    {!open.length && <p className="qf-note">Select text and choose Comment in the selection bar to start a thread.</p>}
    {open.map(comment => {
      const replies = (comments ?? []).filter(entry => entry.parent === comment.id).length;
      return <div key={comment.id} style={{ display: 'flex', alignItems: 'flex-start', gap: 4, opacity: comment.resolved ? 0.62 : 1 }}>
        <button type="button" className="qf-btn qf-list-btn" style={{ ...controlRadius, flexDirection: 'column', alignItems: 'flex-start', padding: '8px 10px', gap: 2 }}
          aria-label={`Comment by ${comment.author}: ${comment.text}${comment.resolved ? ', resolved' : ''}`}
          onClick={() => { void run('select.range', { anchor: comment.anchor, focus: comment.anchor }).then(focusCanvas); }}>
          <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--qf-muted)' }}>{comment.author}{replies ? `, ${replies} ${replies === 1 ? 'reply' : 'replies'}` : ''}</span>
          <span style={{ fontSize: 13, lineHeight: 1.4, whiteSpace: 'normal', textWrap: 'pretty' }}>{comment.text}</span>
        </button>
        <ChromeButton label={comment.resolved ? 'Reopen comment' : 'Resolve comment'} icon="resolve" pressed={comment.resolved}
          disabled={!resolve.enabled} onPress={() => { void resolve.run({ id: comment.id, value: !comment.resolved }); }} />
      </div>;
    })}
  </>;
}

type ViewState = { zoom: number; ruler: boolean };

export function PagePanel() {
  const { run } = useQuillChrome();
  // `ui.dialog` is a host command outside `commands()`; it works whenever a document is open.
  const dialog = { enabled: useWordCraftCanvas().documentOpen };
  const zoomIn = useCommand('view.zoomIn');
  const zoomOut = useCommand('view.zoomOut');
  const zoom = useCommand('view.zoom');
  const ruler = useCommand('view.ruler');
  const view = useLiveRead(editor => editor.execute('view.state', {}) as Promise<ViewState>);
  const stats = useLiveRead(async editor => {
    const doc = await editor.docInspect({}) as { pages: number; words: number };
    return { pages: doc.pages, words: doc.words };
  });
  const percent = view ? Math.round(view.zoom * 100) : null;
  return <>
    <PanelAction label="Page setup" icon="page" disabled={!dialog.enabled} onPress={() => { void run('ui.dialog', { name: 'pageSetup' }); }} />
    <div className="qf-sep-h" aria-hidden="true" />
    <Stepper label="Zoom" value={percent === null ? '–' : `${percent}%`}
      disabled={!zoomIn.enabled && !zoomOut.enabled} canDecrease={zoomOut.enabled} canIncrease={zoomIn.enabled}
      onStep={direction => { void (direction > 0 ? zoomIn : zoomOut).run({}); }} />
    <div className="qf-row" style={{ gap: 4 }}>
      <ChromeButton label="Fit page width" icon="fitWidth" className="qf-text" disabled={!zoom.enabled}
        onPress={() => { void zoom.run({ value: 'pageWidth' }); }}><span>Page width</span></ChromeButton>
      <ChromeButton label="Actual size, 100 percent" className="qf-text" disabled={!zoom.enabled} pressed={percent === 100}
        onPress={() => { void zoom.run({ value: 100 }); }}><span>100%</span></ChromeButton>
    </div>
    <div className="qf-sep-h" aria-hidden="true" />
    <div className="qf-row qf-row-between">
      <span className="qf-label">Rulers</span>
      {view?.ruler === false
        ? <ChromeButton label="Show rulers" className="qf-text" disabled={!ruler.enabled} onPress={() => { void ruler.run({}); }}><span>Show</span></ChromeButton>
        : <span style={{ fontSize: 13, display: 'inline-flex', alignItems: 'center', gap: 6 }}><Icon name="check" size={16} />Shown</span>}
    </div>
    {stats && <p className="qf-note" style={{ fontVariantNumeric: 'tabular-nums' }}>
      {stats.pages === 1 ? '1 page' : `${stats.pages} pages`}, {stats.words.toLocaleString()} {stats.words === 1 ? 'word' : 'words'}
    </p>}
  </>;
}
