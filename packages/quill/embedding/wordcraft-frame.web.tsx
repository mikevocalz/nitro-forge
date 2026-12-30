import { useEffect, useRef, useState, type ReactNode } from 'react';
import { WordCraftBridgeProvider } from './wordcraft-bridge.web';
import { QuillShell } from './quill-shell.web';
import { enlargeWordCraft, restoreWordCraftChrome, type ConfigStorage } from './wordcraft-config';
import { focusWordCraftCanvas } from './wordcraft-focus.web';
import { WordCraftInspector } from './wordcraft-inspector.web';
import { wordCraftDocumentTools, wordCraftRibbonTabs } from './wordcraft-ribbon';
import { Button, Menu, Text, View } from '@nitro-forge/studio-workspace/ui';
import { TABLET_SCALE, isTablet } from '@nitro-forge/studio-workspace/tablet';
import { workspaceThemes, workspaceScale } from '@nitro-forge/studio-workspace/theme';

// The WordCraft page API dispatches the same commands as the editor ribbon.
type PageEditor = { execute(id: string, params: Record<string, string>): Promise<unknown> };
type EditorFrame = HTMLIFrameElement & {
  readonly contentWindow: {
    wordcraft?: PageEditor;
    localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };
  } | null;
};
const ribbonTabs = wordCraftRibbonTabs
  .map(tab => ({ id: tab, title: tab }));


interface WordCraftFrameProps {
  src: string;
  title: string;
  theme: 'light' | 'dark';
  leading?: ReactNode;
  trailing?: ReactNode;
  /** Select before opening a document. Changing layout remounts the editor. */
  layout?: 'quill' | 'full' | 'floating';
}

/** The branded workspace keeps the full processor mounted behind Quill's controls. */
export function WordCraftFrame({ layout = 'quill', ...props }: WordCraftFrameProps) {
  const [prepared, setPrepared] = useState(false);
  useEffect(() => {
    try {
      const storage = (globalThis as { localStorage?: ConfigStorage }).localStorage;
      restoreWordCraftChrome(storage);
      if (isTablet()) enlargeWordCraft(storage, TABLET_SCALE);
    } catch { /* Storage may be disabled. */ }
    setPrepared(true);
  }, []);
  if (!prepared) return null;
  if (layout === 'full') return <FullWordCraftFrame {...props} />;
  return <WordCraftBridgeProvider seed={false}><QuillShell {...props} /></WordCraftBridgeProvider>;
}

