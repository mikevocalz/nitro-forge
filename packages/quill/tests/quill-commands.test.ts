import { describe, expect, it } from 'vitest';
import { buildDeck, runsWithoutValue, type ListedCommand } from '../embedding/quill-commands';

// Entries copied from WordCraft 0.20.2's `commands({})` in the live preview (2026-12-09).
const entry = (id: string, label: string, location: string, params = '{}'): ListedCommand => ({ id, label, location, params, enabled: true, shortcut: '' });
const listing: ListedCommand[] = [
  entry('text.insert', 'Type Text', 'Editing', '{"text": string, "raw"?: bool, "paragraphs"?: bool}'),
  entry('edit.paste', 'Paste', 'Home › Clipboard'),
  entry('edit.formatPainter', 'Format Painter', 'Home › Clipboard'),
  entry('edit.pasteText', 'Keep Text Only', 'Home › Clipboard › Paste'),
  entry('format.bold', 'Bold', 'Home › Font'),
  entry('format.color', 'Font Color', 'Home › Font', '{"color": string}'),
  entry('para.lineSpacing', 'Line Spacing', 'Home › Paragraph › Line Spacing', '{"value": number}'),
  entry('para.single', 'Single', 'Home › Paragraph › Line Spacing'),
  entry('view.ruler', 'Ruler', 'View › Show'),
  entry('view.gridlines', 'Gridlines', 'View › Show'),
  entry('table.merge', 'Merge Cells', 'Table Layout › Merge'),
  entry('mailings.envelopes', 'Envelopes', 'Mailings › Create'),
  entry('mailings.labels', 'Labels', 'Mailings › Create'),
];

describe('runsWithoutValue', () => {
  it('reads WordCraft parameter signatures', () => {
    expect(runsWithoutValue('{}')).toBe(true);
    expect(runsWithoutValue('{"raw"?: bool}')).toBe(true);
    expect(runsWithoutValue('{"text": string, "raw"?: bool}')).toBe(false);
  });
});

describe('buildDeck', () => {
  const deck = buildDeck(listing);
  const tab = (id: string) => deck.find(entry => entry.id === id);

  it('keeps WordCraft tab and group order and drops non-tab locations', () => {
    expect(deck.map(entry => entry.id)).toEqual(['Home', 'Mailings', 'View']);
    expect(tab('Home')?.groups.map(group => group.label)).toEqual(['Clipboard', 'Font', 'Paragraph']);
  });

  it('puts hinted commands up front and drop-down items in More', () => {
    const clipboard = tab('Home')!.groups[0]!;
    expect(clipboard.inline.map(command => command.id)).toEqual(['edit.paste', 'edit.formatPainter']);
    expect(clipboard.more).toEqual([{ label: 'Paste', commands: [expect.objectContaining({ id: 'edit.pasteText', label: 'Keep text only' })] }]);
  });

  it('leaves out commands that need an undocumented value, keeps ones a hint gives values for', () => {
    const ids = deck.flatMap(t => t.groups.flatMap(g => [...g.inline, ...g.more.flatMap(s => s.commands)])).map(c => c.id);
    expect(ids).not.toContain('format.color');
    expect(ids).toContain('para.lineSpacing');
  });

  it('never offers the ruler toggle', () => {
    const show = tab('View')!.groups.find(group => group.label === 'Show')!;
    expect(show.inline.map(command => command.id)).toEqual(['view.gridlines']);
  });

  it('shows unhinted groups by their first commands and adds table tabs only in a table', () => {
    expect(tab('Mailings')!.groups[0]!.inline.map(command => command.label)).toEqual(['Envelopes', 'Labels']);
    expect(tab('Table Layout')).toBeUndefined();
    expect(buildDeck(listing, { inTable: true }).find(entry => entry.id === 'Table Layout')?.contextual).toBe(true);
  });
});
