import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { Alert, useColorScheme } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useEffect, useRef, useState } from 'react';
import { File } from 'expo-file-system';
import { ForgeWorkspace } from '@nitro-forge/studio-workspace';
import { Banner, Button } from '@nitro-forge/studio-workspace/ui';
import { forgeRadius, type WorkspaceDensity } from '@nitro-forge/studio-workspace/theme';
import { runExport, runImport } from '@nitro-forge/ignition/transfer';
import { CADENCE_EXPORT_FORMATS, CADENCE_IMPORT_FORMATS } from '@nitro-forge/cadence/transfer';
import { SPLICE_EXPORT_FORMATS, SPLICE_IMPORT_FORMATS } from '@nitro-forge/splice/transfer';
import { FOLIO_EXPORT_FORMATS, FOLIO_IMPORT_FORMATS } from '@nitro-forge/folio/transfer';
import { FolioDocument } from '@nitro-forge/folio';
import { EngineStudioSurface } from '../../../studio-preview/src/engine-studio-surfaces';
import { surfaces } from '../brand';
import { getEditorConfig } from '../editors';
import { useEditorDoc } from '../useDocument';
import { pickOutputDirectory, writeFileCopy } from '../native-file-copy';
import { productionFormat, type ProductionId } from './production-format';
import { FolioInspector } from './folio-inspector.native';

const formats = {
  cadence: { input: CADENCE_IMPORT_FORMATS, output: CADENCE_EXPORT_FORMATS, exportId: 'wav', label: 'Export WAV' },
  splice: {
    input: SPLICE_IMPORT_FORMATS,
    output: SPLICE_EXPORT_FORMATS,
    exportId: 'render-plan',
    label: 'Export render plan',
  },
  folio: { input: FOLIO_IMPORT_FORMATS, output: FOLIO_EXPORT_FORMATS, exportId: 'pdf', label: 'Export PDF' },
};

function confirmDiscard() {
  return new Promise<boolean>((resolve) =>
    Alert.alert(
      'Discard unsaved changes?',
      'Save a Forge project first to keep your edits.',
      [
        { text: 'Keep editing', style: 'cancel', onPress: () => resolve(false) },
        { text: 'Discard', style: 'destructive', onPress: () => resolve(true) },
      ],
      { cancelable: true, onDismiss: () => resolve(false) },
    ),
  );
}

export function NativeProductionEditor({ studio }: { studio: ProductionId }) {
  const router = useRouter();
  const config = getEditorConfig(studio);
  const doc = useEditorDoc(config.open);
  const handle = doc.doc?.handle;
  const theme = useColorScheme() === 'light' ? 'light' : 'dark';
  const [density, setDensity] = useState<WorkspaceDensity>('standard');
  const [title, setTitle] = useState(surfaces.documentTitle(config.title));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [epoch, remount] = useState(0);
  const locked = useRef(false);
  const [dirty, setDirty] = useState(false);
  usePreventRemove(dirty || busy, ({ repeat }) => {
    if (locked.current) return;
    void confirmDiscard().then((discard) => {
      if (discard) {
        setDirty(false);
        repeat();
      }
    });
  });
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
      const folder = await pickOutputDirectory();
      if (!folder || !handle) return false;
      const result = await runExport(handle, format.output, {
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
    <SafeAreaView style={{ flex: 1 }}>
      <Stack.Screen options={{ headerShown: false }} />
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
        actions={config.actions.map((action) => ({ ...action, run: () => perform(async () => action.run(doc)) }))}
        onOpen={open}
        onSave={() => save('nfd')}
        onRefresh={() => run(doc.reload)}
        onUndo={() => run(doc.undo)}
        onRedo={() => run(doc.redo)}
        busy={disabled}
        error={error || doc.error}
      >
        {studio === 'folio' ? (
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
    </SafeAreaView>
  );
}