function FullWordCraftFrame({ src, title, theme, leading, trailing }: WordCraftFrameProps) {
  const colors = workspaceThemes[theme];
  const frame = useRef<HTMLIFrameElement>(null);
  const [compact, setCompact] = useState(false);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [error, setError] = useState('');
  const [loadCount, setLoadCount] = useState(0);
  const previousTheme = useRef(theme);
  useEffect(() => {
    if (!loadCount) return;
    const hostChanged = previousTheme.current !== theme;
    previousTheme.current = theme;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const deadline = Date.now() + 120_000;
    async function syncAppearance() {
      const page = (frame.current as EditorFrame | null)?.contentWindow;
      if (!page?.wordcraft) {
        if (Date.now() < deadline) timer = setTimeout(() => void syncAppearance(), 250);
        return;
      }
      try {
        const key = 'nitro-quill.appearance-initialized';
        const stored = page.localStorage.getItem(key);
        if (!hostChanged && stored) return;
        const current = await page.wordcraft.execute('ui.theme', {}) as { theme: string };
        // Seed a fresh system-default editor once. Later visits keep the user's
        // WordCraft preference; a change in the host theme still updates the canvas.
        if (cancelled) return;
        if (current.theme !== theme && (hostChanged || current.theme === 'system')) {
          await page.wordcraft.execute('ui.theme', { value: theme });
        }
        if (!cancelled) page.localStorage.setItem(key, '1');
      } catch { /* Restricted storage and unsupported browsers keep their own appearance. */ }
    }
    void syncAppearance();
    return () => { cancelled = true; clearTimeout(timer); };
  }, [frame, loadCount, theme]);
  const pending = useRef(false);

  async function openTool(command: 'ui.tab' | 'ui.dialog', name: string) {
    if (pending.current) return;
    pending.current = true;
    setError('');
    try {
      const element = frame.current as EditorFrame | null;
      const page = element?.contentWindow;
      if (!page?.wordcraft) throw new Error('WordCraft is still opening. Try again when the editor appears.');
      if (command === 'ui.dialog') {
        const result = await page.wordcraft.execute(command, { name }) as { dialog?: string } | null;
        if (result?.dialog !== name) throw new Error('This tool is unavailable for the current selection.');
      } else {
        await page.wordcraft.execute(command, { tab: name });
      }
      focusWordCraftCanvas(element);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      pending.current = false;
    }
  }

  const trigger = (label: string) => <View style={{ minHeight: workspaceScale.size.target,
    justifyContent: 'center', paddingHorizontal: workspaceScale.space.inset, borderRadius: workspaceScale.radius.control,
    backgroundColor: colors.base }}>
    <Text style={{ fontSize: workspaceScale.type.label, color: colors.text, fontWeight: '600' }}>{label}</Text>
  </View>;

  return <View onLayout={event => {
    const width = event.nativeEvent.layout.width;
    if (width > 0) setCompact(width < 800);
  }} style={{ flex: 1, minWidth: 0, minHeight: 0, backgroundColor: colors.deep }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: workspaceScale.space.element,
      paddingHorizontal: workspaceScale.space.inset, minHeight: workspaceScale.size.target,
      backgroundColor: colors.raised, borderBottomWidth: 1, borderBottomColor: colors.line }}>
      {leading}
      <Text accessibilityRole="header" numberOfLines={1} style={{ flex: 1, color: colors.text,
        fontSize: workspaceScale.type.body, fontWeight: '600' }}>{title}</Text>
      {!compact && <Button title="Inspector" aria-label={inspectorOpen ? 'Hide inspector' : 'Show inspector'}
        selected={inspectorOpen} size="sm" variant="ghost" cornerRadius={workspaceScale.radius.control}
        onPress={() => setInspectorOpen(open => !open)} />}
      {trailing}
    </View>
    {compact && <View style={{ flexDirection: 'row', alignItems: 'center', gap: workspaceScale.space.element,
      paddingHorizontal: workspaceScale.space.inset, backgroundColor: colors.base }}>
      <Menu title="Ribbon tabs" triggerLabel="Ribbon tabs" actions={ribbonTabs}
        onAction={id => { void openTool('ui.tab', id); }}>{trigger('Ribbon tabs')}</Menu>
      <Menu title="Document tools" triggerLabel="Document tools" actions={wordCraftDocumentTools}
        onAction={id => { void openTool('ui.dialog', id); }}>{trigger('Document tools')}</Menu>
    </View>}
    {!!error && <Text accessibilityRole="alert" style={{ color: colors.error, backgroundColor: colors.raised,
      paddingHorizontal: workspaceScale.space.inset, paddingVertical: workspaceScale.space.stack }}>{error}</Text>}
    <View style={{ flex: 1, minHeight: 0, minWidth: 0, flexDirection: 'row' }}>
    <iframe ref={frame} onLoad={() => setLoadCount(count => count + 1)} title="WordCraft document editor" src={src}
      allow="clipboard-read 'self'; clipboard-write 'self'; fullscreen 'self'"
      style={{ flex: 1, display: 'block', width: '100%', minWidth: 0, minHeight: 0, border: 0, colorScheme: theme }} />
      {!compact && inspectorOpen && <WordCraftInspector key={src} frame={frame} colors={colors} />}
    </View>
  </View>;
}
