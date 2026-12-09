import { forwardRef, useCallback, useEffect, useRef, useState } from 'react';
import { ScrollView, Text, TextInput, View } from 'react-native';
import type { DocumentHandle } from '@nitro-forge/ignition';
import { Select } from '@nyc-tron/ui/components/Select';
import { SegmentedControl } from '@nyc-tron/ui/components/SegmentedControl';
import { Banner as TronBanner } from '@nyc-tron/ui/components/feedback/Banner';
import { Button } from './nyc-tron-button';
import { QuillTextEditor, type QuillTextEditorHandle, type QuillTextEditorProps } from './text-editor';
import { Banner, QuillUIProvider, type QuillUIComponents } from './ui';

export type QuillEditorHandle = QuillTextEditorHandle;
export interface QuillEditorProps extends Pick<QuillTextEditorProps, 'theme' | 'density' | 'documentTitle'> {
  /** Owned by the embedding app. Replacing the document starts a fresh draft. */
  document: { readonly handle: DocumentHandle };
  components?: QuillUIComponents;
}

const nativeComponents: QuillUIComponents = {
  View, Text, Select, Button, Banner: TronBanner, SegmentedControl,
  ScrollView: ScrollView as unknown as QuillUIComponents['ScrollView'],
  TextInput: TextInput as unknown as QuillUIComponents['TextInput'],
};

const EditorSession = forwardRef<QuillEditorHandle, QuillEditorProps>(function EditorSession(
  { document: { handle }, components = nativeComponents, ...appearance }, ref,
) {
  const [snapshot, setSnapshot] = useState<unknown>(null);
  const [error, setError] = useState<string | null>(null);
  const request = useRef(0);
  const apply = useCallback((op: string, payload?: unknown) => handle.apply(op, payload), [handle]);
  const reload = useCallback(async () => {
    const revision = ++request.current;
    try {
      const result = await handle.apply('describe');
      if (request.current === revision) {
        setSnapshot(result.data);
        setError(null);
      }
    } catch (cause) {
      if (request.current === revision) setError(cause instanceof Error ? cause.message : String(cause));
    }
  }, [handle]);
  useEffect(() => {
    const off = handle.on(event => {
      if (event.kind === 'document:changed' || event.kind === 'document:restored') void reload();
    });
    void reload();
    return () => { ++request.current; off(); };
  }, [handle, reload]);
  return <QuillUIProvider value={components}>
    {error && <Banner tone="danger" title={error} live="alert" />}
    <QuillTextEditor {...appearance} ref={ref} state={snapshot} apply={apply} reload={reload} />
  </QuillUIProvider>;
});

/** Mount in a React Native screen with a caller-owned QuillDocument. */
export const QuillEditor = forwardRef<QuillEditorHandle, QuillEditorProps>(function QuillEditor(props, ref) {
  const handle = props.document.handle;
  const [session, setSession] = useState({ handle, key: 0 });
  if (handle !== session.handle) {
    setSession({ handle, key: session.key + 1 });
    return null;
  }
  return <EditorSession key={session.key} {...props} ref={ref} />;
});
