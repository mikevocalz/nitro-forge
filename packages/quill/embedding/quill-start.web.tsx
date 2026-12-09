/**
 * Quill's File view. It covers WordCraft's own File view whenever WordCraft
 * reports it (`uiInspect().ui.backstage`) and keeps WordCraft's order: Home,
 * New, Open, Info, Recover, Save, Save as, Print, Export, Close and Options.
 * Every action runs a WordCraft command:
 * - a template: `file.new {template}` with WordCraft's bundled `blank`,
 *   `sample` (the studio handbook), `letter` and `resume`, then
 *   `ui.tab {tab: "Home"}` to leave the File view;
 * - Open: the browser's file picker, then `file.open {path, data}`; a recent
 *   file: `file.open {path}` from `uiInspect().ui.recent`;
 * - Info, Recover and Options read `file.info`, `file.recover` and
 *   `file.options`; Options writes back with `file.options` and the same keys;
 * - Save, Save as, Close: `file.save`, `file.saveAs`, `file.close`; Export:
 *   `file.save` (Word) or `file.exportPdf {path}`;
 * - Print: `file.print`, which draws WordCraft's own print page; Quill steps
 *   aside and leaves a way back.
 * Page thumbnails are WordCraft's own renders of each template, cut from its
 * start screen with `screenshot({region})`. Where that capture fails the page
 * shows the template's name set on a blank page instead of a picture.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { useWordCraftCanvas } from './wordcraft-bridge.web';
import { ChromeButton, clearInput, clickElement, controlRadius, groupSurface, Icon, inputFile, inputValue, type IconName } from './quill-chrome.web';
import { useEditorApi, useLiveRead, useQuillChrome } from './quill-live.web';

const templates = [
  { id: 'blank', label: 'Blank', detail: 'An empty page' },
  { id: 'sample', label: 'Studio handbook', detail: 'Headings, a list and a table' },
  { id: 'letter', label: 'Letter', detail: 'Sender, date and a short letter' },
  { id: 'resume', label: 'Résumé', detail: 'Experience, education and skills' },
] as const;

/**
 * Where WordCraft 0.20.2 draws each template's page on its start screen, in
 * points: a 200 pt navigation column, cards on a 152 pt pitch from x 262,
 * rows 226 pt apart from y 89, each page 128 by 166 pt. Measured in a browser
 * on 2026-12-09 at 1376 and 834 pt wide.
 */
function thumbnailRegion(index: number, windowWidth: number): [number, number, number, number] {
  const columns = Math.max(1, Math.floor((windowWidth - 286) / 152));
  const x = 262 + (index % columns) * 152;
  const y = 89 + Math.floor(index / columns) * 226;
  return [x, y, x + 128, y + 166];
}

type Shot = { base64?: string; mime?: string };

/** Captures WordCraft's template thumbnails while its start screen is drawn behind this one. */
function useTemplateThumbnails(active: boolean, windowWidth: number | null, theme: string): Record<string, string> {
  const editor = useEditorApi();
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!active || !windowWidth) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    // WordCraft paints its start screen, and repaints it after a theme change, a few frames after it reports it.
    const capture = async (attempt: number) => {
      const api = editor();
      const next: Record<string, string> = {};
      if (api?.screenshot) {
        for (const [index, template] of templates.entries()) {
          try {
            const shot = await api.screenshot({ region: thumbnailRegion(index, windowWidth) }) as Shot;
            if (shot.base64) next[template.id] = `data:${shot.mime ?? 'image/png'};base64,${shot.base64}`;
          } catch { /* Keep the typeset page for this template. */ }
        }
      }
      if (cancelled) return;
      if (Object.keys(next).length === templates.length || attempt >= 4) setThumbs(next);
      else timer = setTimeout(() => void capture(attempt + 1), 700);
    };
    timer = setTimeout(() => void capture(0), 600);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, windowWidth, theme]);
  return thumbs;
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

const pageRatio = 11 / 8.5;

/** A page as it would print: the template's own render, or its name set on an empty page. */
function PageThumb({ src, label, width }: { src: string | undefined; label: string; width: number }) {
  const { palette } = useQuillChrome();
  const style: CSSProperties = {
    width, height: Math.round(width * pageRatio), background: palette.paper, overflow: 'hidden',
    boxShadow: '0 0 0 1px #1B1D211F, 0 1px 2px #1B1D2124, 0 10px 24px -8px #1B1D2147',
    display: 'block', transition: 'transform 180ms cubic-bezier(0.16,1,0.3,1), box-shadow 180ms ease-out',
  };
  if (src) return <img src={src} alt="" width={width} height={Math.round(width * pageRatio)} style={{ ...style, objectFit: 'cover', outline: '1px solid #0000001a', outlineOffset: -1 }} />;
  return <span style={{ ...style, padding: width * 0.12, color: palette.paperInk }} aria-hidden="true">
    <span style={{ fontSize: Math.max(11, width * 0.085), fontWeight: 600, display: 'block' }}>{label}</span>
  </span>;
}

