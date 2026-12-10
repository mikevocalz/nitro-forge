/** Quill's document library and the File operations backed by the embedded editor. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { Menu } from '@nitro-forge/studio-workspace/ui';
import { useWordCraftCanvas, useWordCraftFrameRef } from './wordcraft-bridge.web';
import { ChromeButton, clearInput, clickElement, groupSurface, Icon, type IconName, inputFile, inputValue } from './quill-chrome.web';
import { useLiveRead, useQuillChrome } from './quill-live.web';
import { quillExportTargets } from './quill-file-export';
import { libraryCss } from './quill-library-style.web';

/** The Quill launcher glyph from tooling/brand/icon-family.mjs: three set lines and a caret. */
export function QuillMark({ size = 36 }: { size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}>
    <rect width="32" height="32" rx="4" fill="#1C1F25" />
    <g fill="#4F77E8"><rect x="7" y="9" width="18" height="3" rx=".6" />
      <rect x="7" y="14.5" width="18" height="3" rx=".6" /><rect x="7" y="20" width="10" height="3" rx=".6" /></g>
    <rect x="19" y="19" width="2" height="5" rx=".4" fill="#E6E8EC" />
  </svg>;
}

const templates = [
  { id: 'sample', label: 'Studio handbook', detail: 'Headings, lists and a table' },
  { id: 'letter', label: 'Letter', detail: 'Personal correspondence' },
  { id: 'resume', label: 'Résumé', detail: 'Experience and education' },
  { id: 'report', label: 'Report', detail: 'Findings and recommendations' },
] as const;
type TemplateId = typeof templates[number]['id'];

/** Typographic cover specimens. The names and section titles come from each bundled template. */
function TemplateCover({ id }: { id: TemplateId }) {
  return <span className={`ql-cover ql-cover-${id}`} aria-hidden="true">
    {id === 'sample' && <span className="ql-sheet ql-handbook">
      <small>Spring edition</small><strong>The Open<br />Studio<br /><em>Handbook</em></strong>
      <i className="ql-rule" /><small>Why share a studio?</small>
    </span>}
    {id === 'letter' && <span className="ql-sheet ql-letter">
      <strong>Your Name</strong><i className="ql-rule" /><small>Recipient Name<br />Street Address</small>
      <em>Dear Recipient,</em><i className="ql-lines" /><small>Sincerely,</small>
    </span>}
    {id === 'resume' && <span className="ql-sheet ql-resume">
      <strong>Alex<br />Rivera</strong><small>Illustrator</small><i className="ql-rule" />
      <b>Experience</b><i className="ql-lines" /><b>Education</b>
    </span>}
    {id === 'report' && <span className="ql-sheet ql-report">
      <small>Summary</small><i className="ql-rule" /><strong>Report<br /><em>Title</em></strong>
      <b>Findings</b><i className="ql-lines" />
    </span>}
  </span>;
}

