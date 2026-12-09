import { useEffect, useRef, useState, type RefObject } from 'react';
import { focusWordCraftCanvas } from './wordcraft-focus.web';
import { Button, ScrollView, Select, Text, View } from '@nitro-forge/studio-workspace/ui';
import { workspaceScale as scale, type WorkspaceColors } from '@nitro-forge/studio-workspace/theme';

type Choice = { label: string; value: string };
type Selection = {
  font: string; size: number | null; styleId: string; styles: Choice[];
  canSetSize: boolean; canSetStyle: boolean;
};
const sizes = [8, 9, 10, 10.5, 11, 12, 14, 16, 18, 20, 22, 24, 26, 28, 36, 48, 72];
type Editor = {
  commands(params: { search: string }): Promise<{ id: string; enabled: boolean }[]>;
  execute(command: 'styles.list', params: object): Promise<{ id: string; name: string; kind: string }[]>;
  execute(command: 'format.size', params: { size: number }): Promise<unknown>;
  execute(command: 'para.style', params: { style: string }): Promise<unknown>;
  uiInspect(params: object): Promise<{ ui: { backstage: boolean }; dialogs: unknown[] }>;
  execute(command: 'format.state', params: object): Promise<{
    font: string | null; size: number | null; style: string;
  }>;
  execute(command: 'ui.dialog', params: { name: string }): Promise<{ dialog?: string }>;
};
type Surface = {
  contentWindow: { wordcraft?: Editor } | null;
  contentDocument: {
    addEventListener(event: string, listener: () => void, capture: boolean): void;
    removeEventListener(event: string, listener: () => void, capture: boolean): void;
  } | null;
};

