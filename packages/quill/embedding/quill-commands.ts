/**
 * WordCraft's tab-by-tab command flow, rebuilt for Quill's floating command
 * deck.
 *
 * The flow comes from WordCraft itself: `commands({})` lists every command
 * with its ribbon `location` ("Home › Paragraph › Line Spacing"), its label,
 * its parameter signature and its shortcut (checked in the live preview on
 * 2026-12-09: 685 commands, 486 that run without a value). `buildDeck` turns
 * that listing into tabs and groups in WordCraft's order, so a Word user finds
 * every command where they expect it. Only the presentation is Forge's: each
 * group shows a few commands up front and keeps the rest, including
 * WordCraft's drop-down menus, in a "More" menu.
 *
 * `deckHints` picks the up-front commands and gives them icons or glyphs.
 * A command that needs a value WordCraft does not document stays out unless a
 * hint supplies its values (`options`). `view.ruler` is never offered: Quill
 * keeps both rulers on.
 */
import type { IconName } from './quill-chrome.web';

/** One entry of WordCraft's `commands({})` listing. */
export interface ListedCommand {
  readonly id: string;
  readonly label: string;
  readonly location: string;
  readonly params: string;
  readonly enabled: boolean;
  readonly shortcut?: string;
}

/** How Quill presents one command. */
export interface DeckHint {
  readonly label?: string;
  readonly icon?: IconName;
  /** One or two characters set in type (B, I, U, x²). */
  readonly glyph?: string;
  /** Values offered as a menu, for a command that takes one. */
  readonly options?: readonly { readonly label: string; readonly params: object }[];
}

export interface DeckCommand {
  readonly id: string;
  readonly label: string;
  readonly shortcut: string;
  readonly icon?: IconName;
  readonly glyph?: string;
  readonly options?: DeckHint['options'];
}
export interface DeckMenuSection { readonly label: string; readonly commands: readonly DeckCommand[] }
export interface DeckGroup { readonly label: string; readonly inline: readonly DeckCommand[]; readonly more: readonly DeckMenuSection[] }
export interface DeckTab { readonly id: string; readonly label: string; readonly groups: readonly DeckGroup[]; readonly contextual?: boolean }

/** WordCraft's ribbon tabs, in order (`ribbon::TABS`, engine 0.20.2). File opens the document browser instead. */
export const deckTabOrder = ['Home', 'Insert', 'Draw', 'Design', 'Layout', 'References', 'Mailings', 'Review', 'View', 'Developer', 'Citations', 'Help'] as const;
/** Tabs Word shows only while the selection is in a table. */
export const tableTabs = ['Table Design', 'Table Layout'] as const;
/**
 * Word's group order inside each tab. WordCraft's listing is sorted by command,
 * not by ribbon position, so groups would otherwise come out in a different order
 * ("Editing" first on Home). Groups not named here follow, in listing order.
 */
export const groupOrder: Readonly<Record<string, readonly string[]>> = {
  Home: ['Clipboard', 'Font', 'Paragraph', 'Styles', 'Editing', 'Voice', 'Editor'],
  Insert: ['Pages', 'Tables', 'Illustrations', 'Links', 'Comments', 'Header & Footer', 'Text', 'Symbols'],
  Draw: ['Tools', 'Pens', 'Convert', 'Replay'],
  Layout: ['Page Setup', 'Breaks', 'Paragraph', 'Arrange'],
  References: ['Table of Contents', 'Footnotes', 'Research', 'Citations & Bibliography', 'Captions', 'Index', 'Table of Authorities'],
  Mailings: ['Create', 'Start Mail Merge', 'Write & Insert Fields', 'Preview Results', 'Finish'],
  Review: ['Proofing', 'Speech', 'Accessibility', 'Language', 'Comments', 'Tracking', 'Changes', 'Compare', 'Protect', 'Ink'],
  View: ['Views', 'Immersive', 'Page Movement', 'Show', 'Display', 'Zoom', 'Dark Mode', 'Window', 'Macros', 'Templates'],
  'Table Layout': ['Table', 'Draw', 'Rows & Columns', 'Merge', 'Cell Size', 'Alignment', 'Data'],
  'Table Design': ['Table Style Options', 'Table Styles', 'Borders'],
};

