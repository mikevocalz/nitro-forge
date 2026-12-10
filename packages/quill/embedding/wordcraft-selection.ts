/**
 * Classifies the WordCraft selection into the context Quill's contextual bar
 * follows. Pure: it reads responses the page API already returned, recorded
 * from WordCraft 0.20.2 in `tests/fixtures/wordcraft-host.json`.
 *
 * What the API reports, verified 2026-12-09:
 * - `document.selection` → `{anchor, focus, text, format}`; a position is
 *   `{story, path, off}`. `path` is `[block]` for a body paragraph and
 *   `[block, row, column, paragraph]` inside a table cell. `off` counts UTF-8
 *   bytes of the paragraph text, in which each inline object (comment marker,
 *   ink stroke, picture) is one U+FFFC, three bytes long.
 * - `document.paragraph {path}` → `{paragraph: {text, runs, objects?}}`, the
 *   objects in the order their U+FFFC appear.
 * - `review.changes` → `[{kind, start, end, text, author, date}]`.
 * - `view.state` → `draw.mode` is `"select"` or an object such as `{pen: "pen"}`.
 * - `commands({search})` reports `table.insertRowBelow` enabled only inside a table.
 * - With no document open these calls throw "No document is open".
 */

/** The selection contexts Quill's contextual bar distinguishes. */
export type SelectionContext = 'text' | 'table' | 'trackedChange' | 'comment' | 'ink' | 'none';

/** A WordCraft document position. */
export interface WordCraftPosition { readonly story: string; readonly path: readonly number[]; readonly off: number }
/** What `document.selection` returns (the fields the classifier reads). */
export interface WordCraftSelection { readonly anchor: WordCraftPosition; readonly focus: WordCraftPosition; readonly text: string }
/** One inline object of a paragraph. Comment markers carry `type`; ink strokes carry `freeform.ink`. */
export interface WordCraftInlineObject {
  readonly type?: string;
  readonly id?: number;
  readonly kind?: string;
  readonly freeform?: { readonly ink?: string | null } | null;
}
/** What `document.paragraph` returns under `paragraph`. */
export interface WordCraftParagraph { readonly text: string; readonly objects?: readonly WordCraftInlineObject[] }
/** One entry of `review.changes`. */
export interface WordCraftChange {
  readonly kind: string;
  readonly start: WordCraftPosition;
  readonly end: WordCraftPosition;
}

/** Everything the classifier reads. Fields are `null` when the call failed or was not made. */
export interface SelectionInputs {
  /** False on the start screen, in File (backstage) and while a dialog is open. */
  readonly editing: boolean;
  readonly selection: WordCraftSelection | null;
  /** The paragraph that holds the selection anchor. */
  readonly paragraph: WordCraftParagraph | null;
  readonly changes: readonly WordCraftChange[] | null;
  /** `view.state().draw.mode`. */
  readonly drawMode: unknown;
  /** Whether `table.insertRowBelow` is enabled. */
  readonly tableCommandsEnabled: boolean | null;
}

const OBJECT_CHAR = '￼';

function utf8Length(codePoint: number): number {
  return codePoint < 0x80 ? 1 : codePoint < 0x800 ? 2 : codePoint < 0x10000 ? 3 : 4;
}

/** Byte range `[start, end)` of each inline object in a paragraph, in `objects` order. */
export function objectRanges(paragraph: WordCraftParagraph): { start: number; end: number; object: WordCraftInlineObject }[] {
  const objects = paragraph.objects ?? [];
  const ranges: { start: number; end: number; object: WordCraftInlineObject }[] = [];
  let offset = 0;
  for (const char of paragraph.text) {
    const width = utf8Length(char.codePointAt(0)!);
    if (char === OBJECT_CHAR && ranges.length < objects.length) ranges.push({ start: offset, end: offset + width, object: objects[ranges.length]! });
    offset += width;
  }
  return ranges;
}

const samePath = (a: readonly number[], b: readonly number[]) => a.length === b.length && a.every((step, i) => step === b[i]);

function span(selection: WordCraftSelection): { path: readonly number[]; start: number; end: number } | null {
  if (!samePath(selection.anchor.path, selection.focus.path) || selection.anchor.story !== selection.focus.story) return null;
  return {
    path: selection.anchor.path,
    start: Math.min(selection.anchor.off, selection.focus.off),
    end: Math.max(selection.anchor.off, selection.focus.off),
  };
}

/** True when an ink tool (pen, pencil, highlighter, eraser, lasso) is active rather than selection. */
export function inkToolActive(drawMode: unknown): boolean {
  return drawMode != null && drawMode !== 'select';
}

/** True when the selection is exactly one inline object and that object is an ink stroke. */
export function selectsInkObject(selection: WordCraftSelection, paragraph: WordCraftParagraph | null): boolean {
  const range = span(selection);
  if (!range || !paragraph || range.start === range.end) return false;
  const hit = objectRanges(paragraph).filter(entry => entry.start >= range.start && entry.end <= range.end);
  return hit.length === 1 && hit[0]!.end - hit[0]!.start === range.end - range.start && !!hit[0]!.object.freeform?.ink;
}

/** True when the selection, or the caret, lies inside a tracked insertion or deletion. */
export function touchesTrackedChange(selection: WordCraftSelection, changes: readonly WordCraftChange[]): boolean {
  const positions = [selection.anchor, selection.focus];
  const range = span(selection);
  return changes.some(change => {
    if (!samePath(change.start.path, change.end.path)) {
      return positions.some(pos => samePath(pos.path, change.start.path) || samePath(pos.path, change.end.path));
    }
    if (range && samePath(range.path, change.start.path)) return range.start <= change.end.off && range.end >= change.start.off;
    return positions.some(pos => samePath(pos.path, change.start.path) && pos.off >= change.start.off && pos.off <= change.end.off);
  });
}

/**
 * True when the selection lies between a comment's start and end markers in
 * one paragraph. Comments that span paragraphs are not detected: their
 * markers sit in different paragraphs and the API reports no range for them.
 */
export function insideComment(selection: WordCraftSelection, paragraph: WordCraftParagraph | null): boolean {
  const range = span(selection);
  if (!range || !paragraph) return false;
  const markers = objectRanges(paragraph);
  return markers.some(start => {
    if (start.object.type !== 'commentStart') return false;
    const end = markers.find(entry => entry.object.type === 'commentEnd' && entry.object.id === start.object.id && entry.start >= start.end);
    return !!end && range.start >= start.end && range.end <= end.start;
  });
}

/** True when the selection is inside a table cell, by command availability or, failing that, by its path. */
export function insideTable(selection: WordCraftSelection, tableCommandsEnabled: boolean | null): boolean {
  if (tableCommandsEnabled !== null) return tableCommandsEnabled;
  return selection.anchor.path.length > 1;
}

/**
 * The context for the current selection. The most specific wins: ink, then
 * a tracked change, then a comment, then a table, then plain text. `none`
 * when nothing is being edited (start screen, File, an open dialog, or no
 * selection reported).
 */
export function classifySelection(inputs: SelectionInputs): SelectionContext {
  if (!inputs.editing) return 'none';
  if (inkToolActive(inputs.drawMode)) return 'ink';
  const selection = inputs.selection;
  if (!selection) return 'none';
  if (selectsInkObject(selection, inputs.paragraph)) return 'ink';
  if (inputs.changes && touchesTrackedChange(selection, inputs.changes)) return 'trackedChange';
  if (insideComment(selection, inputs.paragraph)) return 'comment';
  if (insideTable(selection, inputs.tableCommandsEnabled)) return 'table';
  return 'text';
}