/** Read the actual selection. The full editor owns the property dialogs and undo. */
export function WordCraftInspector({ frame, colors }: {
  frame: RefObject<HTMLIFrameElement | null>; colors: WorkspaceColors;
}) {
  const [selection, setSelection] = useState<Selection | null>(null);
  const [message, setMessage] = useState('Opening editor…');
  const busy = useRef(false);
  const [commandError, setCommandError] = useState('');
  const refresh = useRef<() => void>(() => {});
  useEffect(() => {
    let active = true;
    const started = Date.now();
    let revision = 0;
    let timer: ReturnType<typeof setTimeout>;
    let observed: Surface['contentDocument'] = null;
    const schedule = () => {
      clearTimeout(timer);
      timer = setTimeout(() => { void read(); }, 100);
    };
    const subscribe = (doc: Surface['contentDocument']) => {
      if (observed === doc) return;
      for (const event of ['pointerup', 'keyup', 'input']) {
        observed?.removeEventListener(event, schedule, true);
        doc?.addEventListener(event, schedule, true);
      }
      observed = doc;
    };
    async function read() {
      const id = ++revision;
      try {
        const surface = frame.current as unknown as Surface | null;
        subscribe(surface?.contentDocument ?? null);
        const editor = surface?.contentWindow?.wordcraft;
        if (!editor) {
          if (Date.now() - started < 90_000) timer = setTimeout(() => { void read(); }, 750);
          else setMessage('The editor has not started. Reopen the inspector after the document loads.');
          return;
        }
        const state = await editor.uiInspect({});
        if (!active || id !== revision) return;
        if (state.ui.backstage || state.dialogs.length) {
          setSelection(null);
          setMessage(state.ui.backstage ? 'Open a document to inspect its formatting.' : 'Finish the open dialog to continue.');
          return;
        }
        const [info, styles, sizeCommands, styleCommands] = await Promise.all([
          editor.execute('format.state', {}), editor.execute('styles.list', {}),
          editor.commands({ search: 'format.size' }), editor.commands({ search: 'para.style' }),
        ]);
        if (!active || id !== revision) return;
        setSelection({
          font: info.font ?? 'Mixed fonts', size: info.size, styleId: info.style,
          styles: styles.filter(style => style.kind === 'paragraph').map(style => ({ value: style.id, label: style.name })),
          canSetSize: sizeCommands.some(cmd => cmd.id === 'format.size' && cmd.enabled),
          canSetStyle: styleCommands.some(cmd => cmd.id === 'para.style' && cmd.enabled),
        });
        setMessage('');
      } catch (cause) {
        if (active && id === revision) {
          setSelection(null);
          setMessage(cause instanceof Error ? cause.message : 'The editor could not read this selection.');
        }
      }
    }
    refresh.current = schedule;
    void read();
    return () => { active = false; clearTimeout(timer); subscribe(null); refresh.current = () => {}; };
  }, [frame]);

  type Action = { dialog: string } | { size: number } | { style: string };
  const apply = async (action: Action) => {
    if (!selection || busy.current) return;
    const surface = frame.current as unknown as Surface | null;
    const editor = surface?.contentWindow?.wordcraft;
    if (!editor) return;
    busy.current = true;
    setCommandError('');
    try {
      const state = await editor.uiInspect({});
      if (state.ui.backstage || state.dialogs.length) return;
      if ('dialog' in action) {
        const result = await editor.execute('ui.dialog', { name: action.dialog });
        if (result.dialog !== action.dialog) throw new Error('Unavailable for this selection.');
        focusWordCraftCanvas(frame.current);
      } else if ('size' in action) {
        await editor.execute('format.size', action);
      } else {
        await editor.execute('para.style', action);
      }
    } catch (cause) {
      setCommandError(cause instanceof Error ? cause.message : 'The editor could not apply this change.');
    } finally { busy.current = false; refresh.current(); }
  };
  const currentSize = selection?.size;
  const sizeValues = currentSize != null && !sizes.includes(currentSize)
    ? [...sizes, currentSize].sort((a, b) => a - b) : sizes;
  const sizeOptions = sizeValues.map(size => ({ label: size + ' pt', value: String(size) }));
  if (selection && currentSize == null) sizeOptions.unshift({ label: 'Mixed sizes', value: '' });
  return <ScrollView style={{ width: 244, flexGrow: 0, flexShrink: 0, backgroundColor: colors.base,
    borderLeftColor: colors.line, borderLeftWidth: 1 }}
    contentContainerStyle={{ padding: scale.space.group, gap: scale.space.inset }}>
    <Text accessibilityRole="header" style={{ color: colors.text, fontSize: scale.type.body, fontWeight: '600' }}>Inspector</Text>
    {([
      ['Typography', 'Font settings', 'font'],
      ['Paragraph', 'Paragraph settings', 'paragraph'],
      ['Page', 'Page setup', 'pageSetup'],
    ] as const).map(([heading, label, dialog], index) =>
      <View key={dialog} style={{ zIndex: 3 - index, borderTopWidth: 1, borderTopColor: colors.line,
        gap: scale.space.element, paddingTop: scale.space.inset }}>
        <Text accessibilityRole="header" style={{ color: colors.muted, fontSize: scale.type.label }}>{heading}</Text>
        {dialog === 'font' && <>
          {selection && <Text style={{ fontWeight: '600', color: colors.text, fontSize: scale.type.body }}>{selection.font}</Text>}
          <Select label="Font size" value={currentSize != null ? String(currentSize) : ''} options={sizeOptions}
            disabled={!selection?.canSetSize} onValueChange={value => {
              if (value && sizeValues.includes(Number(value))) void apply({ size: Number(value) });
            }} />
        </>}
        {dialog === 'paragraph' && <Select label="Paragraph style" value={selection?.styleId ?? ''}
          disabled={!selection?.canSetStyle} options={selection?.styles ?? []} onValueChange={style => { void apply({ style }); }} />}
        <Button title={label} disabled={!selection} variant="outline" size="sm" cornerRadius={scale.radius.control}
          onPress={() => { void apply({ dialog }); }} />
      </View>)}
    {!!commandError && <Text accessibilityRole="alert" style={{ color: colors.error, fontSize: scale.type.label }}>{commandError}</Text>}
    {!!message && <Text accessibilityLiveRegion="polite" style={{ color: colors.muted, fontSize: scale.type.label }}>{message}</Text>}
  </ScrollView>;
}
