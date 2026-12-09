import { forwardRef, useEffect, useMemo, type ComponentRef, useImperativeHandle, useRef } from 'react';
import { Platform } from 'react-native';
import { Button, Banner, ScrollView, Text, TextInput, SegmentedControl, View } from './ui';
import { useStore } from 'zustand';
import { createStore, type StoreApi } from 'zustand/vanilla';
import { workspaceThemes, resolveWorkspaceScale, type WorkspaceDensity } from './theme';
import { ForgeIcon } from '@nitro-forge/icons/native';
import { NavigationOutline } from '@nitro-forge/editor-controls/document/NavigationOutline';
import { manuscriptHeadings, plainText, textEdit } from './text-diff';
import { QuillManuscript } from './stage';
import { QuillFormatToolbar } from './quill-format-toolbar';
import { tokens } from './tokens';

export interface QuillTextEditorHandle {
  flush(): Promise<void>;
  isDirty(): boolean;
}
export interface QuillTextEditorProps {
  state: unknown;
  theme?: 'dark' | 'light';
  /** Chrome density never changes manuscript type or page geometry. */
  density?: WorkspaceDensity;
  apply: (op: string, payload?: unknown) => Promise<unknown>;
  reload: () => Promise<void>;
  documentTitle?: string;
  /** Show the title when the host does not already provide a document bar. */
  showDocumentTitle?: boolean;
}
const editorModes = [{ value: 'write', label: 'Write' }, { value: 'preview', label: 'Preview' }];
type InputRange = { start: number; end: number };
interface Draft {
  mode: 'write' | 'preview';
  selection: InputRange | null;
  jump: InputRange | null;
  outlineOpen: boolean;
  formatOpen: boolean;
  working: boolean;
  width: number;
  base: string;
  text: string;
  busy: boolean;
  conflict: boolean;
  error: string | null;
  status: string;
}
const errorMessage = (e: unknown) => e instanceof Error ? e.message : String(e);

