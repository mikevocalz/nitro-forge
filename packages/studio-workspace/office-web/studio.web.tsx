import { useEffect, useRef, useState } from 'react';
import { TabBar } from '@nitro-forge/studio-workspace/ui';
import { tally } from '../../tally/embedding/gridcraft.web';
import { pitch } from '../../pitch/embedding/deckcraft.web';
import { folio, showStyles } from '../../folio/embedding/pdfcraft.web';
import { FolioBand, FolioRail, FolioSide, folioCss } from './folio-tools.web';
import { folioReader } from '../../folio/embedding/pdfcraft-read.web';
import { ChromeButton, Icon, chromeCss, chromeVars, chromePalette, type IconName } from '../../quill/embedding/quill-chrome.web';
import { ribbonCss } from '../../quill/embedding/quill-ribbon.web';
import { useTabInView } from '../../quill/embedding/tab-in-view.web';
import { listVersions, readVersion, type DraftVersion } from '../../quill/embedding/quill-draft-store.web';
import type { Clip, EditAction, OfficeAdapter, OfficeCommand, OfficeTool } from './contract';
import { importCss, importPagesTool, slidesFromPdfTool } from './pdf/import-panel.web';
import { RehearseBar, rehearseCss, rehearseTool } from './rehearse.web';
import { WindowBar, WindowCorner, useToolWindow, windowCss } from './window.web';
import { EditBar, editCss } from './edit.web';
import { TemplateGallery, galleryCss } from './templates/gallery.web';
import { templateFormat } from './templates';
import { ReadAloudBar, ReadAloudButton, readAloudCss, useReadAloud, type ReadSource } from './read-aloud.web';
import { useSession } from './session.web';
import { officeCss } from './style.web';
import { RecoveryOffer, SaveFailed, recoveryCss, useRecovery } from './recovery.web';
import { AppMark } from '../production-web/mark.web';
import { useStudioBrand } from '../src/brand-context';
import { HoldHelp } from '../src/hold-help.web';
import { TABLET_SCALE, useTablet } from '../src/tablet';

const icons: Record<string, IconName> = {
  File: 'file', Home: 'home', Insert: 'insert', Draw: 'ink', Design: 'design', 'Page Layout': 'layout',
  Formulas: 'code', Data: 'table', Review: 'review', View: 'view', Automate: 'options',
  Transitions: 'next', Animations: 'track', 'Slide Show': 'layout', Record: 'comment',
  Edit: 'type', Comment: 'comment', Organize: 'page', Sign: 'write', Forms: 'review',
  'Scan & OCR': 'view', Protect: 'options', Redact: 'highlighter', Convert: 'export',
  'Table Design': 'table', 'Chart Design': 'styles', 'Shape Format': 'design',
};
const documents: Record<OfficeAdapter['id'], { title: string; sample: string; accept: string }> = {
  tally: { title: 'workbook', sample: 'Quarterly Sales Dashboard', accept: '.xlsx,.csv,.tsv,.json' },
  pitch: { title: 'presentation', sample: 'Signal & Form', accept: '.pptx,.deckcraft' },
  folio: { title: 'PDF', sample: 'Field Notes', accept: '.pdf,application/pdf' },
};
type Panel = 'File' | 'Templates' | 'Search commands' | 'Export' | { tool: OfficeTool };
type Props = { studio: OfficeAdapter['id']; base: string; onExit(): void; exitLabel?: string };

