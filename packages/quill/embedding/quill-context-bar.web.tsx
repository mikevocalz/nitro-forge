/**
 * The contents of Quill's contextual bar, one set per selection context.
 * S4's `ContextBar` places the bar beside the selection with a notch; this
 * file decides what it holds. Every control runs a WordCraft command and is
 * disabled when WordCraft reports that command unavailable. Font name and
 * size never appear here; they live in the Type panel.
 */
import { useRef, useState, type ReactNode } from 'react';
import { useWordCraftCanvas, useWordCraftCommand } from './wordcraft-bridge.web';
import { objectRanges, type WordCraftParagraph, type WordCraftSelection } from './wordcraft-selection';
import { ChromeButton, controlRadius, Icon, inputValue } from './quill-chrome.web';
import { useEditorApi, useLiveRead, useQuillChrome } from './quill-live.web';

/** A command bound to one control: live enabled state plus a runner that reports failures. */
export function useCommand(id: string) {
  const command = useWordCraftCommand(id);
  const { run } = useQuillChrome();
  return { enabled: command.enabled, run: (params: object = {}) => run(id, params) };
}

type FormatState = { bold: boolean; italic: boolean; underline: boolean; color: string | null; styleName?: string; style?: string };

/** Text colours offered in the bar: the document's automatic colour and six inks that hold 4.5:1 on white paper. */
const inks = [
  { label: 'Automatic', value: 'auto', swatch: '' },
  { label: 'Graphite', value: '303440', swatch: '#303440' },
  { label: 'Ink blue', value: '1F5872', swatch: '#1F5872' },
  { label: 'Violet', value: '5B42C2', swatch: '#5B42C2' },
  { label: 'Moss', value: '2E6B34', swatch: '#2E6B34' },
  { label: 'Rust', value: 'B0400F', swatch: '#B0400F' },
  { label: 'Crimson', value: 'B3263E', swatch: '#B3263E' },
] as const;

type Mode = { kind: 'tools' } | { kind: 'color' } | { kind: 'link' } | { kind: 'comment' } | { kind: 'reply'; id: number };

// The colour button is replaced by the palette. Keep keyboard navigation inside the new row.
function focusInk(group: HTMLDivElement | null) {
  const row = group as unknown as { querySelector(selector: string): { focus(): void } | null } | null;
  (row?.querySelector('button:enabled[aria-pressed="true"]') ?? row?.querySelector('button:enabled'))?.focus();
}

/** Bar contents for a text range or caret. */
export function TextBarContent({ onOpenStyles }: { onOpenStyles: () => void }) {
  const { focusCanvas } = useQuillChrome();
  const bold = useCommand('format.bold');
  const italic = useCommand('format.italic');
  const underline = useCommand('format.underline');
  const color = useCommand('format.color');
  const link = useCommand('insert.link');
  const comment = useCommand('review.newComment');
  const [mode, setMode] = useState<Mode>({ kind: 'tools' });
  const format = useLiveRead(editor => editor.execute('format.state', {}) as Promise<FormatState>);
  const back = () => { setMode({ kind: 'tools' }); focusCanvas(); };
  if (mode.kind === 'color') {
    return <div ref={focusInk} className="qf-row" role="group" aria-label="Text colour" style={{ gap: 2 }}
      onKeyDown={event => { if (event.key === 'Escape') { event.stopPropagation(); back(); } }}>
      <ChromeButton label="Back to text tools" icon="chevronLeft" onPress={back} />
      {inks.map(ink => <ChromeButton key={ink.value} label={ink.label} pressed={(format?.color ?? 'auto').toUpperCase() === ink.value.toUpperCase()}
        disabled={!color.enabled} onPress={() => { void color.run({ color: ink.value }).then(result => { if (result !== undefined) back(); }); }}>
        <span className="qf-swatch" style={{
          background: ink.swatch || 'linear-gradient(135deg, var(--qf-surface) 45%, var(--qf-muted) 45%, var(--qf-muted) 55%, var(--qf-surface) 55%)',
          // radius-exempt: colour-well
          borderRadius: '50%' }} />
      </ChromeButton>)}
    </div>;
  }
  if (mode.kind === 'link') {
    return <Composer label="Link address" placeholder="https://" submit="Add link" inputMode="url" onClose={back}
      onSubmit={url => link.run({ url })} />;
  }
  if (mode.kind === 'comment') {
    return <Composer label="Comment" placeholder="Add a comment" submit="Comment" onClose={back}
      onSubmit={text => comment.run({ text })} />;
  }
  return <div className="qf-row" style={{ gap: 2 }}>
    <button type="button" className="qf-btn qf-chip" style={controlRadius} aria-label={`Paragraph style: ${format?.styleName ?? 'Unknown'}. Open styles`}
      title="Paragraph style" onClick={onOpenStyles}>
      <span>{format?.styleName ?? 'Style'}</span><Icon name="chevron" />
    </button>
    <span className="qf-sep" aria-hidden="true" />
    <ChromeButton label="Bold" disabled={!bold.enabled} pressed={!!format?.bold} onPress={() => { void bold.run({}).then(focusCanvas); }}>
      <span className="qf-glyph" aria-hidden="true">B</span></ChromeButton>
    <ChromeButton label="Italic" disabled={!italic.enabled} pressed={!!format?.italic} onPress={() => { void italic.run({}).then(focusCanvas); }}>
      <span className="qf-glyph qf-glyph-i" aria-hidden="true">I</span></ChromeButton>
    <ChromeButton label="Underline" disabled={!underline.enabled} pressed={!!format?.underline} onPress={() => { void underline.run({}).then(focusCanvas); }}>
      <span className="qf-glyph qf-glyph-u" aria-hidden="true">U</span></ChromeButton>
    <ChromeButton label="Text colour" icon="textColor" disabled={!color.enabled} expanded={false} onPress={() => setMode({ kind: 'color' })}>
      <span className="qf-color-bar" aria-hidden="true"
        style={{ background: format?.color && format.color !== 'auto' ? '#' + format.color : 'var(--qf-text)' }} />
    </ChromeButton>
    <span className="qf-sep" aria-hidden="true" />
    <ChromeButton label="Link" icon="link" disabled={!link.enabled} onPress={() => setMode({ kind: 'link' })} />
    <ChromeButton label="Comment on selection" icon="comment" disabled={!comment.enabled} onPress={() => setMode({ kind: 'comment' })} />
  </div>;
}