/** A local document draft; only Apply text (or a host flush) writes to Quill. */
export const QuillTextEditor = forwardRef<QuillTextEditorHandle, QuillTextEditorProps>(function QuillTextEditor(props, ref) {
  const scale = resolveWorkspaceScale(props.density);
  const controlClass = 'rounded-sm' + (props.density === 'comfortable' ? ' min-h-12 min-w-12' : '');
  const storeRef = useRef<StoreApi<Draft> | null>(null);
  if (!storeRef.current) {
    const initial = plainText(props.state);
    storeRef.current = createStore<Draft>(() => ({ mode: 'write', selection: null, jump: null, outlineOpen: false, formatOpen: false, working: false, width: 0, base: initial, text: initial, busy: false, conflict: false, error: null, status: 'Write your document here.' }));
  }
  const store = storeRef.current;
  const width = useStore(store, s => s.width);
  const text = useStore(store, s => s.text);
  const mode = useStore(store, s => s.mode);
  const selection = useStore(store, s => s.selection);
  const jump = useStore(store, s => s.jump);
  const formatOpen = useStore(store, s => s.formatOpen);
  const outlineOpen = useStore(store, s => s.outlineOpen);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const headings = useMemo(() => manuscriptHeadings(props.state), [props.state]);
  useEffect(() => { if (jump) input.current?.focus(); }, [jump]);
  const busy = useStore(store, s => s.busy || s.working);
  const conflict = useStore(store, s => s.conflict);
  const error = useStore(store, s => s.error);
  const status = useStore(store, s => s.status);
  const dirty = useStore(store, s => s.text !== s.base);
  const current = useRef(props);
  current.current = props;
  const baseline = useRef(JSON.stringify(props.state));
  const pending = useRef<Promise<void> | null>(null);
  const operation = useRef<Promise<void> | null>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  useEffect(() => {
    if (pending.current || !props.state) return;
    const source = plainText(props.state);
    const draft = store.getState();
    const signature = JSON.stringify(props.state);
    if (signature === baseline.current) return;
    if (draft.text === draft.base) { baseline.current = signature; store.setState({ base: source, text: source, conflict: false, error: null }); }
    else store.setState({ conflict: true, error: 'The document changed while you were writing. Your draft is preserved. Copy it before loading the latest document.' });
  }, [props.state, store]);

  const flush = (): Promise<void> => {
    if (pending.current) return pending.current;
    const work = async () => {
      const draft = store.getState();
      if (draft.busy) throw new Error('Wait for the document operation to finish');
      if (draft.text === draft.base) return;
      if (!current.current.state) throw new Error('The document is still opening');
      if (draft.conflict) throw new Error('Resolve the document conflict before applying your draft');
      store.setState({ busy: true, error: null, status: 'Applying text…' });
      const api = current.current;
      let mutated = false;
      try {
        // Check the engine itself, since a change event may still be in flight.
        const result = await api.apply('describe') as { data: unknown };
        if (!mounted.current) throw new Error('The editor was closed');
        if (JSON.stringify(result.data) !== baseline.current) {
          store.setState({ conflict: true });
          throw new Error('The document changed. Your draft is preserved; copy it before loading the latest document.');
        }
        const edit = textEdit(draft.base, draft.text);
        // One engine command: the replace is atomic and one undo step.
        if (edit.remove || edit.insert) {
          await api.apply('replaceRange', { from: edit.from, to: edit.to, text: edit.insert });
          mutated = true;
        }
        const applied = await api.apply('describe') as { data: unknown };
        if (plainText(applied.data) !== draft.text) {
          if (mounted.current) store.setState({ conflict: true });
          throw new Error('The document changed during editing. Your draft is preserved; load the latest document after copying it.');
        }
        if (mounted.current) {
          baseline.current = JSON.stringify(applied.data);
          store.setState({ base: draft.text, conflict: false, status: 'Text applied to your document.' });
        }
        await api.reload();
      } catch (e) {
        if (mutated && mounted.current) {
          try { await api.reload(); } catch { /* Keep the original edit failure. */ }
        }
        if (mounted.current) {
          // The replace itself is atomic, but the post-edit check can still
          // find a concurrent change. Keep the draft and report a conflict
          // rather than retrying against stale offsets.
          store.setState({ error: errorMessage(e), conflict: store.getState().conflict || mutated, status: 'Text was not fully applied.' });
        }
        throw e;
      } finally {
        if (mounted.current) store.setState({ busy: false });
      }
    };
    pending.current = work().finally(() => { pending.current = null; });
    return pending.current;
  };
  // File saves and exports must include a formatting action already in flight.
  useImperativeHandle(ref, () => ({ flush: async () => { await operation.current; await flush(); }, isDirty: () => store.getState().text !== store.getState().base }));

  const afterDraft = (work: () => Promise<void>) => {
    if (operation.current || store.getState().busy || store.getState().conflict) return;
    store.setState({ working: true, error: null });
    operation.current = Promise.resolve().then(async () => {
      await flush();
      if (mounted.current) await work();
    }).finally(() => {
      operation.current = null;
      if (mounted.current) store.setState({ working: false });
    });
    void operation.current.catch(e => { if (mounted.current) store.setState({ error: errorMessage(e) }); });
  };

  const formatSelection = (format: (state: unknown) => { op: string; payload: unknown }) => afterDraft(async () => {
    const api = current.current;
    const result = await api.apply('describe') as { data: unknown };
    if (!mounted.current) return;
    if (JSON.stringify(result.data) !== baseline.current) {
      await api.reload();
      throw new Error('The document changed. Select the text again to format it.');
    }
    const command = format(result.data);
    await api.apply(command.op, command.payload);
    await api.reload();
  });

  const changeMode = (next: string) => {
    if (busy || next === mode) return;
    if (next === 'write') store.setState({ mode: 'write', selection: null });
    if (next === 'preview' && props.state) afterDraft(async () => {
      store.setState({ mode: 'preview', selection: null, jump: null, outlineOpen: false });
    });
  };

  const loadLatest = async () => {
    store.setState({ busy: true });
    try {
      const api = current.current;
      const result = await api.apply('describe') as { data: unknown };
      if (!mounted.current) return;
      const source = plainText(result.data);
      baseline.current = JSON.stringify(result.data);
      store.setState({ base: source, text: source, conflict: false, error: null, status: 'Latest document loaded.' });
      await api.reload();
    } catch (e) {
      if (mounted.current) store.setState({ error: errorMessage(e) });
    } finally {
      if (mounted.current) store.setState({ busy: false });
    }
  };
  const manuscriptFont = Platform.OS === 'android' ? 'serif' : scale.font.serif;
  const colors = workspaceThemes[props.theme ?? 'dark'];
  const wordCount = text.trim() ? text.trim().split(/\s+/u).length : 0;
  const compact = width < tokens.spacing.off600;
  const docked = width >= tokens.spacing.off800;
  const showFormat = mode === 'write' && (docked || formatOpen);
  const showOutline = mode === 'write' && headings.length > 0 && outlineOpen;
  const edge = { borderColor: colors.line, borderWidth: tokens.borderWidth.hairline };
  const formatPanel = showFormat && <QuillFormatToolbar state={props.state} selection={selection} text={text}
    colors={colors} disabled={busy || conflict || !props.state} onFormat={formatSelection} />;
  const outlinePanel = showOutline && <NavigationOutline headings={headings} disabled={busy || dirty || conflict}
    style={{ maxHeight: compact ? tokens.spacing.off132 : tokens.spacing.off360 }}
    {...(selection ? { caretBlock: text.slice(0, selection.start).split('\n').length - 1 } : {})}
    onJumpToHeading={heading => {
      const target = headings.find(item => item.block === heading.block);
      if (!target) return;
      const range = { start: target.start, end: target.end };
      store.setState({ outlineOpen: false, selection: range, jump: range });
    }} />;

  return <View style={{ flex: 1, minWidth: 0, minHeight: 0, backgroundColor: colors.deep }}
    onLayout={event => {
      const next = event.nativeEvent.layout.width;
      if (next > 0 && next !== store.getState().width) store.setState({ width: next });
    }}>
    <View style={{ backgroundColor: colors.raised, borderBottomColor: colors.line, borderBottomWidth: tokens.borderWidth.hairline,
      flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between',
      paddingHorizontal: scale.space.inset, paddingVertical: scale.space.stack, gap: scale.space.stack }}>
      {props.showDocumentTitle && <View style={{ flexDirection: 'row', alignItems: 'center', gap: scale.space.element,
        flexBasis: compact ? '100%' : 'auto', minWidth: 0, flexShrink: 1 }}>
        <ForgeIcon name="document-text" size={tokens.size.iconSm} color={colors.accent} reducedMotion />
        <Text accessibilityRole="header" numberOfLines={1} style={{ color: colors.text, flexShrink: 1,
          fontSize: scale.type.body, fontWeight: tokens.fontWeight.semibold }}>{props.documentTitle || 'Untitled document'}</Text>
      </View>}
      <SegmentedControl aria-label="Document view" value={mode} options={editorModes} onChange={changeMode}
        className="rounded-sm" segmentClassName="rounded-sm min-h-11" />
      {mode === 'write' && <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: scale.space.stack }}>
        {!docked && <Button title="Format" aria-label="Formatting tools" selected={formatOpen} size="sm"
          variant={formatOpen ? 'outline' : 'ghost'} cornerRadius={scale.radius.control} targetSize={scale.size.target}
          onPress={() => store.setState({ formatOpen: !formatOpen, outlineOpen: false })} />}
        {headings.length > 0 && <Button title="Outline" aria-label="Document outline" selected={outlineOpen}
          disabled={busy || conflict} variant={outlineOpen ? 'outline' : 'ghost'} size="sm" cornerRadius={scale.radius.control}
          targetSize={scale.size.target} onPress={() => {
            if (outlineOpen) store.setState({ outlineOpen: false });
            else afterDraft(async () => { store.setState({ outlineOpen: true, formatOpen: false }); });
          }} />}
      </View>}
    </View>
    {!docked && (showFormat || showOutline) && <ScrollView keyboardShouldPersistTaps="handled"
      style={{ flexGrow: 0, maxHeight: '40%', backgroundColor: colors.raised, borderBottomColor: colors.line,
        borderBottomWidth: tokens.borderWidth.hairline }} contentContainerStyle={{ padding: scale.space.inset }}>
      {formatPanel}{outlinePanel}
    </ScrollView>}
    {(error || conflict) && <Banner tone="danger" title={error ?? 'Your draft conflicts with the latest document.'}
      live="alert" className="rounded-sm" />}
    {conflict && <Button title="Discard draft and load latest document" aria-label="Discard draft and load latest document"
      disabled={busy} onPress={() => { void loadLatest(); }} variant="ghost" size="sm"
      cornerRadius={scale.radius.control} targetSize={scale.size.target} className={controlClass} />}
    <View style={{ flex: 1, minHeight: 0, flexDirection: 'row' }}>
      <ScrollView style={{ flex: 1, minWidth: 0 }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ flexGrow: 1, paddingHorizontal: compact ? scale.space.element : scale.space.canvas,
          paddingTop: compact ? scale.space.inset : scale.space.canvas, paddingBottom: scale.space.canvas }}>
        <View style={{ width: '100%', maxWidth: tokens.spacing.off792, alignSelf: 'center', minHeight: compact ? tokens.spacing.off520 : tokens.spacing.off760,
          backgroundColor: colors.paper, borderRadius: scale.radius.control, paddingHorizontal: compact ? tokens.spacing.off24 : tokens.spacing.fixedPage,
          paddingTop: compact ? tokens.spacing.fixedCanvas : tokens.spacing.fixedPage, paddingBottom: tokens.spacing.fixedPage, boxShadow: tokens.shadow.page }}>
          {mode === 'preview' ? <QuillManuscript state={props.state} /> : <TextInput ref={input} accessibilityLabel="Document text"
            {...(jump ? { selection: jump } : {})}
            onSelectionChange={event => store.setState({ selection: event.nativeEvent.selection, jump: null })} multiline editable={!busy && !!props.state} value={text}
            onChangeText={value => store.setState({ text: value, jump: null, outlineOpen: false, error: null, status: 'Draft changes' })}
            placeholder="Begin writing…" placeholderTextColor={colors.paperMuted} textAlignVertical="top"
            style={{ minHeight: tokens.spacing.off480, padding: 0, backgroundColor: 'transparent', color: colors.paperInk, fontFamily: manuscriptFont,
              fontSize: compact ? 17 : 19, lineHeight: compact ? 29 : 34, borderWidth: 0 }} />}
        </View>
      </ScrollView>
      {docked && mode === 'write' && <ScrollView keyboardShouldPersistTaps="handled" style={{ flexGrow: 0, flexShrink: 0,
        width: '28%', maxWidth: tokens.spacing.off360, backgroundColor: colors.base, borderLeftWidth: edge.borderWidth, borderLeftColor: edge.borderColor }}
        contentContainerStyle={{ gap: scale.space.group, padding: scale.space.group }}>
        {formatPanel}{outlinePanel}
      </ScrollView>}
    </View>
    <View style={{ backgroundColor: colors.raised, borderTopColor: colors.line, borderTopWidth: edge.borderWidth,
      flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', paddingHorizontal: scale.space.inset,
      gap: scale.space.stack, minHeight: scale.size.target }}>
      <Text accessibilityLiveRegion="polite" style={{ color: dirty ? colors.accent : colors.muted, fontSize: scale.type.label }}>
        {wordCount} {wordCount === 1 ? 'word' : 'words'} · {dirty ? status : props.state ? 'Up to date' : 'Opening…'}
      </Text>
      {mode === 'write' && <Button aria-label="Apply document text" title={busy ? 'Applying…' : 'Apply text'}
        disabled={busy || !dirty || conflict} loading={busy} onPress={() => { void flush().catch(() => {}); }}
        variant={dirty ? 'primary' : 'ghost'} tone="carolina" size="sm" cornerRadius={scale.radius.control}
        targetSize={scale.size.target} className={controlClass} />}
    </View>
  </View>;
});