export function OfficeStudio({ studio, base, onExit, exitLabel = 'All apps' }: Props) {
  const tablet = useTablet();
  const app: OfficeAdapter = { tally, pitch, folio }[studio];
  const { title, sample, accept } = documents[studio];
  const { frame, state, enabled, toggle, status, error, busy, setError, report, execute, saveFile, removeDraft, recover, failure } = useSession(app, tablet ? TABLET_SCALE : 100);
  const tabRow = useRef<HTMLDivElement>(null);
  useTabInView(tabRow, state?.tab ?? '');
  const magnify = tablet && app.magnify ? TABLET_SCALE / 100 : 1;
  const brand = useStudioBrand(studio);
  const recovery = useRecovery(studio);
  const windows: OfficeTool[] = [...(app.tools ?? []), ...(studio === 'folio' ? [importPagesTool] : studio === 'pitch' ? [rehearseTool, slidesFromPdfTool] : [])];
  const dialog = useRef<HTMLDialogElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const [panel, setPanel] = useState<Panel>();
  const [versions, setVersions] = useState<Omit<DraftVersion, 'bytes'>[]>([]);
  const [commands, setCommands] = useState<OfficeCommand[]>([]);
  const [tools, setTools] = useState(false);
  const [styles, setStyles] = useState(false);
  const [query, setQuery] = useState('');
  const [loading, setLoading] = useState(false);
  const tabs = state?.tabs ?? [];
  const canvas = () => frame.current?.contentWindow;

  function close() {
    dialog.current?.close();
    setPanel(undefined);
    canvas()?.focus();
  }
  function openPanel(next: Panel) {
    setQuery('');
    setCommands([]);
    setPanel(next);
    setError('');
  }
  function act(action: (win: Window) => Promise<unknown>, changes = true) {
    close();
    void execute(action, changes);
  }
  function choose(tab: string) {
    if (busy) return;
    if (tab === 'File') return openPanel('File');
    setTools(true);
    act(win => app.choose(win, tab), false);
  }
  function switchFile(action: (win: Window) => Promise<unknown>) {
    close();
    setTools(false);
    void execute(action, true, true);
  }
  function save(format?: string) {
    close();
    void saveFile(format ?? app.extension);
  }
  function exportFile() {
    if (app.formats) openPanel('Export');
    else if (app.id === 'folio') save();
    else act(win => app.run(win, 'app.exportDialog'), false);
  }
  async function work<T>(action: (win: Window) => Promise<T>, switching = false) {
    let outcome: { value: T } | { error: unknown } | undefined;
    await execute(async win => {
      try { outcome = { value: await action(win) }; }
      catch (error) { outcome = { error }; }
    }, switching, switching);
    if (!outcome) throw new Error(app.name + ' is busy. Finish the open edit or dialog and try again.');
    if ('error' in outcome) throw outcome.error;
    return outcome.value;
  }
  async function openVersion(win: Window, id: string) {
    const version = await readVersion(id, app.id);
    if (!version) throw new Error('This version is no longer available.');
    await app.open(win, version.title + '.' + (app.localExtension ?? app.extension), new Uint8Array(version.bytes));
  }
  const restore = (id: string) => switchFile(win => openVersion(win, id));
  async function remove(docKey: string) {
    if (!window.confirm('Delete all local versions of this ' + title + '?')) return;
    try {
      await removeDraft(docKey);
      setVersions(await listVersions(app.id));
    } catch (e) { report(e); }
  }

  async function editSelection(action: EditAction, clip?: Promise<Clip | undefined>) {
    let result: Clip | void = undefined;
    await execute(async win => { result = await app.edit.run(win, action, await clip); });
    return result as Clip | void;
  }

  // One source per editor window: it keeps the pages it has already read.
  const text = useRef<{ win: Window; source: NonNullable<ReturnType<NonNullable<OfficeAdapter['reader']>>> } | undefined>(undefined);
  const source = () => {
    const win = canvas();
    const open = studio === 'folio' ? (win: Window) => folioReader(win, app) : app.reader;
    if (!win || !open) throw new Error(app.name + ' is still opening.');
    if (text.current?.win !== win) text.current = { win, source: open(win) };
    return text.current.source;
  };
  const reader = useReadAloud({
    ...(studio === 'pitch' && { modes: ['Slide text', 'Speaker notes'] }),
    parts: mode => work(() => source().parts(mode)),
    show: (part, span) => source().show(part, span),
    hide: () => text.current?.source.hide?.(),
  } satisfies ReadSource, setError);
  const marking = reader.state !== 'idle';
  const [marks, setMarks] = useState<[number, number, number, number][]>([]);
  useEffect(() => {
    if (!marking || !text.current?.source.marks) return;
    let live = true, reading = false;
    const timer = setInterval(async () => {
      if (reading) return;
      reading = true;
      try {
        const next = await text.current!.source.marks!();
        if (live) setMarks(next);
      } catch { /* The editor is between frames. */ }
      finally { reading = false; }
    }, 150);
    return () => { live = false; clearInterval(timer); setMarks([]); };
  }, [marking]);

  useEffect(() => {
    if (!panel) return;
    const modal = dialog.current!;
    modal.showModal();
    modal.querySelector('input')?.focus();
    let live = true;
    const load = async () => {
      try {
        setLoading(true);
        if (panel === 'File') {
          const result = await listVersions(app.id);
          if (live) setVersions(result);
        } else if (panel === 'Search commands' && frame.current?.contentWindow) {
          const result = await app.commands(frame.current.contentWindow);
          if (live) setCommands(result);
        }
      } catch (e) { if (live) setError(String(e)); }
      finally { if (live) setLoading(false); }
    };
    void load();
    return () => { live = false; modal.close(); };
  }, [panel, app, frame]);

  // The canvas consumes keyboard events inside its own window.
  const shortcuts = useRef<(e: KeyboardEvent) => void>(() => {});
  shortcuts.current = e => {
    if (panel || busy || !state || state.modal || !frame.current?.getClientRects().length) return;
    const key = e.key.toLowerCase();
    if (e.altKey && key === 'q') openPanel('Search commands');
    else if ((e.ctrlKey || e.metaKey) && key === 's' && !e.shiftKey) save();
    else if ((e.ctrlKey || e.metaKey) && key === 'o') picker.current?.click();
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  };
  const ready = !!state;
  useEffect(() => {
    const target = frame.current?.contentWindow;
    if (!ready || !target) return;
    const handle = (event: KeyboardEvent) => shortcuts.current(event);
    for (const win of [window, target]) win.addEventListener('keydown', handle, true);
    return () => { for (const win of [window, target]) win.removeEventListener('keydown', handle, true); };
  }, [ready, frame]);

  const actions = [
    { label: 'Open ' + title, icon: 'folder', run: () => picker.current?.click() },
    { label: 'New ' + title, icon: 'plus', run: () => switchFile(app.create) },
    ...(studio === 'folio' ? [] : [{ label: 'New from template', icon: 'layout', run: () => openPanel('Templates') } as const]),
    { label: 'Save ' + app.extension.toUpperCase(), icon: 'save', run: () => save() },
    { label: 'Export', icon: 'export', run: exportFile },
    ...windows.map(tool => ({ label: tool.label, icon: tool.icon, run: () => openPanel({ tool }) })),
  ] satisfies { label: string; icon: IconName; run(): void }[];
  const matches = [
    ...actions.map(a => ({ label: a.label, group: 'File', run: a.run, enabled: true, shortcut: '' })),
    ...tabs.map(tab => ({ label: tab, group: 'Ribbon', run: () => choose(tab), enabled: true, shortcut: '' })),
    ...commands.map(c => ({ ...c, run: () => act(win => app.run(win, c.id)) })),
  ].filter(c => (c.label + ' ' + (c.group ?? '')).toLowerCase().includes(query.trim().toLowerCase()));

  const tool = typeof panel === 'object' ? panel.tool : undefined;
  const heading = typeof panel === 'object' ? panel.tool.label : panel;
  const place = useToolWindow(heading && studio + '.' + heading, dialog);

  return <div className="qf qd-theme qr-mode nf-office" data-studio={studio} data-theme="dark" style={chromeVars(chromePalette('dark'), 'dark')}>
    <style>{chromeCss + ribbonCss + officeCss + recoveryCss + editCss + folioCss + readAloudCss + galleryCss + importCss + rehearseCss + windowCss}</style>
    <HoldHelp />
    <input ref={picker} hidden type="file" accept={accept}
      onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = '';
        if (file) switchFile(async win => app.open(win, file.name, new Uint8Array(await file.arrayBuffer())));
      }} />
    <header className="qr-header" data-busy={busy} inert={state?.modal}>
      <div className="qr-title">
        <div className="qr-actions">
          <ChromeButton label={exitLabel} icon="chevronLeft" onPress={onExit} />
          <ChromeButton label={app.name + ' files'} className="qr-brand" onPress={() => openPanel('File')} disabled={!state || busy}>
            {brand.mark ?? <AppMark id={studio} />}<span>{brand.name}</span>
          </ChromeButton>
          <span className="qr-divider" />
          <ChromeButton label="AutoSave" title="Keep five versions in this browser" className="qr-auto" pressed={enabled} onPress={toggle}>
            AutoSave<i aria-hidden="true" className="rounded-md"><b className="rounded-sm" /></i>
          </ChromeButton>
          <ChromeButton label="Save" title={'Download ' + app.extension.toUpperCase() + ' (Ctrl+S)'} icon="save" disabled={!ready || busy} onPress={() => save()} />
        </div>
        <div className="qr-name"><strong>{state?.title || app.name}</strong><span role="status" title={/^Saved/.test(status) ? 'Kept in this browser. Save downloads the file.' : undefined}>{status || (enabled ? '' : 'AutoSave off')}</span></div>
        <div className="qr-actions">
          <ChromeButton label="Undo" icon="undo" disabled={!ready || busy || state?.canUndo === false} onPress={() => act(app.undo)} />
          <ChromeButton label="Redo" icon="redo" disabled={!ready || busy || state?.canRedo === false} onPress={() => act(app.redo)} />
          {studio !== 'tally' && <ReadAloudButton reader={reader} disabled={!ready || busy} />}
          <ChromeButton label="Search commands" icon="find" title="Search commands (Alt+Q)" className="qr-search" disabled={!ready || busy}
            onPress={() => openPanel('Search commands')}>Search commands</ChromeButton>
          <ChromeButton label="Version history" icon="recover" disabled={!ready || busy} onPress={() => openPanel('File')} />
          <span className="qr-divider" />
          {app.present && <ChromeButton label="Present" className="nf-present" disabled={!ready || busy} onPress={() => act(app.present!, false)}>
            <svg viewBox="0 0 20 20" fill="currentColor" aria-hidden="true"><path d="M5 3l12 7-12 7z" /></svg>Present</ChromeButton>}
          <ChromeButton label="Export" className="qr-export" icon="export" disabled={!ready || busy} onPress={exportFile}>Export</ChromeButton>
        </div>
      </div>
      {state && <div className="qr-tabs" ref={tabRow}>
        <TabBar className="rounded-md" semantics="tabs" density="compact" aria-label={app.name + ' ribbon'}
          tabs={['File', ...tabs].map(key => ({ key, label: key, icon: <Icon name={icons[key] ?? 'design'} />,
            active: key === state.tab, onPress: () => choose(key) }))} />
      </div>}
      {state?.pdf && <FolioBand state={state} busy={busy} run={id => act(win => app.run(win, id))}
        extra={windows.filter(t => t.tab === state.tab).map(t => ({ label: t.label, icon: t.icon, run: () => openPanel({ tool: t }) }))} />}
    </header>
    {state?.slide && <div className="nf-slide-nav">
      <ChromeButton label="Slides and tools" icon="inspector" pressed={tools} onPress={() => setTools(!tools)}>
        {tools ? 'Show slide' : 'Slides & tools'}
      </ChromeButton>
      <ChromeButton label="Previous slide" icon="chevronLeft" disabled={busy || state.slide.index === 0}
        onPress={() => act(win => app.run(win, 'slide.previous'), false)} />
      <span>{state.detail}</span>
      <ChromeButton label="Next slide" icon="chevronRight" disabled={busy || state.slide.index + 1 >= state.slide.count}
        onPress={() => act(win => app.run(win, 'slide.next'), false)} />
    </div>}
    <RecoveryOffer items={recovery.items} disabled={!ready || busy} discard={recovery.discard}
      open={item => void recover(item.docKey, item.timestamp, async win => { await openVersion(win, item.id); recovery.take(item); })} />
    {failure && <SaveFailed failure={failure} disabled={busy} download={() => save()} free={() => openPanel('File')} />}
    <div className="fo-work">
    {state?.pdf && <FolioRail state={state} busy={busy} run={id => act(win => app.run(win, id))} styles={styles}
      onStyles={() => { setStyles(!styles); act(win => showStyles(win, !styles), false); }} />}
    <div className="nf-stage" data-focus={!!state?.slide && !tools}>
      <iframe title={app.name + ' editor'} ref={frame} allow="clipboard-read; clipboard-write; fullscreen"
        src={base.replace(/\/$/, '') + '/' + app.src.replace(/^\//, '')}
        style={{ '--magnify': magnify, '--crop': (state?.crop ?? 0) * magnify + 'px', '--trim': (state?.top ?? 0) * magnify + 'px', '--inset': (state?.slide?.inset ?? 0) + 'px',
          '--toolbar': (state?.slide?.toolbar ?? 0) + 'px' } as React.CSSProperties} />
      {marks.map(([x, y, width, height], i) => <i key={i} className="nf-said" aria-hidden="true" style={{ left: x + (frame.current?.offsetLeft ?? 0), top: y + (frame.current?.offsetTop ?? 0), width, height }} />)}
      {state?.pdf && <FolioSide state={state} busy={busy} run={id => act(win => app.run(win, id), false)} />}
      {!state && <div className="nf-loading">Opening {brand.name}…</div>}
      {error && !panel && <div role="alert">{error}<ChromeButton label="Dismiss" icon="close" onPress={() => setError('')} /></div>}
    </div>
    </div>
    {studio === 'pitch' && <RehearseBar canvas={canvas} done={() => openPanel({ tool: rehearseTool })} />}
    <ReadAloudBar reader={reader} />
    {tablet && ready && !state.modal && <EditBar disabled={busy} act={editSelection}
      target={async () => { const win = canvas(); return win && !busy ? app.edit.target(win) : undefined; }} />}
    {panel && <dialog ref={dialog} aria-label={heading} className={'rounded-md' + (panel === 'Templates' || tool?.wide ? ' nf-wide' : '')} onCancel={event => {
      if (tool && busy) event.preventDefault();
      else close();
    }} onClick={event => {
      if (!tool && event.target === event.currentTarget) close();
    }}>
      <section>
        <WindowBar window={place} title={heading!} closing={!!tool && busy} close={close} />
        {error && <div role="alert">{error}</div>}
        {tool ? <tool.view app={app} title={(state?.title ?? '').replace(/\.(pdf|pptx|deckcraft|xlsx)$/i, '')} work={work} close={close} /> :
        panel === 'Templates' && studio !== 'folio' ? <TemplateGallery studio={studio} disabled={!ready || busy}
          pick={({ name, make }) => switchFile(win => app.open(win, name + '.' + templateFormat[studio], make!()))} /> :
        panel === 'Search commands' ? <>
          <input type="search" aria-label="Search commands" placeholder={'Search ' + app.name + ' commands'} value={query}
            className="rounded-sm" onChange={e => setQuery(e.currentTarget.value)}
            onKeyDown={e => { if (!loading && e.key === 'Enter') matches.find(c => c.enabled !== false)?.run(); }} />
          <div className="nf-list">
            {loading ? <p>Loading commands…</p> : matches.length ? matches.map((c, i) =>
              <ChromeButton key={i} label={c.label} disabled={c.enabled === false} onPress={c.run}>
                {c.label}<small>{c.shortcut || c.group}</small>
              </ChromeButton>) : <p>No matching commands</p>}
          </div>
        </> : panel === 'File' ? <>
          <div className="nf-file">{actions.map(a => <ChromeButton key={a.label} label={a.label} icon={a.icon} onPress={a.run}>{a.label}</ChromeButton>)}</div>
          <ChromeButton label="Open example" className="nf-example" icon={studio === 'tally' ? 'table' : studio === 'folio' ? 'page' : 'layout'} onPress={() => switchFile(app.sample)}>
            {sample}<small>Open example</small>
          </ChromeButton>
          {!!state?.documents && state.documents.length > 1 && app.activate && <>
            <h3>Open {title}s</h3>
            <div className="nf-list">{state.documents.map(doc =>
              <ChromeButton key={doc.index} label={'Switch to ' + doc.title} icon={doc.active ? 'check' : 'file'} disabled={doc.active}
                onPress={() => switchFile(win => app.activate!(win, doc.index))}>{doc.title}</ChromeButton>
            )}</div>
          </>}
          <h3>Version history</h3>
          <p>AutoSave keeps the last five versions of each {title} in this browser. Open a version to work on a copy.{studio === 'folio' && ' Versions saved before a redaction still hold the original text, so delete them too.'}</p>
          <div className="nf-list">
            {loading ? <p>Reading versions…</p> : !versions.length ? <p>No local versions yet.</p> :
              [...new Set(versions.map(v => v.docKey))].map(key => {
                const group = versions.filter(v => v.docKey === key);
                return <div key={key}>
                  <div className="nf-row"><strong>{group[0]!.title}</strong><ChromeButton label="Delete local versions" onPress={() => void remove(key)}>Delete</ChromeButton></div>
                  {group.map(v => <ChromeButton key={v.id} label={'Restore ' + v.title + ' ' + v.timestamp} icon="recover" onPress={() => restore(v.id)}>
                    {new Date(v.timestamp).toLocaleString()}<small>Open copy</small>
                  </ChromeButton>)}
                </div>;
              })}
          </div>
        </> : <div className="nf-list">{[app.extension, ...(app.formats ?? [])].map(format =>
          <ChromeButton key={format} label={format.toUpperCase()} icon="export" onPress={() => save(format)}>
            {format.toUpperCase()}<small>{format === app.extension || format === 'pdf' ? 'Workbook' : 'Active sheet'}</small>
          </ChromeButton>)}</div>}
      </section>
      <WindowCorner window={place} />
    </dialog>}
  </div>;
}
