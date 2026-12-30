import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { Alert, Platform, StyleSheet, useColorScheme, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useRef, useState } from 'react';
import { File } from 'expo-file-system';
import { ForgeWorkspace } from '@nitro-forge/studio-workspace';
import { Banner, Button, EmptyState, TabBar, View } from '@nitro-forge/studio-workspace/ui';
import { forgeRadius, type WorkspaceDensity } from '@nitro-forge/studio-workspace/theme';
import { NFD_EXPORT, NFD_IMPORT, runExport, runImport } from '@nitro-forge/ignition/transfer';
import { CADENCE_EXPORT_FORMATS, CADENCE_IMPORT_FORMATS } from '@nitro-forge/cadence/transfer';
import { spliceMotionPlan, SPLICE_EXPORT_FORMATS, SPLICE_IMPORT_FORMATS } from '@nitro-forge/splice/transfer';
import { FOLIO_EXPORT_FORMATS, FOLIO_IMPORT_FORMATS } from '@nitro-forge/folio/transfer';
import { MotionDocument } from '@nitro-forge/motion';
import { MotionInspector } from './motion-inspector.native';
import { FolioDocument } from '@nitro-forge/folio';
import { EngineStudioSurface } from '../../../studio-preview/src/engine-studio-surfaces';
import { surfaces } from '../brand';
import { getEditorConfig } from '../editors';
import { useEditorDoc } from '../useDocument';
import { pickOutputDirectory, writeFileCopy } from '../native-file-copy';
import { productionFormat, type ProductionId } from './production-format';
import { FolioInspector } from './folio-inspector.native';

const formats = {
  motion: { input: [NFD_IMPORT], output: [NFD_EXPORT], exportId: 'nfd', label: 'Save composition' },
  cadence: { input: CADENCE_IMPORT_FORMATS, output: CADENCE_EXPORT_FORMATS, exportId: 'wav', label: 'Export WAV' },
  splice: {
    input: SPLICE_IMPORT_FORMATS,
    output: SPLICE_EXPORT_FORMATS,
    exportId: 'render-plan',
    label: 'Export render plan',
  },
  folio: { input: FOLIO_IMPORT_FORMATS, output: FOLIO_EXPORT_FORMATS, exportId: 'pdf', label: 'Export PDF' },
};

