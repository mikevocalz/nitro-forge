import { ProductionStudio } from '../../../packages/studio-workspace/production-web/studio.web';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { createStore } from 'zustand/vanilla';
import { useStore } from 'zustand';
import { ForgeWorkspace, QuillTextEditor, type QuillTextEditorHandle } from '@nitro-forge/studio-workspace';
import { bytesToBase64, base64ToBytes, type DocumentHandle } from '@nitro-forge/ignition';
import { STUDIOS, type Studio } from '@nitro-forge/studio-layout';
import { videoHash, motionHash } from '../../example/src/video-routes';
import { AppMark } from '../../../packages/studio-workspace/production-web/mark.web';
import { getEditorConfig } from '../../example/src/editors';
import { useEditorDoc } from './useDocument';
import { WORKSPACE_DENSITIES, forgeRadius, isWorkspaceDensity, workspaceThemes, type WorkspaceDensity } from '@nitro-forge/studio-workspace/theme';
import { isApplePlatform, shortcutLabel } from '@nitro-forge/studio-workspace/keyboard';
import { FORGE_DIRECTION_IDS, isForgeDirection, nycTronTokens, type ForgeDirectionId } from '@nitro-forge/studio-workspace/directions';
import { EngineStudioSurface } from './engine-studio-surfaces';
import { exportPrismPng } from './prism-png-export';
import { exportCadenceWav } from './cadence-wav-export';
import { PrismStudio } from '../../../packages/studio-workspace/prism-web/studio.web';
import { OfficeStudio } from '../../../packages/studio-workspace/office-web/studio.web';
import { WordCraftFrame } from '../../../packages/quill/embedding/wordcraft-frame.web';
import { AppLauncher } from './app-launcher';
import { Page, Main, Nav, Link, Text as SemanticText } from '@nyc-tron/ui/components/html';
import { FilePicker } from '@nyc-tron/ui/components/files/FilePicker';
import { Text, View, Menu, Button, Banner, DropZone, TokenScope, SegmentedControl, StudioUIProvider } from '@nitro-forge/studio-workspace/ui';
import { studioUI } from './studio-ui';
import { TurretLab } from './turret-lab';
import { ComposerLab, isComposerLabRoute, COMPOSER_LAB_HASH } from './composer-lab';
import { ComposerGlyph } from '@nitro-forge/studio-workspace/composer';
import { prismPersonaStore } from './persona-storage';
import './style.css';

