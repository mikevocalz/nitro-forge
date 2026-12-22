/** Quill offsets count Unicode codepoints and use newlines between blocks. */
export type TextPosition = { block: number; offset: number };
export function textPosition(text: string, offset: number): TextPosition {
  let block = 0;
  let column = 0;
  const points = Array.from(text);
  if (!Number.isInteger(offset) || offset < 0 || offset > points.length) throw new Error('Invalid text offset');
  for (let i = 0; i < offset; i++) {
    if (points[i] === '\n') { block++; column = 0; } else column++;
  }
  return { block, offset: column };
}
interface OutlineBlock { kind?: string; inlines?: { text?: string }[] }
function documentBlocks(state: unknown): OutlineBlock[] {
  const blocks = (state as { blocks?: OutlineBlock[] } | null)?.blocks;
  return Array.isArray(blocks) ? blocks : [];
}

const blockText = (block: OutlineBlock) => block.inlines?.map(run => run.text ?? '').join('') ?? '';

/** Input selections use UTF-16 offsets, including one newline between top-level blocks. */
export function manuscriptHeadings(state: unknown) {
  let offset = 0;
  return documentBlocks(state).flatMap((block, index) => {
    const text = blockText(block);
    const start = offset;
    offset += text.length + 1;
    if (block.kind !== 'h1' && block.kind !== 'h2' && block.kind !== 'h3') return [];
    return [{ id: String(index), level: Number(block.kind.slice(1)), block: index, text, start, end: start + text.length }];
  });
}
export function plainText(state: unknown): string {
  return documentBlocks(state).map(blockText).join('\n');
}
export function textEdit(before: string, after: string) {
  const a = Array.from(before), b = Array.from(after);
  let start = 0;
  while (start < a.length && start < b.length && a[start] === b[start]) start++;
  let endA = a.length, endB = b.length;
  while (endA > start && endB > start && a[endA - 1] === b[endB - 1]) { endA--; endB--; }
  return { from: textPosition(before, start), to: textPosition(before, endA),
    remove: endA > start, insert: b.slice(start, endB).join('') };
}