/** Bar contents inside a table. */
export function TableBarContent() {
  const above = useCommand('table.insertRowAbove');
  const below = useCommand('table.insertRowBelow');
  const left = useCommand('table.insertColumnLeft');
  const right = useCommand('table.insertColumnRight');
  const deleteRow = useCommand('table.deleteRow');
  const deleteColumn = useCommand('table.deleteColumn');
  const merge = useCommand('table.merge');
  const split = useCommand('table.split');
  const item = (label: string, icon: Parameters<typeof Icon>[0]['name'], command: ReturnType<typeof useCommand>) =>
    <ChromeButton label={label} icon={icon} disabled={!command.enabled} onPress={() => { void command.run({}); }} />;
  return <div className="qf-row" style={{ gap: 2 }}>
    {item('Insert row above', 'rowAbove', above)}
    {item('Insert row below', 'rowBelow', below)}
    {item('Insert column left', 'colLeft', left)}
    {item('Insert column right', 'colRight', right)}
    <span className="qf-sep" aria-hidden="true" />
    {item('Delete row', 'rowDelete', deleteRow)}
    {item('Delete column', 'colDelete', deleteColumn)}
    <span className="qf-sep" aria-hidden="true" />
    {item('Merge cells', 'merge', merge)}
    {item('Split cell', 'split', split)}
  </div>;
}

/** Bar contents on a tracked insertion or deletion. */
export function ChangeBarContent() {
  const accept = useCommand('review.accept');
  const reject = useCommand('review.reject');
  const next = useCommand('review.nextChange');
  return <div className="qf-row" style={{ gap: 2 }}>
    <ChromeButton label="Accept change" icon="check" className="qf-text" disabled={!accept.enabled}
      onPress={() => { void accept.run({ next: false }); }}><span>Accept</span></ChromeButton>
    <ChromeButton label="Reject change" icon="close" className="qf-text" disabled={!reject.enabled}
      onPress={() => { void reject.run({ next: false }); }}><span>Reject</span></ChromeButton>
    <span className="qf-sep" aria-hidden="true" />
    <ChromeButton label="Next change" icon="next" disabled={!next.enabled} onPress={() => { void next.run({}); }} />
  </div>;
}

/** The comment the selection sits inside, from the paragraph's comment markers. */
async function commentAtSelection(execute: (id: string, params: object) => Promise<unknown>): Promise<number | null> {
  const selection = await execute('document.selection', {}) as WordCraftSelection;
  const result = await execute('document.paragraph', { path: selection.anchor.path }) as { paragraph: WordCraftParagraph };
  const from = Math.min(selection.anchor.off, selection.focus.off);
  const to = Math.max(selection.anchor.off, selection.focus.off);
  const markers = objectRanges(result.paragraph);
  for (const start of markers) {
    if (start.object.type !== 'commentStart' || typeof start.object.id !== 'number') continue;
    const end = markers.find(entry => entry.object.type === 'commentEnd' && entry.object.id === start.object.id && entry.start >= start.end);
    if (end && from >= start.end && to <= end.start) return start.object.id;
  }
  return null;
}