type Recent = { path: string; name: string };
function readRecent(entries: unknown): Recent[] {
  if (!Array.isArray(entries)) return [];
  return entries.flatMap(entry => {
    const path = typeof entry === 'string' ? entry
      : entry && typeof entry === 'object' && typeof (entry as { path?: unknown }).path === 'string' ? (entry as { path: string }).path : null;
    if (!path) return [];
    return [{ path, name: path.split(/[\\/]/).pop() || path }];
  }).slice(0, 12);
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

type PageId = 'home' | 'info' | 'recover' | 'export' | 'options';
type FileAction = { id: string; title: string; command?: string; page?: PageId; document?: boolean };
const fileActions: FileAction[] = [
  { id: 'info', title: 'Document information', page: 'info', document: true },
  { id: 'save', title: 'Save', command: 'file.save', document: true },
  { id: 'saveAs', title: 'Save as', command: 'file.saveAs', document: true },
  { id: 'print', title: 'Print', command: 'file.print', document: true },
  { id: 'export', title: 'Export', page: 'export', document: true },
  { id: 'close', title: 'Close document', command: 'file.close', document: true },
  { id: 'recover', title: 'Recover documents', page: 'recover' },
  { id: 'options', title: 'Options', page: 'options' },
];

export function StartScreen({ leading, trailing, startupNotice, onOpenAllTools }: {
  leading?: ReactNode;
  trailing?: ReactNode;
  startupNotice?: ReactNode;
  onOpenAllTools?: () => void;
}) {
  const { theme, run, report } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const [page, setPage] = useState<PageId>('home');
  const [printing, setPrinting] = useState(false);
  const frame = useWordCraftFrameRef();
  useEffect(() => {
    const element = frame.current as unknown as { inert: boolean } | null;
    if (!element || printing) return;
    const wasInert = element.inert;
    element.inert = true;
    return () => { element.inert = wasInert; };
  }, [frame, printing]);
  const recent = useLiveRead(async editor => readRecent(((await editor.uiInspect({})) as { ui?: { recent?: unknown } }).ui?.recent), canvas.ready);
  const picker = useRef<HTMLInputElement>(null);
  const opening = useRef(false);
  const [busy, setBusy] = useState<string | null>(null);
  const disabled = !canvas.ready || !!busy;
  async function openDocument(label: string, open: () => Promise<unknown>) {
    if (!canvas.ready || opening.current) return;
    opening.current = true;
    setBusy(label);
    try {
      const result = await open();
      if (result !== undefined) await run('ui.tab', { tab: 'Home' });
    } catch (cause) {
      report(cause instanceof Error ? cause.message : `Could not open ${label}.`);
    } finally { opening.current = false; setBusy(null); }
  }
  function chooseAction(id: string) {
    if (id === 'complete') { onOpenAllTools?.(); return; }
    const action = fileActions.find(item => item.id === id);
    if (!action || !canvas.ready || (action.document && !canvas.documentOpen)) return;
    if (action.page) { setPage(action.page); return; }
    if (!action.command) return;
    if (id === 'print') setPrinting(true);
    void run(action.command).then(result => { if (id === 'print' && result === undefined) setPrinting(false); });
  }
  const actions = fileActions.map(action => ({ id: action.id, title: action.title, disabled: disabled || (!!action.document && !canvas.documentOpen) }));
  if (onOpenAllTools) actions.push({ id: 'complete', title: 'All WordCraft tools', disabled });
  if (printing) return <div className="qf" style={{ position: 'absolute', left: 16, bottom: 16, zIndex: 40 }}>
    <ChromeButton label="Back to File" icon="back" className="qf-text" onPress={() => { setPrinting(false); setPage('home'); }}>
      <span>Back to File</span></ChromeButton>
  </div>;
  const newDocument = (id: string, title: string) => void openDocument(title, () => run('file.new', { template: id }));
  return <section aria-label="Document library" className="ql" data-theme={theme}>
    <style>{libraryCss}</style>
    <header className="ql-header"><div className="ql-wrap ql-mast">
      <div className="ql-lockup"><QuillMark /><span>Quill</span></div>
      <div className="ql-utilities">
        {leading}{trailing}
        <Menu title="File actions" triggerLabel="File actions" actions={actions} onAction={chooseAction}>
          <span className="ql-menu-trigger"><span aria-hidden="true">•••</span></span>
        </Menu>
      </div>
    </div></header>
    <main className="ql-main ql-wrap">
      {startupNotice}
      {page === 'home' ? <>
        {canvas.documentOpen && <ChromeButton label="Back to document" icon="back" className="qf-text" onPress={() => void run('ui.tab', { tab: 'Home' })}>
          <span>Back to document</span></ChromeButton>}
        <div className="ql-title-row"><h1>Documents</h1>
          <div className="ql-actions">
            <ChromeButton label="New blank document" className="ql-button ql-primary" icon="plus" disabled={disabled}
              onPress={() => newDocument('blank', 'Blank document')}><span>{busy === 'Blank document' ? 'Opening…' : 'New document'}</span></ChromeButton>
            <ChromeButton label="Open a file from this device" className="ql-button ql-secondary" icon="folder" disabled={disabled}
              onPress={() => clickElement(picker.current)}><span>Open file</span></ChromeButton>
          </div>
        </div>
        <section className="ql-block" aria-labelledby="ql-templates"><h2 id="ql-templates">Templates</h2>
          <ul className="ql-templates">{templates.map(template => <li key={template.id}>
            <button type="button" className="ql-template" disabled={disabled} aria-label={`New ${template.label} document`}
              onClick={() => newDocument(template.id, template.label)}>
              <TemplateCover id={template.id} />
              <span className="ql-card-name">{busy === template.label ? 'Opening…' : template.label}</span>
              <span className="ql-card-detail">{template.detail}</span>
            </button>
          </li>)}</ul>
        </section>
        {canvas.ready && <section className="ql-block ql-recent" aria-labelledby="ql-recent"><h2 id="ql-recent">Recent documents</h2>
          {recent?.length ? <ul className="ql-recent-list">{recent.map(item => <li key={item.path}>
            <button type="button" disabled={disabled} aria-label={`Open ${item.name}`}
              onClick={() => void openDocument(item.name, () => run('file.open', { path: item.path }))}>
              <Icon name="file" size={20} /><span>{item.name}</span>
            </button></li>)}</ul>
          : <div className="ql-empty"><Icon name="file" size={24} />
            <span>{recent ? 'No recent documents' : 'Loading recent documents…'}</span></div>}
        </section>}
      </> : <section className="ql-file-page">
        <ChromeButton label="Back to documents" icon="back" className="qf-text" onPress={() => setPage('home')}><span>Documents</span></ChromeButton>
        {page === 'info' && <InfoPage />}
        {page === 'recover' && <RecoverPage />}
        {page === 'export' && <ExportPage />}
        {page === 'options' && <OptionsPage />}
      </section>}
      <input ref={picker} type="file" hidden accept=".docx,.docm,.dotx,.doc,.odt,.rtf,.md,.markdown,.txt,.html,.htm"
        onChange={event => {
          const file = inputFile(event.currentTarget);
          clearInput(event.currentTarget);
          if (file) void openDocument(file.name, async () => run('file.open', { path: file.name, data: toBase64(await file.arrayBuffer()) }));
        }} />
    </main>
  </section>;
}

/** Facts from `file.info`: pages, words, paragraphs, comments and the document's properties. */
function InfoPage() {
  const { palette } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const info = useLiveRead(editor => editor.execute('file.info', {}) as Promise<{
    pages?: number; words?: number; paragraphs?: number; comments?: number; path?: string | null; dirty?: boolean;
    properties?: Record<string, string>;
  }>);
  const props = info?.properties ?? {};
  const rows: [string, string][] = [
    ['Pages', String(info?.pages ?? '–')], ['Words', String(info?.words ?? '–')], ['Paragraphs', String(info?.paragraphs ?? '–')],
    ['Comments', String(info?.comments ?? '–')], ['Location', info?.path ?? 'Not saved yet'],
    ['Author', props.creator || '–'], ['Last modified by', props.lastModifiedBy || '–'], ['Created', props.created || '–'], ['Modified', props.modified || '–'],
  ];
  return <>
    <h1>{canvas.title ?? 'Info'}</h1>
    <dl style={{ margin: 0, display: 'grid', gridTemplateColumns: 'max-content 1fr', columnGap: 32, rowGap: 12, maxWidth: 560, fontSize: 14 }}>
      {rows.map(([label, value]) => <div key={label} style={{ display: 'contents' }}>
        <dt style={{ color: palette.muted }}>{label}</dt>
        <dd style={{ margin: 0, color: palette.text, fontVariantNumeric: 'tabular-nums', overflowWrap: 'anywhere' }}>{value}</dd>
      </div>)}
    </dl>
  </>;
}

/** Documents WordCraft can recover after an unexpected close (`file.recover`). */
function RecoverPage() {
  const state = useLiveRead(editor => editor.execute('file.recover', {}) as Promise<{ documents?: { name?: string; path?: string; title?: string }[]; error?: string | null }>);
  const documents = state?.documents ?? [];
  return <>
    <h1>Recover</h1>
    {documents.length
      ? <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, maxWidth: 640 }}>
        {documents.map((entry, index) => <li key={index} className="qf-row" style={{ fontSize: 14 }}><Icon name="file" />{entry.title ?? entry.name ?? entry.path ?? 'Unsaved document'}</li>)}
      </ul>
      : <p className="qf-note" style={{ maxWidth: 440, margin: 0, fontSize: 13 }}>
        Nothing to recover. If Quill closes before you save, the unsaved document appears here the next time you open it.
      </p>}
    {state?.error && <p className="qf-alert" style={{ marginTop: 12 }}>{state.error}</p>}
  </>;
}

