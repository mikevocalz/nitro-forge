import { useRef, useState } from 'react';
import { Alert, useColorScheme, useWindowDimensions } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Stack, usePreventRemove, useRouter } from 'expo-router';
import { File } from 'expo-file-system';
import { Banner, Button, Menu, Text, View } from '@nitro-forge/studio-workspace/ui';
import { forgeRadius, workspaceThemes } from '@nitro-forge/studio-workspace/theme';
import { WordCraftEditor, isWordCraftRibbonTab, wordCraftRibbonTabs, type WordCraftEditorHandle, type WordCraftWrite } from '../../../packages/quill/embedding/wordcraft';
import { pickOutputDirectory, writeFileCopy } from './native-file-copy';
import { brand } from './brand';
import { ForgeIcon } from '@nitro-forge/icons/native';

const errorMessage = (error: unknown) => error instanceof Error ? error.message : String(error);
const mimeByExtension: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text', pdf: 'application/pdf', txt: 'text/plain',
  rtf: 'application/rtf', html: 'text/html', md: 'text/markdown',
};

export function WordCraftStudio() {
  const router = useRouter();
  const theme = workspaceThemes[useColorScheme() === 'light' ? 'light' : 'dark'];
  const { width, fontScale } = useWindowDimensions();
  const compact = width / Math.max(fontScale, 1) < 620;
  const editor = useRef<WordCraftEditorHandle>(null);
  const [ready, setReady] = useState(false);
  const [dirty, setDirty] = useState(false);
  const [working, setWorking] = useState(false);
  const [writing, setWriting] = useState(false);
  const [retryWrite, setRetryWrite] = useState(false);
  const [title, setTitle] = useState('Untitled document');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');

  usePreventRemove(dirty || working || writing, ({ repeat }) => {
    if (working || writing) return;
    Alert.alert('Discard unsaved changes?', 'Your current document has unsaved changes.', [
      { text: 'Keep editing', style: 'cancel' },
      { text: 'Discard', style: 'destructive', onPress: () => { setDirty(false); repeat(); } },
    ]);
  });

  const run = async (action: (handle: WordCraftEditorHandle) => Promise<void>) => {
    if (!editor.current || working || writing) return;
    setWorking(true);
    setError('');
    setStatus('');
    try { await action(editor.current); } catch (cause) { setError(errorMessage(cause)); }
    finally { setWorking(false); }
  };
  const openFile = () => run(async handle => {
    const selected = await File.pickFileAsync({});
    if (selected.canceled) return;
    if (selected.result.size > 512 * 1024 * 1024) throw new Error('WordCraft accepts files up to 512 MiB.');
    await handle.open({ name: selected.result.name, bytes: await selected.result.bytes() });
    setTitle(selected.result.name);
  });
  const save = async (file: WordCraftWrite) => {
    setWriting(true);
    setRetryWrite(false);
    setError('');
    setStatus('');
    try {
      const directory = await pickOutputDirectory();
      if (!directory) throw new Error('Choose a folder to finish saving your copy.');
      const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
      const name = await writeFileCopy(directory, file.name, mimeByExtension[extension] ?? 'application/octet-stream', file.bytes);
      setStatus(`Saved ${name}`);
      if (file.saveAs) setTitle(file.name);
    } catch (cause) {
      setRetryWrite(true);
      throw cause;
    } finally { setWriting(false); }
  };

  return <SafeAreaView style={{ flex: 1, backgroundColor: theme.base }}>
    <Stack.Screen options={{ title, headerShown: false }} />
    <View style={{ flexDirection: compact ? 'column' : 'row', alignItems: compact ? 'stretch' : 'center',
      backgroundColor: theme.raised, paddingHorizontal: compact ? 10 : 16, paddingVertical: 4,
      borderBottomColor: theme.line, borderBottomWidth: 1 }}>
      <View style={{ flex: compact ? undefined : 1, minWidth: 0, minHeight: 44, flexDirection: 'row', gap: 8, alignItems: 'center' }}>
        {router.canGoBack() && <Button title="Back" size="sm" targetSize={44} variant="ghost" cornerRadius={forgeRadius.sm}
          onPress={() => router.back()} />}
        <View style={{ width: 32, height: 32, alignItems: 'center', justifyContent: 'center',
          backgroundColor: theme.soft, borderRadius: forgeRadius.sm }}>
          <ForgeIcon name="text" size={18} color={theme.accent} reducedMotion />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={1} style={{ fontSize: 11, color: theme.muted }}>{brand.shortName} · WordCraft</Text>
          <Text accessibilityRole="header" numberOfLines={1} style={{ fontSize: 15, fontWeight: '600', color: theme.text }}>{title}</Text>
        </View>
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 4, alignItems: 'center' }}>
        <Button title="Open" aria-label="Open a document in WordCraft" disabled={!ready || dirty || working || writing}
          size="sm" targetSize={44} variant="ghost" cornerRadius={forgeRadius.sm} onPress={() => { void openFile(); }} />
        {compact && <Menu title="Ribbon" triggerLabel="Choose a ribbon tab"
          actions={wordCraftRibbonTabs.map(tab => ({ id: tab, title: tab, disabled: !ready || working || writing }))}
          onAction={tab => { if (isWordCraftRibbonTab(tab)) void run(handle => handle.selectRibbonTab(tab)); }}>
          <View style={{ minHeight: 44, minWidth: 44, justifyContent: 'center', paddingHorizontal: 10,
            borderColor: theme.line, borderWidth: 1, borderRadius: forgeRadius.sm }}>
            <Text style={{ color: theme.text, fontWeight: '600' }}>Ribbon</Text>
          </View>
        </Menu>}
        <Button title="Forge editor" aria-label="Open the Forge document editor" size="sm" targetSize={44} variant="ghost" cornerRadius={forgeRadius.sm}
          disabled={working || writing} onPress={() => router.push('/editor/quill')} />
        <Button title={retryWrite ? 'Retry save' : 'Save copy'} disabled={!ready || working || writing}
          size="sm" targetSize={44} variant={dirty || retryWrite ? 'primary' : 'outline'} cornerRadius={forgeRadius.sm} onPress={() => {
            if (retryWrite) editor.current?.retrySave();
            else void run(handle => handle.requestSave());
          }} />
      </View>
    </View>
    {!!error && <Banner tone="danger" title={error} live="alert" />}
    {!!status && !error && <Banner tone="info" title={status} live="status" />}
    <WordCraftEditor ref={editor} onReady={() => setReady(true)} onDirtyChange={setDirty}
      onWriteFile={save} onError={cause => setError(cause.message)} />
  </SafeAreaView>;
}
