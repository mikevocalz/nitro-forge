import { RichTextRibbon } from '@nitro-forge/editor-controls/document/RichTextRibbon';
import { ribbonStateFor } from '@nitro-forge/editor-controls/document/ribbon-model';
import { Select, Text, View } from './ui';
import { tokens } from './tokens';
import { workspaceScale, type WorkspaceColors } from './theme';
import { selectedParagraph, selectedRuns, type InputSelection } from './quill-selection';

const paragraphOptions = [
  { value: 'para', label: 'Normal' }, { value: 'h1', label: 'Heading 1' },
  { value: 'h2', label: 'Heading 2' }, { value: 'h3', label: 'Heading 3' },
  { value: 'quote', label: 'Quote' }, { value: 'list', label: 'List' },
];

interface Props {
  colors: WorkspaceColors;
  selection: InputSelection | null;
  text: string;
  state: unknown;
  disabled: boolean;
  onFormat: (format: (state: unknown) => { op: string; payload: unknown }) => void;
}

export function QuillFormatToolbar({ selection, text, state, disabled, colors, onFormat }: Props) {
  const selected = selectedRuns(state, text, selection);
  const paragraph = selectedParagraph(state, text, selection);
  return <View style={{ gap: workspaceScale.space.element }}>
    <Text accessibilityRole="header" style={{ color: colors.text, fontWeight: tokens.fontWeight.semibold, fontSize: workspaceScale.type.body }}>Typography</Text>
    <Select label="Paragraph style" value={paragraph?.kind ?? ''} disabled={disabled || !selection}
      options={paragraphOptions} onValueChange={kind => onFormat(latest => {
        const target = selectedParagraph(latest, text, selection);
        if (!target) throw new Error('Place the cursor in one paragraph to change its style.');
        return { op: 'setBlockKind', payload: { block: target.block, kind } };
      })} />
    <RichTextRibbon characterColors={{ text: colors.text, selectedText: colors.accent, selectedBackground: colors.soft }}
      className="rounded-sm" style={{ alignSelf: 'flex-start', maxWidth: '100%', padding: 0,
      backgroundColor: colors.raised, borderColor: colors.line, borderWidth: tokens.borderWidth.hairline, borderRadius: workspaceScale.radius.control }} state={ribbonStateFor(selected?.runs ?? [])}
    disabled={disabled || !selection || selection.start === selection.end}
    onToggle={toggle => onFormat(latest => {
      const range = selectedRuns(latest, text, selection);
      if (!range) throw new Error('Select text in the current document to format it.');
      const enabled = ribbonStateFor(range.runs)[toggle] !== true;
      return { op: 'applyStyle', payload: { from: range.from, to: range.to, style: { [toggle]: enabled } } };
    })} />
  </View>;
}