function StudioEditor({ studio, theme, headerTrailing, density='standard', direction='workbench', onDensityChange }: { studio: Studio; theme: 'dark' | 'light'; headerTrailing: ReactNode; density?:WorkspaceDensity; direction?:ForgeDirectionId; onDensityChange?:(density:WorkspaceDensity)=>void }) {
  const textEditor = useRef<QuillTextEditorHandle>(null);
  const config = getEditorConfig(studio);
  const editor = useEditorDoc(config.open);
  const exportOwner = useRef<{ document: typeof editor.doc; active: boolean } | null>(null);
  useLayoutEffect(() => {
    const owner = { document: editor.doc, active: true };
    exportOwner.current = owner;
    return () => { owner.active = false; };
  }, [editor.doc]);
  const store = useMemo(() => createStore(() => ({ busy: false, error: null as string | null, notice: '', documentTitle: 'Untitled document' })), []);
  const loadPreset = useCallback(async () => localStorage.getItem(`nitroforge.workspace.v1.${studio}`), [studio]);
  const persistPreset = useCallback(async (raw: string) => { localStorage.setItem(`nitroforge.workspace.v1.${studio}`, raw); }, [studio]);
  const busy = useStore(store, s => s.busy);
  const error = useStore(store, s => s.error);
  const notice = useStore(store, s => s.notice);
  const documentTitle = useStore(store, s => s.documentTitle);
  const run = async (action: () => Promise<unknown> | unknown) => {
    if (store.getState().busy) throw new Error('Wait for the current document operation to finish.');
    store.setState({ busy: true, error: null, notice: '' });
    try { await action(); await editor.reload(); }
    catch (cause) {
      store.setState({ error: cause instanceof Error ? cause.message : String(cause) });
      throw cause;
    }
    finally { store.setState({ busy: false }); }
  };
  const save = async () => {
    await textEditor.current?.flush();
    const bytes = await editor.save();
    const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/octet-stream' }));
    const link = document.createElement('a');
    const fileName = `${studio}-untitled.nfd`;
    link.href = url; link.download = fileName; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    store.setState({ notice: `Saved ${fileName} to your downloads` });
  };
  const openFile = async (file: File) => {
    await run(async () => {
      if (textEditor.current?.isDirty()) throw new Error('Apply your text changes before opening another document.');
      const bytes = new Uint8Array(await file.arrayBuffer());
      if (studio === 'quill' && file.name.toLowerCase().endsWith('.docx')) {
        await editor.apply('importDocx', { bytes_b64: bytesToBase64(bytes) });
      } else if (file.name.toLowerCase().endsWith('.nfd')) {
        const document = editor.doc as { handle: DocumentHandle } | null;
        if (!document) throw new Error('The document is still opening.');
        await document.handle.restore(bytes);
      } else throw new Error(studio === 'quill' ? 'Choose a DOCX or NFD document.' : 'Choose an NFD document.');
      store.setState({ notice: `Opened ${file.name}`, documentTitle: file.name });
    });
  };
  const applePlatform = isApplePlatform('web', navigator.platform || navigator.userAgent);
  const accept = studio === 'quill' ? '.docx,.nfd' : '.nfd';
  // ⌘O / Ctrl+O: the same chooser the Open button shows.
  const chooseFile = () => {
    const input = document.createElement('input');
    input.type = 'file'; input.accept = accept;
    input.onchange = () => { const file = input.files?.[0]; if (file) void openFile(file).catch(() => {}); };
    input.click();
  };
  const leadingActions = <Page className="document-actions">
    <DropZone disableObjectUrl includeBase64={false} accept={studio === 'quill' ? '.docx,.nfd' : '.nfd'}
      // Open sits in the editor's own toolbar, so the drop target draws no
      // well of its own and the label takes the theme's ink.
      unstyled
      onDrop={({ assets }) => { const file = assets.find(asset => asset.file)?.file; if (file) void openFile(file).catch(() => {}); }}>
    <FilePicker unstyled className="document-action min-h-11 px-3 flex-row items-center justify-center rounded-control hover:bg-surface-sunken" labelClassName="text-text text-sm font-semibold" label="Open" accessibilityHint={`Keyboard shortcut ${shortcutLabel('open', applePlatform)}`} disabled={busy || !editor.doc}
      accept={studio === 'quill' ? '.docx,.nfd' : '.nfd'}
      onFiles={files => { const file = files[0]; if (file) void openFile(file).catch(() => {}); }} /></DropZone>
      {studio === 'cadence' && <Button aria-label="Export WAV, up to 60 seconds" title="Export WAV (≤60 s)" variant="ghost" tone="carolina" size="sm" cornerRadius={forgeRadius.sm} className="rounded-sm" disabled={busy || !editor.doc} onPress={() => {
        void run(async () => {
          const current = editor.doc as { handle: DocumentHandle } | null;
          const owner = exportOwner.current;
          if (!current || !owner?.active || owner.document !== editor.doc) throw new Error('The document changed. Retry the export.');
          const bytes = await exportCadenceWav(current.handle);
          if (!owner.active || exportOwner.current !== owner) return;
          const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'audio/wav' }));
          try {
            const link = document.createElement('a');
            link.href = url; link.download = 'cadence-master.wav'; link.click();
          } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
          store.setState({ notice: 'Exported cadence-master.wav to your downloads' });
        }).catch(() => {});
      }} />}
      {studio === 'prism' && <Button aria-label="Export PNG, up to one megapixel" title="Export PNG" variant="ghost" tone="carolina" size="sm" cornerRadius={forgeRadius.sm} className="rounded-sm" disabled={busy || !editor.doc} onPress={() => {
        void run(async () => {
          const current = editor.doc as { handle: DocumentHandle } | null;
          if (!current) throw new Error('The document is still opening.');
          const owner = exportOwner.current;
          if (!owner?.active || owner.document !== editor.doc) throw new Error('The document changed. Retry the export.');
          const bytes = await exportPrismPng(current.handle);
          if (!owner.active || exportOwner.current !== owner) return;
          const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'image/png' }));
          try {
            const link = document.createElement('a');
            link.href = url; link.download = 'prism-canvas.png'; link.click();
          } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
          store.setState({ notice: 'Exported prism-canvas.png to your downloads' });
        }).catch(() => {});
      }} />}
      {studio === 'quill' && <Button aria-label="Export Word document" title="Export Word" variant="ghost" tone="carolina" size="sm" cornerRadius={forgeRadius.sm} className="rounded-sm" disabled={busy || !editor.doc} onPress={() => {
        void run(async () => {
          await textEditor.current?.flush();
          const result = await editor.apply<{ bytes_b64: string }>('exportDocx');
          const bytes = base64ToBytes(result.data.bytes_b64);
          const url = URL.createObjectURL(new Blob([new Uint8Array(bytes)], { type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' }));
          const fileName = documentTitle.replace(/\.(?:docx|nfd)$/i, '') + '.docx';
          const link = document.createElement('a'); link.href = url; link.download = fileName; link.click();
          setTimeout(() => URL.revokeObjectURL(url), 1000);
          store.setState({ notice: `Exported ${fileName} to your downloads` });
        }).catch(() => {});
      }} />}

  </Page>;
  return <>
    <ForgeWorkspace headerLeading={<Link className="back-link" href="#/"><SemanticText className="back-chevron" aria-hidden><ComposerGlyph name="chevron-left" size={14} color="currentColor" /></SemanticText>All apps</Link>} headerTrailing={headerTrailing} leadingActions={leadingActions} studioId={studio} title={config.title} documentTitle={documentTitle}
      theme={theme} density={density} {...(onDensityChange?{onDensityChange}:{})} loadPreset={loadPreset} persistPreset={persistPreset}
      state={editor.state} rows={config.rows(editor.state)}
      actions={config.actions.map(action => ({ id: action.id, title: action.title, run: () => run(() => action.run(editor)) }))}
      onUndo={() => run(editor.undo)} onRedo={() => run(editor.redo)}
      onSave={() => run(save)} onRefresh={() => run(editor.reload)} onOpen={chooseFile}
      busy={busy || !editor.doc} error={error ?? editor.error}>
      {studio === 'quill' ? <QuillTextEditor density={density} ref={textEditor} state={editor.state} documentTitle={documentTitle} theme={theme} apply={editor.apply} reload={editor.reload} /> : studio === 'prism' || studio === 'tally' || studio === 'cadence' || studio === 'splice' ? <EngineStudioSurface disabled={busy || !editor.doc} perform={run} studio={studio} document={editor.doc} state={editor.state} reload={editor.reload} theme={theme} density={density} direction={direction} personas={studio === 'prism' ? prismPersonaStore() : undefined} onComposePersona={() => { window.location.hash = COMPOSER_LAB_HASH; }} /> : undefined}
    </ForgeWorkspace>
    {notice && <Banner tone="info" title={notice} className="rounded-sm" />}
  </>;
}

const isPrismComparisonRoute = () => window.location.hash.startsWith('#/lab/prism');
function readComparison() {
  const query = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
  const direction = query.get('direction'), density = query.get('density');
  return {
    direction: isForgeDirection(direction) ? direction : 'workbench' as ForgeDirectionId,
    density: isWorkspaceDensity(density) ? density : 'standard' as WorkspaceDensity,
    theme: query.get('theme') === 'light' ? 'light' as const : 'dark' as const,
  };
}
function DensityMenu({ density, theme, onChange, label = 'Workspace density' }: {
  density: WorkspaceDensity; theme: 'dark' | 'light'; onChange: (value: WorkspaceDensity) => void; label?: string;
}) {
  return <Menu title="Density" triggerLabel={label}
    actions={WORKSPACE_DENSITIES.map(id => ({ id, title: id[0]!.toUpperCase() + id.slice(1) + (density === id ? ' (current)' : '') }))}
    onAction={value => { if (isWorkspaceDensity(value)) onChange(value); }}>
    <View style={{ minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' }}>
      <Text style={{ color: workspaceThemes[theme].muted, fontSize: 12 }}>{density}</Text>
    </View>
  </Menu>;
}
function PrismComparison() {
  const store = useMemo(() => createStore(() => readComparison()), []);
  const state = useStore(store, s => s);
  useEffect(() => {
    const sync = () => store.setState(readComparison());
    window.addEventListener('hashchange', sync);
    return () => window.removeEventListener('hashchange', sync);
  }, [store]);
  const set = (key: 'direction' | 'density' | 'theme', value: string) => {
    const query = new URLSearchParams(window.location.hash.split('?')[1] ?? '');
    query.set(key, value);
    window.location.hash = '#/lab/prism?' + query.toString();
  };
  const controls = <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, paddingHorizontal: 12, paddingVertical: 4 }}>
    <SegmentedControl aria-label="Prism material direction" value={state.direction}
      options={FORGE_DIRECTION_IDS.map(value => ({ value, label: value === 'workbench' ? 'Workbench' : value === 'optics' ? 'Optics' : 'Atelier' }))}
      onChange={value => { if (isForgeDirection(value)) set('direction', value); }} />
    <DensityMenu density={state.density} theme={state.theme} label="Prism density" onChange={value => set('density', value)} />
    <Button title={state.theme === 'dark' ? 'Light' : 'Dark'} aria-label="Change Prism comparison theme" size="sm" variant="ghost"
      onPress={() => set('theme', state.theme === 'dark' ? 'light' : 'dark')} />
  </View>;
  return <TokenScope variables={nycTronTokens(state.theme)}>
    <Page className="workspace-container" style={{ flex: 1, minHeight: 0, width: '100%' }}>
      {controls}
      <StudioEditor studio="prism" theme={state.theme} density={state.density} direction={state.direction} headerTrailing={null} onDensityChange={value=>set('density',value)} />
    </Page>
  </TokenScope>;
}
const manuscriptHash = '#/apps/quill/manuscript';
type StudioRoute = Studio | 'quill-manuscript' | 'tally-nfd' | 'pitch-nfd' | 'cadence-nfd' | 'splice-nfd' | 'folio-nfd' | 'prism-nfd';
const studioFor = (id: StudioRoute) => id === 'quill-manuscript' ? 'quill' : id === 'tally-nfd' ? 'tally' : id === 'pitch-nfd' ? 'pitch' : id === 'cadence-nfd' ? 'cadence' : id === 'splice-nfd' ? 'splice' : id === 'folio-nfd' ? 'folio' : id === 'prism-nfd' ? 'prism' : id;

function canonicalizeVideoRoute() {
  const hash = videoHash(window.location.hash);
  if (hash !== window.location.hash) window.history.replaceState(window.history.state, '', hash);
}

function currentApp(): StudioRoute | null {
  if (window.location.hash === motionHash) return 'splice';
  if (import.meta.env.DEV && window.location.hash === '#/apps/motion/nfd') return 'motion';
  if (import.meta.env.DEV && window.location.hash === '#/apps/folio/nfd') return 'folio-nfd';
  if (import.meta.env.DEV && window.location.hash === '#/apps/splice/nfd') return 'splice-nfd';
  if (import.meta.env.DEV && window.location.hash === '#/apps/cadence/nfd') return 'cadence-nfd';
  if (import.meta.env.DEV && window.location.hash === '#/apps/prism/nfd') return 'prism-nfd';
  if (import.meta.env.DEV && window.location.hash === '#/apps/tally/nfd') return 'tally-nfd';
  if (import.meta.env.DEV && window.location.hash === '#/apps/pitch/nfd') return 'pitch-nfd';
  if (window.location.hash === manuscriptHash) return import.meta.env.DEV ? 'quill-manuscript' : 'quill';
  const id = window.location.hash.replace(/^#\/apps\//, '');
  return STUDIOS.find(studio => studio === id) ?? null;
}
function App() {
  const store = useMemo(() => {
    const app = currentApp();
    return createStore(() => ({
      route: window.location.hash, app, opened: app ? [app] : [] as StudioRoute[],
      theme: 'dark' as 'dark' | 'light', density: 'standard' as WorkspaceDensity,
      hostWidth: 'desktop' as 'desktop' | 'tablet' | 'split' | 'phone',
    }));
  }, []);
  const app = useStore(store, s => s.app);
  const route = useStore(store, s => s.route);
  const opened = useStore(store, s => s.opened);
  const theme = useStore(store, s => s.theme);
  const hostWidth = useStore(store, s => s.hostWidth);
  const density = useStore(store, s => s.density);
  useEffect(() => {
    const navigate = () => {
      canonicalizeVideoRoute();
      const next = currentApp();
      if (window.location.hash === motionHash && store.getState().opened.includes('splice')) {
        window.dispatchEvent(new Event('forge:motion'));
      }
      store.setState(current => ({ route: window.location.hash, app: next, opened: next && !current.opened.includes(next) ? [...current.opened, next] : current.opened }));
    };
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, [store]);
  const themeToggle = <Button aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`} title={theme === 'dark' ? 'Light' : 'Dark'} variant="ghost" tone="carolina" size="sm" cornerRadius={forgeRadius.sm} className="rounded-sm border border-transparent"
    onPress={() => store.setState({ theme: theme === 'dark' ? 'light' : 'dark' })} />;
  const editorControls = <Page className="editor-host-controls">
    <Menu title="Preview width" triggerLabel="Preview controls" actions={[
      { id: 'desktop', title: 'Desktop · full' }, { id: 'tablet', title: 'Tablet · 768px' },
      { id: 'split', title: 'Split view · 724px' }, { id: 'phone', title: 'Phone · 390px' },
    ]} onAction={value => { if (value === 'desktop' || value === 'tablet' || value === 'split' || value === 'phone') store.setState({ hostWidth: value }); }}>
      <View style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center' }}><Text style={{ color: workspaceThemes[theme].muted, fontSize: 11 }}>Preview</Text></View>
    </Menu>{themeToggle}
  </Page>;
  const lab = route.startsWith('#/lab/turret') ? <TurretLab/> : isPrismComparisonRoute() ? <PrismComparison/> : isComposerLabRoute() ? <ComposerLab theme={theme}/> : null;
  return <Main dataSet={{ theme }}>
    {lab}
    {!lab && !app && <Nav className="launcher-nav" aria-label="App navigation">
      <Link className="suite-label" href="#/"><AppMark id="suite" />Nitro Forge</Link>
      {themeToggle}
    </Nav>}
    {opened.map(id => <Page key={id} className="workspace-container" data-host-width={hostWidth} hidden={!!lab || app !== id}
      style={{ display: !lab && app === id ? 'flex' : 'none', width: hostWidth === 'desktop' ? '100%' : hostWidth === 'tablet' ? 768 : hostWidth === 'split' ? 724 : 390 }}>
      {id === 'quill' ? <WordCraftFrame src={import.meta.env.BASE_URL + 'engines/wordcraft/index.html'} title="Quill" theme={theme}
        leading={<Link className="back-link" href="#/" aria-label="All apps"><ComposerGlyph name="chevron-left" size={20} color="currentColor" /></Link>}
        trailing={<>{import.meta.env.DEV && <Link className="back-link" href={manuscriptHash}>Forge manuscript</Link>}{editorControls}</>} />
        : id === 'cadence' || id === 'splice' ? <ProductionStudio studio={id} active={app === id && !lab}
          onExit={() => { window.location.hash = '#/'; }} />
        : id === 'prism' ? <PrismStudio base={import.meta.env.BASE_URL} onExit={() => { window.location.hash = '#/'; }} />
        : id === 'tally' || id === 'pitch' || id === 'folio' ? <OfficeStudio studio={id} base={import.meta.env.BASE_URL}
          onExit={() => { window.location.hash = '#/'; }} />
        : <StudioEditor studio={studioFor(id)} theme={theme} density={density}
          onDensityChange={value => store.setState({density: value})}
          headerTrailing={id === 'quill-manuscript' ? <><Link className="back-link" href="#/apps/quill">WordCraft</Link>{editorControls}</> : editorControls} />}
    </Page>)}
    {!lab && !app && <AppLauncher opened={opened.map(studioFor)} />}
  </Main>;
}

canonicalizeVideoRoute();
createRoot(document.getElementById('root')!).render(<StudioUIProvider components={studioUI}><App /></StudioUIProvider>);