function ExportPage() {
  const { palette, run } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const targets = quillExportTargets(canvas.title);
  const options: { id: string; label: string; detail: string; icon: IconName; params: object }[] = [
    { id: targets.docx.command, label: 'Word document', detail: `${targets.docx.path}, for Word, Pages and Google Docs`, icon: 'file', params: targets.docx.params },
    { id: targets.pdf.command, label: 'PDF', detail: `${targets.pdf.path}, laid out exactly as printed`, icon: 'export', params: targets.pdf.params },
  ];
  return <>
    <h1>Export</h1>
    <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 8 }}>
      {options.map(option => <li key={option.id}>
        <button type="button" className="qf-btn qf-list-btn" style={{ ...groupSurface(palette), borderStyle: 'solid', borderRadius: forgeRadius.md, padding: '12px 14px', alignItems: 'center' }}
          onClick={() => { void run(option.id, option.params); }}>
          <Icon name={option.icon} />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2 }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{option.label}</span>
            <span style={{ fontSize: 12, color: palette.muted }}>{option.detail}</span>
          </span>
        </button>
      </li>)}
    </ul>
  </>;
}

type Options = { author?: string; checkSpelling?: boolean; markGrammar?: boolean; ignoreUppercase?: boolean; ignoreNumbers?: boolean; typingReplacesSelection?: boolean };

