import { Redirect, Stack, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Alert, Platform, useColorScheme } from 'react-native';
import { Banner, Button } from '@nitro-forge/studio-workspace/ui';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ForgeWorkspace, QuillTextEditor, type QuillTextEditorHandle } from '@nitro-forge/studio-workspace';
import { PrismEditor } from '@nitro-forge/studio-workspace/prism';
import { STUDIOS, type Studio } from '@nitro-forge/studio-layout';
import { useEditorDoc } from '../../src/useDocument';
import { getEditorConfig } from '../../src/editors';
import { PersonaDock, usePersonaPlacement, usePersonaSession } from '../../src/persona/persona-placement-host';
import { playTurretHaptic } from '../../src/persona/turret-haptics-driver';
import { useQuillFiles } from '../../src/use-quill-files';
import { openMotionInSplice } from '../../src/video-routes';
import { OfficeBrowser } from '../../src/office-browser';
import { NativeProductionEditor } from '../../src/native/production-editor';
import { openWebQuill } from '../../src/wordcraft-web-location';
import { brand, surfaces, wordCraftBundled } from '../../src/brand';

export default function EditorScreen() {
  const { product, mode } = useLocalSearchParams<{ product: string; mode?: string }>();
  // A single-studio build only ever opens its own studio.
  const studioId: Studio = STUDIOS.find(id => id === (brand.engine ?? product)) ?? 'prism';
  if (openMotionInSplice(Platform.OS, brand.engine, studioId, mode)) {
    return <Redirect href="/editor/splice?workspace=motion" />;
  }
  // Each studio owns its document session. Pending actions from the previous
  // studio retain its unmounted hook and cannot dispatch to the next engine.
  if (Platform.OS === 'web' && (studioId === 'pitch' || studioId === 'tally' || studioId === 'prism' || (mode !== 'nfd' && (studioId === 'folio' || studioId === 'cadence' || studioId === 'splice')))) return <OfficeBrowser key={studioId} studio={studioId} />;
  if (Platform.OS === 'web' && studioId === 'quill') return <OpenWebQuill />;
  if ((Platform.OS === 'ios' || Platform.OS === 'android') && (studioId === 'cadence' || studioId === 'splice' || studioId === 'folio')) return <NativeProductionEditor key={studioId} studio={studioId} />;
  if (studioId === 'quill' && wordCraftBundled && mode !== 'manuscript') return <Redirect href="/wordcraft" />;
  return <StudioEditor key={studioId} studioId={studioId} />;
}

// Open the browser editor as its own document. Navigating back to the suite then
// runs WordCraft's unsaved-change and pending-save guards inside the iframe.
function OpenWebQuill() {
  useEffect(openWebQuill, []);
  return null;
}

function StudioEditor({ studioId }: { studioId: Studio }) {
  const router = useRouter();
  const theme = useColorScheme() === 'light' ? 'light' : 'dark';
  const config = useMemo(() => getEditorConfig(studioId), [studioId]);
  const open = useCallback(config.open, [config]);
  const doc = useEditorDoc(open);
  const textEditor = useRef<QuillTextEditorHandle>(null);
  const nativeQuill = studioId === 'quill' && (Platform.OS === 'ios' || Platform.OS === 'android');
  const { documentTitle, fileBusy, fileError, fileStatus, openFile, writeFile, hasUnsavedChanges } = useQuillFiles(
    nativeQuill ? doc.doc?.handle ?? null : null, textEditor, surfaces.documentTitle(config.title), doc.reload,
  );
  const save = async () => {
    if (nativeQuill) return writeFile('nfd');
    await textEditor.current?.flush();
    return doc.save();
  };
  // One persona session per Prism document, shared with the sheet route.
  const personaKey = `persona:${studioId}`;
  const personas = usePersonaSession(personaKey);
  const placement = usePersonaPlacement(personas);
  // Phones present the sheet route, two-pane foldables the docked panel;
  // regular-width windows keep PrismEditor's own inline panel.
  const openPersonas = placement.mode === 'sheet' ? () => router.push({ pathname: '/personas', params: { session: personaKey } })
    : placement.mode === 'dock' ? () => personas.ui.setState({ open: true }) : undefined;
  const prism = studioId === 'prism';
  return <SafeAreaView edges={['top', 'bottom', 'left', 'right']} style={{ flex: 1 }}>
    <Stack.Screen options={{ headerShown: false }} />
    <ForgeWorkspace studioId={studioId} title={surfaces.workspaceTitle(config.title)} documentTitle={documentTitle}
      headerLeading={<Button title={surfaces.leading.label} aria-label={surfaces.leading.label} onPress={() => surfaces.leading.href === '/' ? router.replace('/') : router.push('/about')} variant="ghost" tone="carolina" size="sm" cornerRadius={forgeRadius.sm} className="rounded-sm" />}
      theme={theme} state={doc.state} rows={doc.state ? config.rows(doc.state) : []}
      actions={config.actions.map(action => ({ id: action.id, title: action.title, run: () => action.run(doc) }))}
      {...(nativeQuill ? {
        onOpen: openFile,
        leadingActions: <>
          {wordCraftBundled && <Button title="WordCraft" aria-label="Return to WordCraft" disabled={fileBusy} variant="ghost" size="sm" cornerRadius={forgeRadius.sm} onPress={() => {
            const leave = () => router.dismissTo('/wordcraft');
            if (!hasUnsavedChanges()) return leave();
            Alert.alert('Leave this document?', 'Your current document has unsaved changes.', [
              { text: 'Keep editing', style: 'cancel' }, { text: 'Discard', style: 'destructive', onPress: leave },
            ]);
          }} />}
          <Button title="Open" aria-label="Open a DOCX or NFD document" onPress={() => { void openFile().catch(() => {}); }} disabled={!doc.doc || fileBusy} variant="ghost" size="sm" cornerRadius={forgeRadius.sm} />
          <Button title="Export Word" aria-label="Export Word document" onPress={() => { void writeFile('docx').catch(() => {}); }} disabled={!doc.doc || fileBusy} variant="ghost" size="sm" cornerRadius={forgeRadius.sm} />
        </>,
      } : {})}
      onUndo={doc.undo} onRedo={doc.redo} onSave={save} onRefresh={doc.reload}
      busy={!doc.state || fileBusy} error={fileError || doc.error}>
      {studioId === 'quill' ? <QuillTextEditor ref={textEditor} theme={theme} documentTitle={documentTitle} state={doc.state} apply={doc.apply} reload={doc.reload} /> : studioId === 'prism' ? <PrismEditor state={doc.state} theme={theme} apply={doc.apply} reload={doc.reload} busy={!doc.state} personas={personas.personas} onPersonaEffect={playTurretHaptic} onComposePersona={() => router.push({ pathname: '/persona-composer', params: { session: personaKey } })} {...(openPersonas ? { onOpenPersonas: openPersonas } : {})} /> : undefined}
    </ForgeWorkspace>
    {!!fileStatus && <Banner tone="info" title={fileStatus} className="rounded-sm" />}
    {prism && <PersonaDock session={personas} sessionKey={personaKey} placement={placement} />}
  </SafeAreaView>;
}