/** Bar contents inside a commented range. */
export function CommentBarContent() {
  const { report, focusCanvas } = useQuillChrome();
  const editor = useEditorApi();
  const reply = useCommand('review.reply');
  const resolve = useCommand('review.resolveComment');
  const [mode, setMode] = useState<Mode>({ kind: 'tools' });
  const execute = (id: string, params: object) => {
    const api = editor();
    return api ? api.execute(id, params) : Promise.reject(new Error('The editor is still opening.'));
  };
  if (mode.kind === 'reply') {
    return <Composer label="Reply" placeholder="Reply to this comment" submit="Reply"
      onClose={() => { setMode({ kind: 'tools' }); focusCanvas(); }}
      onSubmit={text => reply.run({ id: mode.id, text })} />;
  }
  return <div className="qf-row" style={{ gap: 2 }}>
    <ChromeButton label="Reply to comment" icon="reply" className="qf-text" disabled={!reply.enabled}
      onPress={() => {
        commentAtSelection(execute)
          .then(id => { if (id === null) report('Put the caret inside the comment you want to answer.'); else setMode({ kind: 'reply', id }); })
          .catch((cause: unknown) => report(cause instanceof Error ? cause.message : String(cause)));
      }}><span>Reply</span></ChromeButton>
    <ChromeButton label="Resolve comment" icon="resolve" className="qf-text" disabled={!resolve.enabled}
      onPress={() => { void resolve.run({}).then(focusCanvas); }}><span>Resolve</span></ChromeButton>
  </div>;
}

/** Bar contents while an ink tool is active: the ink variants and a way back to writing. */
export function InkBarContent({ mode }: { mode: string }) {
  const { focusCanvas } = useQuillChrome();
  const pen = useCommand('draw.pen');
  const pencil = useCommand('draw.pencil');
  const highlighter = useCommand('draw.highlighter');
  const eraser = useCommand('draw.eraser');
  const write = useCommand('draw.select');
  const tool = (label: string, icon: Parameters<typeof Icon>[0]['name'], id: string, command: ReturnType<typeof useCommand>) =>
    <ChromeButton label={label} icon={icon} pressed={mode === id} disabled={!command.enabled} onPress={() => { void command.run({}).then(focusCanvas); }} />;
  return <div className="qf-row" style={{ gap: 2 }}>
    {tool('Pen', 'ink', 'pen', pen)}
    {tool('Pencil', 'pencil', 'pencil', pencil)}
    {tool('Highlighter', 'highlighter', 'highlighter', highlighter)}
    {tool('Eraser', 'eraser', 'eraser', eraser)}
    <span className="qf-sep" aria-hidden="true" />
    <ChromeButton label="Done drawing" className="qf-text" disabled={!write.enabled} onPress={() => { void write.run({}).then(focusCanvas); }}><span>Done</span></ChromeButton>
  </div>;
}

/** A one-line text entry that replaces the bar's tools until it is sent or cancelled. */
type ComposerProps = {
  label: string; placeholder: string; submit: string; inputMode?: 'url' | 'text';
  onSubmit: (text: string) => Promise<unknown>; onClose: () => void;
};
export function Composer(props: ComposerProps) {
  const id = useWordCraftCanvas().documents.find(doc => doc.active)?.id;
  return <DraftField key={id} {...props} documentId={id} />;
}

function DraftField({ label, placeholder, submit, onSubmit, onClose, inputMode, documentId }: ComposerProps & {
  documentId: number | undefined;
}): ReactNode {
  const { drafts } = useQuillChrome();
  const remember = documentId !== undefined && label !== 'Reply';
  const [text, setText] = useState(() => remember ? drafts.get(documentId)?.get(label) ?? '' : '');
  function edit(value: string) {
    setText(value);
    if (!remember) return;
    const entries = drafts.get(documentId) ?? new Map<string, string>();
    entries.set(label, value);
    drafts.set(documentId, entries);
  }
  function close() {
    if (remember) drafts.get(documentId)?.delete(label);
    onClose();
  }
  const [pending, setPending] = useState(false);
  const sending = useRef(false);
  const input = useRef<HTMLInputElement>(null);
  async function send() {
    const value = text.trim();
    if (!value || sending.current) return;
    sending.current = true;
    setPending(true);
    try {
      const result = await onSubmit(value);
      if (!input.current) {
        if (result !== undefined && remember && drafts.get(documentId)?.get(label) === text) drafts.get(documentId)?.delete(label);
        return;
      }
      // The shell reports command errors and resolves to undefined. Keep the draft for retry.
      if (result !== undefined) close();
      else (input.current as unknown as { focus(): void }).focus();
    } finally {
      sending.current = false;
      setPending(false);
    }
  }
  return <form className="qf-row" style={{ gap: 6, padding: '0 4px' }} aria-busy={pending}
    onSubmit={event => { event.preventDefault(); void send(); }}
    onKeyDown={event => {
      if (event.key !== 'Escape' || (event.nativeEvent as { isComposing?: boolean }).isComposing) return;
      event.stopPropagation();
      event.preventDefault();
      if (!sending.current) close();
    }}>
    <ChromeButton label="Cancel" icon="close" disabled={pending} onPress={close} />
    <input className="qf-field" style={controlRadius} aria-label={label} placeholder={placeholder} value={text} autoFocus inputMode={inputMode}
      ref={input} readOnly={pending} onChange={event => edit(inputValue(event.currentTarget))} />
    <button type="submit" className="qf-btn qf-primary" style={controlRadius} disabled={pending || !text.trim()}>{submit}</button>
  </form>;
}
