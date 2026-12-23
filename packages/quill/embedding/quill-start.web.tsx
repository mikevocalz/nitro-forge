/** Quill's document library and the File operations backed by the embedded editor. */
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { APP_MARKS, MARK_GROUND } from '@nitro-forge/studio-workspace/apps';
import { useStudioBrand } from '@nitro-forge/studio-workspace/brand';
import { Menu } from '@nitro-forge/studio-workspace/ui';
import { useWordCraftCanvas, useWordCraftFrameRef } from './wordcraft-bridge.web';
import { ChromeButton, clearInput, clickElement, groupSurface, Icon, type IconName, inputFile, inputValue } from './quill-chrome.web';
import { useLiveRead, useQuillChrome } from './quill-live.web';
import { quillExportTargets } from './quill-file-export';
import { DraftLibrary } from './quill-versions.web';
import { readVersion } from './quill-draft-store.web';
import { libraryCss } from './quill-library-style.web';
import { RecoveryOffer, recoveryCss, useRecovery } from '../../studio-workspace/office-web/recovery.web';

/** The Quill launcher glyph from tooling/brand/icon-family.mjs: three set lines and a caret. */
export const QuillName = () => <>{useStudioBrand('quill').name}</>;
export function QuillMark({ size = 28 }: { size?: number }) {
  const { mark } = useStudioBrand('quill');
  if (mark) return <>{mark}</>;
  return <svg className="q-mark" width={size} height={size} viewBox="0 0 1024 1024" aria-hidden="true" focusable="false" style={{ flexShrink: 0 }}>
    <rect width="1024" height="1024" rx="150" fill={MARK_GROUND.bottom} />
    <g transform="translate(-256 -256) scale(1.5)" dangerouslySetInnerHTML={{ __html: APP_MARKS.quill.glyph }} />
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
  return <span className={`ql-cover ql-cover-${id}`} style={{ borderRadius: forgeRadius.sm }} aria-hidden="true">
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

const documentTypes = '.docx,.docm,.dotx,.doc,.odt,.rtf,.md,.markdown,.txt,.html,.htm';
type PageId = 'home' | 'info' | 'export' | 'options';
type FileAction = { id: string; title: string; command?: string; page?: PageId; document?: boolean };
const fileActions: FileAction[] = [
  { id: 'info', title: 'Document information', page: 'info', document: true },
  { id: 'save', title: 'Save', command: 'file.save', document: true },
  { id: 'saveAs', title: 'Save as', command: 'file.saveAs', document: true },
  { id: 'print', title: 'Print', command: 'file.print', document: true },
  { id: 'export', title: 'Export', page: 'export', document: true },
  { id: 'close', title: 'Close document', command: 'file.close', document: true },
  { id: 'options', title: 'Options', page: 'options' },
];

export function StartScreen({ leading, trailing, startupNotice }: {
  leading?: ReactNode;
  trailing?: ReactNode;
  startupNotice?: ReactNode;
}) {
  const { theme, run, report, autoSave } = useQuillChrome();
  const recovery = useRecovery('quill');
  const canvas = useWordCraftCanvas();
  const [page, setPage] = useState<PageId>('home');
  const [dropping, setDropping] = useState(false);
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
  const closed = recent?.filter(item => !canvas.documents.some(doc => doc.path === item.path));
  const picker = useRef<HTMLInputElement>(null);
  const opening = useRef(false);
  const [busy, setBusy] = useState<string | null>(null);
  const disabled = !canvas.ready || !!busy;
  async function openVersion(id: string, title: string) {
    const version = await readVersion(id);
    if (!version) throw new Error('This version is no longer available. Choose another saved version.');
    const stem = title.replace(/[\\/:*?"<>|]/g, '').replace(/\.docx$/i, '').replace(/ \(recovered( \d+)?\)$/, '').trim() || 'Untitled';
    let path = `${stem} (recovered).docx`;
    for (let n = 2; canvas.documents.some(doc => doc.path === path); n++) path = `${stem} (recovered ${n}).docx`;
    return run('file.open', { path, data: toBase64(version.bytes) });
  }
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
  function openFile(file: Blob & { name: string }) {
    if (!documentTypes.split(',').some(extension => file.name.toLowerCase().endsWith(extension))) {
      report('Choose a Word, OpenDocument, RTF, Markdown, text or HTML file.');
      return;
    }
    void openDocument(file.name, async () => run('file.open', { path: file.name, data: toBase64(await file.arrayBuffer()) }));
  }
  function chooseAction(id: string) {
    const action = fileActions.find(item => item.id === id);
    if (!action || disabled || (action.document && !canvas.documentOpen)) return;
    if (action.page) { setPage(action.page); return; }
    if (!action.command) return;
    if (id === 'print') setPrinting(true);
    void run(action.command).then(result => { if (id === 'print' && result === undefined) setPrinting(false); });
  }
  // An empty action list disables the menu trigger. Opening a list of disabled
  // items during startup lets WordCraft take focus and swallow Escape.
  const actions = disabled ? [] : fileActions.map(action => ({
    id: action.id, title: action.title, disabled: !!action.document && !canvas.documentOpen,
  }));
  if (printing) return <div className="qf" style={{ position: 'absolute', left: 16, bottom: 16, zIndex: 40 }}>
    <ChromeButton label="Back to File" icon="back" className="qf-text" onPress={() => { setPrinting(false); setPage('home'); }}>
      <span>Back to File</span></ChromeButton>
  </div>;
  const newDocument = (id: string, title: string) => void openDocument(title, () => run('file.new', { template: id }));
  return <section aria-label="Document library" className="ql" data-theme={theme} data-dropping={dropping}
    onDragOver={event => {
      const transfer = event.dataTransfer as unknown as { types: readonly string[]; dropEffect: string };
      if (!transfer.types.includes('Files')) return;
      event.preventDefault();
      transfer.dropEffect = disabled ? 'none' : 'copy';
      setDropping(!disabled);
    }}
    onDragLeave={event => {
      if (!(event.currentTarget as unknown as { contains(target: unknown): boolean }).contains(event.relatedTarget)) setDropping(false);
    }}
    onDrop={event => {
      event.preventDefault();
      setDropping(false);
      if (disabled) return;
      const { files } = event.dataTransfer as unknown as { files: ArrayLike<Blob & { name: string }> };
      if (files.length !== 1 || !files[0]) { report('Drop one document at a time.'); return; }
      openFile(files[0]);
    }}>
    <style>{libraryCss + recoveryCss}</style>
    <header className="ql-header"><div className="ql-wrap ql-mast">
      <div className="ql-lockup">{leading}<QuillMark /><span><QuillName /></span></div>
      <div className="ql-utilities">
        {trailing}
        <Menu title="File actions" triggerLabel="File actions" actions={actions} onAction={chooseAction}>
          <span className="ql-menu-trigger" style={{ borderRadius: forgeRadius.sm }}><span aria-hidden="true">•••</span></span>
        </Menu>
      </div>
    </div></header>
    <RecoveryOffer items={recovery.items} disabled={disabled} discard={recovery.discard}
      open={item => void openDocument(item.title, async () => {
        const result = await openVersion(item.id, item.title);
        if (result !== undefined) { await autoSave.adopt(item.docKey, item.timestamp); recovery.take(item); }
        return result;
      })} />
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
        {canvas.documents.length > 0 && <section className="ql-block ql-session" aria-labelledby="ql-open">
          <h2 id="ql-open">Open documents</h2>
          <ul className="ql-recent-list">{canvas.documents.map(doc => {
            const name = doc.path?.split(/[\\/]/).at(-1) || doc.title;
            return <li key={doc.id}>
              <button type="button" disabled={disabled} aria-current={doc.active ? 'true' : undefined}
                onClick={() => void openDocument(name, () => run('view.switchWindows', { id: doc.id }))}>
                <Icon name="file" size={20} />
                <span>{name}<small>{doc.dirty ? 'Unsaved changes' : doc.path ? 'No changes' : 'Not saved yet'}</small></span>
                {doc.active && <Icon name="check" size={20} />}
              </button>
            </li>;
          })}</ul>
          <p>Save your changes before closing this tab.</p>
        </section>}
        <DraftLibrary disabled={disabled} restore={({ id, title }) => void openDocument(title, () => openVersion(id, title))} />
        <section className="ql-block" aria-labelledby="ql-templates"><h2 id="ql-templates">Templates</h2>
          <ul className="ql-templates">{templates.map(template => <li key={template.id}>
            <button type="button" className="ql-template" style={{ borderRadius: forgeRadius.sm }} disabled={disabled} aria-label={`New ${template.label} document`}
              onClick={() => newDocument(template.id, template.label)}>
              <TemplateCover id={template.id} />
              <span className="ql-card-name">{busy === template.label ? 'Opening…' : template.label}</span>
              <span className="ql-card-detail">{template.detail}</span>
            </button>
          </li>)}</ul>
        </section>
        {canvas.ready && (!canvas.documents.length || !!closed?.length) && <section className="ql-block ql-recent" aria-labelledby="ql-recent"><h2 id="ql-recent">Recent documents</h2>
          {closed?.length ? <ul className="ql-recent-list">{closed.map(item => <li key={item.path}>
            <button type="button" disabled={disabled} aria-label={`Choose ${item.name} from this device`}
              onClick={() => clickElement(picker.current)}>
              <Icon name="file" size={20} /><span>{item.name}<small>Choose file from this device</small></span>
            </button></li>)}</ul>
          : <div className="ql-empty"><Icon name="file" size={24} />
            <span>{recent ? 'No recent documents' : 'Loading recent documents…'}</span></div>}
        </section>}
      </> : <section className="ql-file-page">
        <ChromeButton label="Back to documents" icon="back" className="qf-text" onPress={() => setPage('home')}><span>Documents</span></ChromeButton>
        {page === 'info' && <InfoPage />}
        {page === 'export' && <ExportPage />}
        {page === 'options' && <OptionsPage />}
      </section>}
      <input ref={picker} type="file" hidden accept={documentTypes}
        onChange={event => {
          const file = inputFile(event.currentTarget);
          clearInput(event.currentTarget);
          if (file) openFile(file);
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

function ExportPage() {
  const { palette, run } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const targets = quillExportTargets(canvas.title, canvas.documents.find(doc => doc.active)?.path);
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