type PageId = 'home' | 'new' | 'open' | 'info' | 'recover' | 'export' | 'options';
type NavItem = { id: string; label: string; icon: IconName; page?: PageId; command?: string; needsDocument?: boolean };

/** WordCraft's File view, in its order. Pages render here; commands run straight away. */
const nav: readonly NavItem[] = [
  { id: 'home', label: 'Home', icon: 'home', page: 'home' },
  { id: 'new', label: 'New', icon: 'plus', page: 'new' },
  { id: 'open', label: 'Open', icon: 'folder', page: 'open' },
  { id: 'info', label: 'Info', icon: 'info', page: 'info', needsDocument: true },
  { id: 'recover', label: 'Recover', icon: 'recover', page: 'recover' },
  { id: 'save', label: 'Save', icon: 'save', command: 'file.save', needsDocument: true },
  { id: 'saveAs', label: 'Save as', icon: 'saveAs', command: 'file.saveAs', needsDocument: true },
  { id: 'print', label: 'Print', icon: 'print', command: 'file.print', needsDocument: true },
  { id: 'export', label: 'Export', icon: 'export', page: 'export', needsDocument: true },
  { id: 'close', label: 'Close', icon: 'close', command: 'file.close', needsDocument: true },
  { id: 'options', label: 'Options', icon: 'options', page: 'options' },
];

function greeting(now = new Date()): string {
  const hour = now.getHours();
  return hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
}

