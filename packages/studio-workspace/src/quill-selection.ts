import { plainText, type TextPosition } from './text-diff.ts';
import type { RunStyle } from '@nitro-forge/editor-controls/document/ribbon-model';

export type InputSelection = { start: number; end: number };

interface Inline { text: string; style?: RunStyle }
interface Block { kind: string; inlines: Inline[] }

function position(text: string, index: number): TextPosition {
  const lines = text.slice(0, index).split('\n');
  return { block: lines.length - 1, offset: Array.from(lines.at(-1) ?? '').length };
}

const paragraphKinds = ['para', 'h1', 'h2', 'h3', 'quote', 'list'];

export function selectedParagraph(state: unknown, text: string, selection: InputSelection | null) {
  if (!selection || selection.start < 0 || selection.end < selection.start || selection.end > text.length ||
      plainText(state) !== text) return null;
  const first = position(text, selection.start).block;
  const end = position(text, selection.end);
  if (end.block !== first && !(end.block === first + 1 && end.offset === 0)) return null;
  const kind = (state as { blocks?: Block[] } | null)?.blocks?.[first]?.kind;
  return kind && paragraphKinds.includes(kind) ? { block: first, kind } : null;
}

/** Native and web text inputs report UTF-16 indexes. Quill indexes Unicode scalars per block. */
export function selectedRuns(state: unknown, text: string, range: InputSelection | null) {
  if (!range || !Number.isInteger(range.start) || !Number.isInteger(range.end) ||
      range.start < 0 || range.end > text.length || range.start >= range.end) return null;
  if ([range.start, range.end].some(i => /[\uDC00-\uDFFF]/u.test(text.charAt(i)))) return null;
  const blocks = (state as { blocks?: Block[] } | null)?.blocks;
  if (!blocks || plainText(state) !== text) return null;
  const from = position(text, range.start);
  const to = position(text, range.end);
  const runs: RunStyle[] = [];
  for (let b = from.block; b <= to.block; b++) {
    const block = blocks[b];
    if (!block || !paragraphKinds.includes(block.kind)) return null;
    let offset = 0;
    for (const inline of block.inlines) {
      const end = offset + Array.from(inline.text).length;
      if (end > offset && (b !== from.block || end > from.offset) && (b !== to.block || offset < to.offset)) {
        runs.push(inline.style ?? {});
      }
      offset = end;
    }
  }
  return runs.length ? { from, to, runs } : null;
}
