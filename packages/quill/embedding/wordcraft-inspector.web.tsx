import { useEffect, useRef, useState, type RefObject } from 'react';
import { Button, ScrollView, Text, View } from '@nitro-forge/studio-workspace/ui';
import { workspaceScale as scale, type WorkspaceColors } from '@nitro-forge/studio-workspace/theme';

type Editor = {
  uiInspect(params: object): Promise<{ ui: { backstage: boolean }; dialogs: unknown[] }>;
  execute(command: 'format.state', params: object): Promise<{
    font: string | null; size: number | null; styleName: string;
  }>;
  execute(command: 'ui.dialog', params: { name: string }): Promise<{ dialog?: string }>;
};
type Surface = {
  contentWindow: { wordcraft?: Editor } | null;
  contentDocument: {
    addEventListener(event: string, listener: () => void, capture: boolean): void;
    removeEventListener(event: string, listener: () => void, capture: boolean): void;
  } | null;
  focus(): void;
};

/** Read the actual selection. The full editor owns the property dialogs and undo. */
export function WordCraftInspector({ frame, colors }: {
  frame: RefObject<HTMLIFrameElement | null>; colors: WorkspaceColors;
}) {
  const [selection, setSelection] = useState<{ font: string; style: string } | null>(null);
  const [message, setMessage] = useState('Opening editor…');
  const busy = useRef(false);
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
        const info = await editor.execute('format.state', {});
        if (!active || id !== revision) return;
        setSelection({
          font: [info.font ?? 'Mixed fonts', info.size == null ? 'Mixed sizes' : info.size + ' pt'].join(' · '),
          style: info.styleName,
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
    return () => { active = false; clearTimeout(timer); subscribe(null); };
  }, [frame]);

  const open = async (name: string) => {
    if (!selection || busy.current) return;
    const surface = frame.current as unknown as Surface | null;
    const editor = surface?.contentWindow?.wordcraft;
    if (!editor) return;
    busy.current = true;
    try {
      const state = await editor.uiInspect({});
      if (state.ui.backstage || state.dialogs.length) return;
      const result = await editor.execute('ui.dialog', { name });
      if (result.dialog !== name) throw new Error('Unavailable for this selection.');
      surface.focus();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : 'The editor could not open this tool.');
    } finally { busy.current = false; refresh.current(); }
  };

  return <ScrollView style={{ width: 244, flexGrow: 0, flexShrink: 0, backgroundColor: colors.base,
    borderLeftColor: colors.line, borderLeftWidth: 1 }}
    contentContainerStyle={{ padding: scale.space.group, gap: scale.space.inset }}>
    <Text accessibilityRole="header" style={{ color: colors.text, fontSize: scale.type.body, fontWeight: '600' }}>Inspector</Text>
    {([
      ['Typography', selection?.font, 'Font settings', 'font'],
      ['Paragraph', selection?.style, 'Paragraph settings', 'paragraph'],
      ['Page', null, 'Page setup', 'pageSetup'],
    ] as const).map(([heading, value, label, dialog]) =>
      <View key={dialog} style={{ borderTopWidth: 1, borderTopColor: colors.line,
        gap: scale.space.element, paddingTop: scale.space.inset }}>
        <Text style={{ color: colors.muted, fontSize: scale.type.label }}>{heading}</Text>
        {value && <Text style={{ fontWeight: '600', color: colors.text, fontSize: scale.type.body }}>{value}</Text>}
        <Button title={label} disabled={!selection} variant="outline" size="sm" cornerRadius={scale.radius.control}
          onPress={() => { void open(dialog); }} />
      </View>)}
    {!!message && <Text accessibilityLiveRegion="polite" style={{ color: colors.muted, fontSize: scale.type.label }}>{message}</Text>}
  </ScrollView>;
}