/** The File view. Covers WordCraft's own File view; Print hands over to WordCraft's print page. */
export function StartScreen({ leading }: { leading?: ReactNode }) {
  const { palette, theme, run, report } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const [page, setPage] = useState<PageId>('home');
  const [printing, setPrinting] = useState(false);
  const thumbs = useTemplateThumbnails(canvas.backstage && canvas.ready && !printing, canvas.window?.width ?? null, theme);
  const recent = useLiveRead(async editor => readRecent(((await editor.uiInspect({})) as { ui?: { recent?: unknown } }).ui?.recent));
  const picker = useRef<HTMLInputElement>(null);
  const [width, setWidth] = useState(1024);
  const [busy, setBusy] = useState<string | null>(null);
  const wide = width >= 900;
  const thumbWidth = width >= 1200 ? 160 : width >= 760 ? 136 : 120;
  const hasDocument = canvas.documentOpen;

  const start = async (label: string, open: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(label);
    try {
      const result = await open();
      if (result !== undefined) await run('ui.tab', { tab: 'Home' });
    } finally { setBusy(null); }
  };
  const openFile = async (file: Blob & { name: string }) => {
    try {
      const data = toBase64(await file.arrayBuffer());
      await start(file.name, () => run('file.open', { path: file.name, data }));
    } catch (cause) {
      report(`${file.name} could not be read. ${cause instanceof Error ? cause.message : ''}`.trim());
    }
  };
  const choose = (item: NavItem) => {
    if (item.page) { setPage(item.page); return; }
    if (!item.command) return;
    if (item.id === 'print') setPrinting(true);
    void run(item.command, {}).then(result => { if (result === undefined && item.id === 'print') setPrinting(false); });
  };

  // Print is WordCraft's own page; Quill steps aside and offers the way back.
  if (printing) return <div className="qf" style={{ position: 'absolute', left: 16, bottom: 16, zIndex: 40 }}>
    <ChromeButton label="Back to File" icon="back" className="qf-text" onPress={() => { setPrinting(false); setPage('home'); }}
      title="Leave printing and return to File"><span>Back to File</span></ChromeButton>
  </div>;

  const templatesRow = <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: width >= 760 ? 28 : 18 }}>
    {templates.map(template => <li key={template.id}>
      <button type="button" className="qf-start-card" disabled={!canvas.ready || !!busy}
        aria-label={`New ${template.label} document. ${template.detail}`}
        onClick={() => { void start(template.label, () => run('file.new', { template: template.id })); }}
        style={{ appearance: 'none', border: 0, background: 'transparent', padding: 0, margin: 0, cursor: 'pointer', color: palette.text,
          display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12, font: 'inherit', textAlign: 'left', borderRadius: forgeRadius.sm }}>
        <PageThumb src={thumbs[template.id]} label={template.label} width={thumbWidth} />
        <span style={{ display: 'flex', flexDirection: 'column', gap: 2, width: thumbWidth }}>
          <span style={{ fontSize: 14, fontWeight: 600 }}>{busy === template.label ? 'Opening…' : template.label}</span>
          <span style={{ fontSize: 12, color: palette.muted, lineHeight: 1.35 }}>{template.detail}</span>
        </span>
      </button>
    </li>)}
  </ul>;

  const recentList = recent && recent.length
    ? <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, maxWidth: 640 }}>
      {recent.map(item => <li key={item.path}>
        <button type="button" className="qf-btn qf-list-btn" style={controlRadius} disabled={!!busy} aria-label={`Open ${item.name}`}
          onClick={() => { void start(item.name, () => run('file.open', { path: item.path })); }}>
          <Icon name="file" /><span style={{ fontSize: 14 }}>{item.name}</span>
        </button>
      </li>)}
    </ul>
    : <p className="qf-note" style={{ maxWidth: 420, margin: 0, fontSize: 13 }}>
      Files you open appear here. Choose Open to bring in a Word, OpenDocument, RTF or Markdown file from this device.
    </p>;

  const openButton = <ChromeButton label="Open a file from this device" icon="folder" className="qf-text qf-primary"
    onPress={() => clickElement(picker.current)} disabled={!!busy}
    title="Open a Word, OpenDocument, RTF, Markdown or text file"><span>Browse this device</span></ChromeButton>;

  const heading = (text: string) => <h1 style={{ margin: '0 0 28px', fontSize: 28, lineHeight: 1.15, fontWeight: 650, letterSpacing: '-0.02em', color: palette.text }}>{text}</h1>;
  const subheading = (text: string, top = 40) => <h2 style={{ margin: `${top}px 0 14px`, fontSize: 15, fontWeight: 600, color: palette.text }}>{text}</h2>;

  return <section aria-label="File" className="qf" ref={node => {
    if (node) { const next = (node as unknown as { clientWidth: number }).clientWidth; if (next && next !== width) setWidth(next); }
  }} style={{ position: 'absolute', inset: 0, zIndex: 40, background: palette.desk, display: 'flex', flexDirection: wide ? 'row' : 'column', minHeight: 0 }}>
    <nav aria-label="File" style={{ flex: 'none', padding: wide ? '20px 0 20px 20px' : '12px 12px 0', display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        {hasDocument && <ChromeButton label="Back to document" icon="back" onPress={() => { void run('ui.tab', { tab: 'Home' }); }} />}
        {leading}
      </div>
      <div role="list" style={{ ...groupSurface(palette), borderStyle: 'solid', borderRadius: forgeRadius.md, padding: 4,
        display: 'flex', flexDirection: wide ? 'column' : 'row', overflowX: wide ? 'visible' : 'auto', width: wide ? 208 : 'auto', gap: 2 }}>
        {nav.map((item, index) => <div role="listitem" key={item.id} style={{ display: 'contents' }}>
          {wide && (index === 5 || index === 10) && <span className="qf-sep-h" aria-hidden="true" />}
          <button type="button" className="qf-btn qf-list-btn" aria-current={item.page === page ? 'true' : undefined}
            style={{ borderRadius: forgeRadius.sm, ...(wide ? {} : { width: 'auto', flex: 'none' }) }}
            disabled={(item.needsDocument && !hasDocument) || !!busy} onClick={() => choose(item)}>
            <Icon name={item.icon} /><span style={{ fontSize: 14, fontWeight: item.page === page ? 600 : 500 }}>{item.label}</span>
          </button>
        </div>)}
      </div>
    </nav>
    <div style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: wide ? '44px 52px 56px' : '24px 20px 40px' }}>
      {page === 'home' && <>
        {heading(greeting())}
        {subheading('New', 0)}
        {templatesRow}
        {subheading('Recent', 44)}
        {recentList}
      </>}
      {page === 'new' && <>{heading('New')}{templatesRow}</>}
      {page === 'open' && <>
        {heading('Open')}
        {openButton}
        {subheading('Recent', 36)}
        {recentList}
      </>}
      {page === 'info' && <InfoPage />}
      {page === 'recover' && <RecoverPage />}
      {page === 'export' && <ExportPage />}
      {page === 'options' && <OptionsPage />}
      <input ref={picker} type="file" hidden accept=".docx,.docm,.dotx,.doc,.odt,.rtf,.md,.markdown,.txt,.html,.htm"
        onChange={event => { const file = inputFile(event.currentTarget); clearInput(event.currentTarget); if (file) void openFile(file); }} />
    </div>
  </section>;
}

const pageTitle = (palette: { text: string }, text: string) =>
  <h1 style={{ margin: '0 0 28px', fontSize: 28, lineHeight: 1.15, fontWeight: 650, letterSpacing: '-0.02em', color: palette.text }}>{text}</h1>;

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
    {pageTitle(palette, canvas.title ?? 'Info')}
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
  const { palette } = useQuillChrome();
  const state = useLiveRead(editor => editor.execute('file.recover', {}) as Promise<{ documents?: { name?: string; path?: string; title?: string }[]; error?: string | null }>);
  const documents = state?.documents ?? [];
  return <>
    {pageTitle(palette, 'Recover')}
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
  const name = (canvas.title ?? 'Untitled').replace(/[\\/:*?"<>|]/g, '');
  const options: { id: string; label: string; detail: string; icon: IconName; params: object }[] = [
    { id: 'file.save', label: 'Word document', detail: `${name}.docx, for Word, Pages and Google Docs`, icon: 'file', params: {} },
    { id: 'file.exportPdf', label: 'PDF', detail: `${name}.pdf, laid out exactly as printed`, icon: 'export', params: { path: `${name}.pdf` } },
  ];
  return <>
    {pageTitle(palette, 'Export')}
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
    {pageTitle(palette, 'Options')}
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