function confirmDiscard(detail?: string) {
  return new Promise<boolean>((resolve) =>
    Alert.alert(
      'Discard unsaved changes?',
      detail ?? 'Save a Forge project first to keep your edits.',
      [
        { text: 'Keep editing', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Discard', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

/** Covers a timeline while the iPad is upright. The editor stays open behind it. */
function TurnSideways({ name }: { name: string }) {
  const { width, height } = useWindowDimensions();
  if (width >= height) return null;
  return (
    <View accessibilityViewIsModal style={[StyleSheet.absoluteFill, { zIndex: 10, justifyContent: 'center', padding: 32, backgroundColor: '#141416' }]}>
      <EmptyState title="Turn your iPad sideways" description={name + ' needs the width for its timeline. Your work is still open.'} />
    </View>
  );
}

export function NativeProductionEditor({ studio }: { studio: ProductionId }) {
  const [mode, setMode] = useState<'edit' | 'motion'>('edit');
  const [composition, setComposition] = useState<MotionDocument>();
  const [opened, setOpened] = useState(false);
  const [editing, setEditing] = useState(false);
  const [animating, setAnimating] = useState(false);
  const [busy, setBusy] = useState(false);
  usePreventRemove(editing || animating || busy, ({ repeat }) => {
    if (busy) return;
    void confirmDiscard(editing && animating ? 'Both the edit and composition have unsaved changes.'
      : animating ? 'The Motion composition has unsaved changes.' : undefined).then(discard => {
      if (discard) {
        setEditing(false);
        setAnimating(false);
        repeat();
      }
    });
  });
  const sideways = Platform.OS === 'ios' && Platform.isPad && studio !== 'folio';
  return (
    <SafeAreaView style={{ flex: 1 }}>
      {/* A resizable iPad window can ignore this request, so TurnSideways covers that case. */}
      <Stack.Screen options={{ headerShown: false, ...(sideways && { orientation: 'landscape' as const }) }} />
      {studio === 'splice' && (
        <TabBar semantics="tabs" density="compact" aria-label="Splice workspace"
          tabs={[
            { key: 'edit', label: editing ? 'Edit •' : 'Edit', icon: null, active: mode === 'edit',
              onPress: () => { if (!busy) setMode('edit'); } },
            { key: 'motion', label: animating ? 'Motion •' : 'Motion', icon: null, active: mode === 'motion',
              onPress: () => {
                if (busy) return;
                setOpened(true);
                setMode('motion');
              } },
          ]} />
      )}
      <View style={{ flex: 1, display: mode === 'edit' ? 'flex' : 'none' }}>
        <DocumentWorkspace studio={studio} composition={composition} setDirty={setEditing} dirty={editing} setBusy={setBusy} busy={busy} />
      </View>
      {opened && (
        <View style={{ flex: 1, display: mode === 'motion' ? 'flex' : 'none' }}>
          <DocumentWorkspace studio="motion" onComposition={setComposition} setDirty={setAnimating} dirty={animating} setBusy={setBusy} busy={busy} />
        </View>
      )}
      {sideways && <TurnSideways name={getEditorConfig(studio).title} />}
    </SafeAreaView>
  );
}

// Each engine keeps its own document handle, undo journal and NFD file.
function DocumentWorkspace({ studio, setDirty, dirty, setBusy, busy, composition, onComposition }: {
  composition?: MotionDocument | undefined;
  onComposition?: (doc: MotionDocument | undefined) => void;
  studio: ProductionId | 'motion'; dirty: boolean; setDirty: (v: boolean) => void;
  busy: boolean; setBusy: (v: boolean) => void;
}) {
  const router = useRouter();
  const config = getEditorConfig(studio);
  const doc = useEditorDoc(config.open);
  useEffect(() => {
    if (!onComposition || !(doc.doc instanceof MotionDocument)) return;
    onComposition(doc.doc);
    return () => onComposition(undefined);
  }, [doc.doc, onComposition]);
  const handle = doc.doc?.handle;
  const theme = useColorScheme() === 'light' ? 'light' : 'dark';
  const [density, setDensity] = useState<WorkspaceDensity>('standard');
  const [title, setTitle] = useState(surfaces.documentTitle(config.title));
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [epoch, remount] = useState(0);
  const locked = useRef(false);
  const format = formats[studio];
  useEffect(
    () =>
      handle?.on((event) => {
        if (event.kind === 'document:changed' || event.kind === 'document:restored') setDirty(true);
      }),
    [handle],
  );

  // Mixer gestures, timeline commits, page commands and file pickers share one lock.
  async function run<T>(work: () => Promise<T>) {
    if (locked.current || !handle) throw new Error('Wait for the current operation to finish.');
    locked.current = true;
    setBusy(true);
    setError('');
    setStatus('');
    try {
      return await work();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      throw err;
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }
  const perform = (work: () => Promise<unknown>) =>
    run(async () => {
      await work();
      await doc.reload();
    });
  const open = () =>
    run(async () => {
      const picked = await File.pickFileAsync({});
      if (picked.canceled || !handle) return false;
      if (picked.result.size > 256 * 1024 * 1024) throw new Error('Choose a file smaller than 256 MiB.');
      const bytes = await picked.result.bytes();
      const kind = productionFormat(studio, bytes);
      if (dirty && !(await confirmDiscard())) return false;
      await runImport(handle, format.input, kind, bytes);
      setDirty(false);
      setTitle(picked.result.name);
      await doc.reload();
      remount((n) => n + 1);
      return true;
    });
  const save = (formatId: string) =>
    run(async () => {
      let outputs: Parameters<typeof runExport>[1] = format.output;
      if (composition && studio === 'splice' && formatId === 'render-plan') {
        const choice = await new Promise<'cut' | 'both' | 'cancel'>(resolve =>
          Alert.alert('Export render plan', 'Include the open Motion composition from the start of this cut?', [
            { text: 'Cancel', style: 'cancel', onPress: () => resolve('cancel') },
            { text: 'Edit only', onPress: () => resolve('cut') },
            { text: 'Include Motion', onPress: () => resolve('both') },
          ], { cancelable: true, onDismiss: () => resolve('cancel') }));
        if (choice === 'cancel') return false;
        if (choice === 'both') {
          const paired = spliceMotionPlan(composition.handle);
          outputs = [paired];
          formatId = paired.id;
        }
      }
      const folder = await pickOutputDirectory();
      if (!folder || !handle) return false;
      const result = await runExport(handle, outputs, {
        formatId,
        filename: title.replace(/\.(pdf|nfd)$/i, ''),
      });
      const name = await writeFileCopy(folder, result.filename, result.mime, result.bytes);
      if (formatId === 'nfd') {
        setDirty(false);
        setTitle(name);
      }
      setStatus('Saved ' + name);
      return true;
    });
  const leave = () => {
    if (surfaces.leading.href === '/about') return router.push('/about');
    router.replace('/');
  };
  const disabled = busy || !doc.state;
  return (
    <>
      <ForgeWorkspace
        studioId={studio}
        title={surfaces.workspaceTitle(config.title)}
        documentTitle={title}
        theme={theme}
        density={density}
        onDensityChange={setDensity}
        headerLeading={
          <Button
            title={surfaces.leading.label}
            disabled={busy}
            variant="ghost"
            cornerRadius={forgeRadius.sm}
            onPress={() => void leave()}
          />
        }
        leadingActions={
          <>
            <Button
              title="Open"
              disabled={disabled}
              variant="ghost"
              cornerRadius={forgeRadius.sm}
              onPress={() => void open().catch(() => {})}
            />
            <Button
              title={format.label}
              disabled={disabled}
              variant="ghost"
              cornerRadius={forgeRadius.sm}
              onPress={() => void save(format.exportId).catch(() => {})}
            />
          </>
        }
        state={doc.state}
        rows={doc.state ? config.rows(doc.state) : []}
        actions={config.actions.filter(action => studio !== 'motion' || action.id !== 'preview-frame').map((action) => ({ ...action, run: () => perform(async () => action.run(doc)) }))}
        onOpen={open}
        onSave={() => save('nfd')}
        onRefresh={() => run(doc.reload)}
        onUndo={() => run(doc.undo)}
        onRedo={() => run(doc.redo)}
        busy={disabled}
        error={error || doc.error}
      >
        {studio === 'motion' ? (
          doc.doc instanceof MotionDocument && (
            <MotionInspector key={epoch} document={doc.doc} state={doc.state} theme={theme} disabled={disabled} perform={perform} />
          )
        ) : studio === 'folio' ? (
          doc.doc instanceof FolioDocument && (
            <FolioInspector
              key={epoch}
              document={doc.doc}
              state={doc.state}
              theme={theme}
              disabled={disabled}
              perform={perform}
            />
          )
        ) : (
          <EngineStudioSurface
            key={epoch}
            studio={studio}
            document={doc.doc}
            state={doc.state}
            reload={doc.reload}
            perform={perform}
            theme={theme}
            density={density}
            disabled={disabled}
          />
        )}
      </ForgeWorkspace>
      {!!status && <Banner tone="success" title={status} />}
    </>
  );
}
