import { useEffect, useState } from 'react';
import {
  Banner,
  Button,
  ScrollView,
  Select,
  TabBar,
  Text,
  TextInput,
  View,
} from '@nitro-forge/studio-workspace/ui';
import { forgeRadius, workspaceThemes } from '@nitro-forge/studio-workspace/theme';
import type { FolioDocument, FolioFormField } from '@nitro-forge/folio';

interface Props {
  document: FolioDocument;
  state: unknown;
  theme: 'light' | 'dark';
  disabled: boolean;
  perform(work: () => Promise<unknown>): Promise<void>;
}

async function inspect(doc: FolioDocument, index: number) {
  const pages = (await doc.listPageInfo()).data.pages;
  const page = Math.min(index, pages.length - 1);
  if (page < 0) throw new Error('This document has no pages.');
  const text = await doc.pageText(page).then(
    (r) => r.data.text,
    () => '',
  );
  const notes = (await doc.listAnnotations(page)).data.annots;
  const fields = (await doc.listFormFields()).data.fields.filter((f) => f.page === page);
  return { pages, page, text, notes, fields };
}

function FormInput({
  field,
  commit,
  theme,
}: {
  field: FolioFormField;
  commit(value: string): void;
  theme: Props['theme'];
}) {
  const start = typeof field.v === 'string' ? field.v : '';
  const [draft, update] = useState(start);
  const colors = workspaceThemes[theme];
  const label = field.name || 'Unnamed field';
  if (field.ft !== 'Tx' || (field.ff ?? 0) & 1) {
    return (
      <Text style={{ color: colors.muted }}>
        {label} · {field.signature ? 'Signature field' : start || 'Read only'}
      </Text>
    );
  }
  return (
    <View style={{ gap: 6 }}>
      <Text style={{ color: colors.text }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        value={draft}
        onChangeText={update}
        style={{ padding: 10, backgroundColor: colors.deep, color: colors.text, borderRadius: forgeRadius.sm }}
      />
      <Button
        title="Apply value"
        aria-label={'Apply value for ' + label}
        disabled={draft === start}
        onPress={() => commit(draft)}
        cornerRadius={forgeRadius.sm}
      />
    </View>
  );
}

const sections = ['Pages', 'Notes', 'Forms'] as const;

export function FolioInspector({ document, state, theme, disabled, perform }: Props) {
  const [page, select] = useState(0);
  const [panel, show] = useState<(typeof sections)[number]>('Pages');
  const [data, load] = useState<Awaited<ReturnType<typeof inspect>>>();
  const [note, edit] = useState('');
  const [error, fail] = useState('');
  const colors = workspaceThemes[theme];
  useEffect(() => {
    let current = true;
    if (disabled) return;
    load(undefined);
    fail('');
    void inspect(document, page).then(
      (result) => {
        if (!current) return;
        select(result.page);
        load(result);
      },
      (err) => {
        if (current) fail(err instanceof Error ? err.message : String(err));
      },
    );
    return () => {
      current = false;
    };
  }, [document, page, state, disabled]);
  const info = data?.pages[page];
  if (error) return <Banner title={error} tone="danger" />;
  if (!data || !info || data.page !== page) return <Text style={{ color: colors.muted }}>Reading page…</Text>;
  const write = (action: () => Promise<unknown>, after?: () => void) => {
    if (!disabled)
      void perform(action)
        .then(after)
        .catch(() => {});
  };
  const command = (title: string, work: () => Promise<unknown>, inactive = false, after?: () => void) => (
    <Button
      title={title}
      variant="outline"
      disabled={disabled || inactive}
      cornerRadius={forgeRadius.sm}
      onPress={() => write(work, after)}
    />
  );
  const box = info.mediabox ?? [0, 0, 612, 792];
  return (
    <ScrollView
      style={{ flex: 1 }}
      keyboardShouldPersistTaps="handled"
      contentContainerStyle={{ gap: 14, padding: 14 }}
    >
      <Select
        label="Page"
        value={String(page)}
        disabled={disabled}
        options={data.pages.map((p, i) => ({
          label: 'Page ' + (i + 1) + ' · ' + p.rotate + '°',
          value: String(i),
        }))}
        onValueChange={(v) => {
          select(Number(v));
          edit('');
        }}
      />
      <TabBar
        semantics="tabs"
        density="compact"
        aria-label="Page tools"
        tabs={sections.map((key) => ({
          key,
          label: key,
          active: panel === key,
          icon: null,
          onPress: () => show(key),
        }))}
      />
      {panel === 'Pages' && (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {command('Rotate 90°', () => document.rotatePage(page, (info.rotate + 90) % 360))}
          {command(
            'Duplicate',
            () => document.duplicatePage(page),
            false,
            () => select(page + 1),
          )}
          {command(
            'Insert blank',
            () => document.insertBlankPage(page + 1),
            false,
            () => select(page + 1),
          )}
          {command(
            'Move earlier',
            () => document.movePage(page, page - 1),
            !page,
            () => select(page - 1),
          )}
          {command(
            'Move later',
            () => document.movePage(page, page + 1),
            page + 1 >= data.pages.length,
            () => select(page + 1),
          )}
        </View>
      )}
      {panel === 'Notes' && (
        <>
          <TextInput
            accessibilityLabel="Page note"
            value={note}
            onChangeText={edit}
            editable={!disabled}
            placeholder="Add a note or bookmark"
            placeholderTextColor={colors.muted}
            style={{ color: colors.text, backgroundColor: colors.deep, padding: 12, borderRadius: forgeRadius.sm }}
          />
          {command(
            'Add note',
            () => document.addAnnotation(page, [box[0] + 12, box[3] - 36, 24, 24], note.trim(), 'Text'),
            !note.trim(),
            () => edit(''),
          )}
          {command(
            'Add bookmark',
            () => document.addBookmark(note.trim(), page),
            !note.trim(),
            () => edit(''),
          )}
          {data.notes.map((n) => (
            <View key={n.id} style={{ gap: 6 }}>
              <Text style={{ color: colors.text }}>{n.contents || n.subtype}</Text>
              {n.subtype === 'Text' && command('Remove note', () => document.removeAnnotation(page, n.id))}
            </View>
          ))}
        </>
      )}
      {panel === 'Forms' &&
        (data.fields.length ? (
          data.fields.map((field, i) => (
            <FormInput
              key={field.annot ?? i}
              field={field}
              theme={theme}
              commit={(value) =>
                write(() =>
                  document.fillFormField(
                    page,
                    field.annot == null ? { field: field.name } : { annot: field.annot },
                    value,
                  ),
                )
              }
            />
          ))
        ) : (
          <Text style={{ color: colors.muted }}>No form fields on this page.</Text>
        ))}
      <View style={{ padding: 20, gap: 12, backgroundColor: colors.paper, borderRadius: forgeRadius.sm }}>
        <Text style={{ color: colors.paperMuted }}>
          Page {page + 1} of {data.pages.length} · Text view
        </Text>
        <Text selectable style={{ color: colors.paperInk, fontSize: 16, lineHeight: 24 }}>
          {data.text.trim() || 'No extractable text on this page.'}
        </Text>
      </View>
    </ScrollView>
  );
}