/** WordCraft's editing options (`file.options`), read and written with the same keys. */
function OptionsPage() {
  const { palette, run } = useQuillChrome();
  const [key, setKey] = useState(0);
  const options = useLiveRead(editor => editor.execute('file.options', {}) as Promise<Options>, true, String(key));
  const [author, setAuthor] = useState<string | null>(null);
  const set = (change: Options) => { void run('file.options', change).then(() => setKey(value => value + 1)); };
  const toggles: [keyof Options, string][] = [
    ['checkSpelling', 'Check spelling as you type'], ['markGrammar', 'Mark grammar errors as you type'],
    ['ignoreUppercase', 'Ignore words in uppercase'], ['ignoreNumbers', 'Ignore words that contain numbers'],
    ['typingReplacesSelection', 'Typing replaces selected text'],
  ];
  return <>
    <h1>Options</h1>
    <form style={{ display: 'flex', flexDirection: 'column', gap: 18, maxWidth: 520 }} onSubmit={event => {
      event.preventDefault();
      if (author !== null) set({ author: author.trim() });
    }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
        <span className="qf-label">Your name on comments and tracked changes</span>
        <span className="qf-row">
          <input className="qf-field" style={{ borderRadius: forgeRadius.sm, flex: 1 }} value={author ?? options?.author ?? ''}
            onChange={event => setAuthor(inputValue(event.currentTarget))} />
          <button type="submit" className="qf-btn qf-primary" style={{ borderRadius: forgeRadius.sm }}
            disabled={author === null || author.trim() === (options?.author ?? '')}>Save name</button>
        </span>
      </label>
      <fieldset style={{ border: 0, margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 2 }}>
        <legend className="qf-label" style={{ marginBottom: 6 }}>Proofing and typing</legend>
        {toggles.map(([name, label]) => <label key={name} className="qf-row" style={{ cursor: 'pointer', fontSize: 14 }}>
          <input type="checkbox" checked={options?.[name] === true} disabled={!options}
            style={{ width: 20, height: 20, accentColor: palette.accent }}
            onChange={event => set({ [name]: (event.currentTarget as unknown as { checked: boolean }).checked })} />
          <span>{label}</span>
        </label>)}
      </fieldset>
    </form>
  </>;
}