/** Commands a group shows up front when Quill has no hint for any of them. */
const INLINE_FALLBACK = 4;
/** Never offered: Quill keeps WordCraft's rulers on. */
const NEVER = new Set(['view.ruler']);

const sentence = (label: string) => label.replace(/(?<=\S )([A-Z])(?=[a-z])/g, letter => letter.toLowerCase());

export const deckHints: Readonly<Record<string, DeckHint>> = {
  'edit.paste': { icon: 'paste' }, 'edit.cut': { icon: 'cut' }, 'edit.copy': { icon: 'copy' }, 'edit.formatPainter': { label: 'Format painter' },
  'format.bold': { glyph: 'B' }, 'format.italic': { glyph: 'I' }, 'format.underline': { glyph: 'U' }, 'format.strikethrough': { glyph: 'S' },
  'format.subscript': { glyph: 'x₂' }, 'format.superscript': { glyph: 'x²' }, 'format.growFont': { glyph: 'A+' }, 'format.shrinkFont': { glyph: 'A−' },
  'format.changeCase': { glyph: 'Aa' }, 'format.highlight': { icon: 'highlighter' }, 'format.clear': { label: 'Clear formatting' },
  'para.bullets': { icon: 'bullets' }, 'para.numbering': { icon: 'numbering' },
  'para.outdent': { icon: 'promote', label: 'Decrease indent' }, 'para.indent': { icon: 'demote', label: 'Increase indent' },
  'para.alignLeft': { icon: 'alignLeft' }, 'para.alignCenter': { icon: 'alignCenter' }, 'para.alignRight': { icon: 'alignRight' }, 'para.justify': { icon: 'justify' },
  'para.lineSpacing': { label: 'Line spacing', options: [1, 1.15, 1.5, 2, 2.5, 3].map(value => ({ label: String(value), params: { value } })) },
  'view.marks': { icon: 'marks', label: 'Show marks' },
  'para.normal': { label: 'Normal' }, 'para.heading1': { label: 'Heading 1' }, 'para.heading2': { label: 'Heading 2' }, 'para.heading3': { label: 'Heading 3' },
  'styles.pane': { icon: 'styles', label: 'All styles' },
  'edit.find': { icon: 'zoomIn' }, 'select.all': { label: 'Select all' },
  'insert.coverPage': {}, 'insert.blankPage': {}, 'insert.pageBreak': { icon: 'pageBreak' }, 'insert.table': { icon: 'table' },
  'insert.picture': { icon: 'picture' }, 'insert.shape': {}, 'insert.link': { icon: 'link' }, 'insert.header': {}, 'insert.footer': {},
  'insert.pageNumber': {}, 'insert.textBox': { icon: 'textBox' }, 'insert.dateTime': { icon: 'date' }, 'insert.equation': {},
  'insert.horizontalLine': { icon: 'rule' },
  'draw.select': { icon: 'write' }, 'draw.lasso': { icon: 'lasso' }, 'draw.pen': { icon: 'ink' }, 'draw.pencil': { icon: 'pencil' },
  'draw.highlighter': { icon: 'highlighter' }, 'draw.eraser': { icon: 'eraser' },
  'layout.margins': {}, 'layout.orientation': {}, 'layout.columns': {}, 'layout.pageSetup': { icon: 'page' },
  'references.toc': { icon: 'outline' }, 'references.footnote': {}, 'references.nextFootnote': { icon: 'next' },
  'review.spelling': { icon: 'check' }, 'review.newComment': { icon: 'comment' },
  'review.previousComment': { icon: 'chevronLeft' }, 'review.nextComment': { icon: 'chevronRight' },
  'review.trackChanges': { icon: 'track' }, 'review.accept': { icon: 'check' }, 'review.reject': { icon: 'close' },
  'review.previousChange': { icon: 'chevronLeft' }, 'review.nextChange': { icon: 'chevronRight' },
  'view.zoomOut': { icon: 'zoomOut' }, 'view.zoomIn': { icon: 'zoomIn' }, 'view.pageWidth': { icon: 'fitWidth' },
  'view.printLayout': { icon: 'page' }, 'view.outline': { icon: 'outline' },
  'table.insertRowAbove': { icon: 'rowAbove' }, 'table.insertRowBelow': { icon: 'rowBelow' },
  'table.insertColumnLeft': { icon: 'colLeft' }, 'table.insertColumnRight': { icon: 'colRight' },
  'table.deleteRow': { icon: 'rowDelete' }, 'table.deleteColumn': { icon: 'colDelete' }, 'table.merge': { icon: 'merge' }, 'table.split': { icon: 'split' },
};

/** True when `params` (WordCraft's signature, e.g. `{"text": string, "raw"?: bool}`) has no required field. */
export function runsWithoutValue(params: string): boolean {
  return ![...params.matchAll(/"(\w+)"(\?)?\s*:/g)].some(match => !match[2]);
}

function toCommand(entry: ListedCommand, hint: DeckHint | undefined): DeckCommand {
  return {
    id: entry.id, label: hint?.label ?? sentence(entry.label), shortcut: entry.shortcut ?? '',
    ...(hint?.icon ? { icon: hint.icon } : {}), ...(hint?.glyph ? { glyph: hint.glyph } : {}), ...(hint?.options ? { options: hint.options } : {}),
  };
}

/**
 * Tabs and groups from WordCraft's listing, in its order. `inTable` adds the
 * table tabs. A tab with nothing runnable is left out.
 */
export function buildDeck(listing: readonly ListedCommand[], { inTable = false, hints = deckHints } = {}): DeckTab[] {
  const tabIds: string[] = [...deckTabOrder, ...(inTable ? tableTabs : [])];
  const groups = new Map<string, Map<string, { label: string; inline: DeckCommand[]; sections: Map<string, DeckCommand[]>; seen: Set<string> }>>();
  for (const entry of listing) {
    const [tab, group, menu] = entry.location.split(' › ').map(part => part.trim());
    if (!tab || !group || !tabIds.includes(tab) || NEVER.has(entry.id)) continue;
    const hint = hints[entry.id];
    if (!runsWithoutValue(entry.params) && !hint?.options) continue;
    const byGroup = groups.get(tab) ?? new Map();
    groups.set(tab, byGroup);
    const slot = byGroup.get(group) ?? { label: group.replace(/ & /g, ' and '), inline: [], sections: new Map(), seen: new Set() };
    byGroup.set(group, slot);
    if (slot.seen.has(entry.id)) continue;
    slot.seen.add(entry.id);
    const command = toCommand(entry, hint);
    if (hint && !menu) slot.inline.push(command);
    else {
      const key = menu ?? '';
      slot.sections.set(key, [...(slot.sections.get(key) ?? []), command]);
    }
  }
  return tabIds.flatMap(id => {
    const byGroup = groups.get(id);
    if (!byGroup) return [];
    const order = groupOrder[id] ?? [];
    const rank = (name: string) => { const at = order.indexOf(name); return at < 0 ? order.length : at; };
    const tabGroups = [...byGroup.entries()].sort(([a], [b]) => rank(a) - rank(b)).map(([, slot]) => {
      let inline = slot.inline;
      const sections = new Map(slot.sections);
      // A group Quill has no hints for shows its first few direct commands up front.
      if (!inline.length) {
        const direct = sections.get('') ?? [];
        inline = direct.slice(0, INLINE_FALLBACK);
        sections.set('', direct.slice(INLINE_FALLBACK));
      }
      const more = [...sections.entries()].filter(([, commands]) => commands.length)
        .map(([label, commands]) => ({ label: label.replace(/ & /g, ' and '), commands }));
      return { label: slot.label, inline, more };
    }).filter(group => group.inline.length || group.more.length);
    return tabGroups.length ? [{ id, label: id, groups: tabGroups, ...((tableTabs as readonly string[]).includes(id) ? { contextual: true } : {}) }] : [];
  });
}
