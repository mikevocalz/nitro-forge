import { byteLength, fromBytes } from '../../studio-workspace/office-web/sentences';
import type { ReadPart, ReadSource } from '../../studio-workspace/office-web/read-aloud.web';

type Execute = (id: string, params: object) => Promise<unknown>;
type Pos = { story: unknown; path: number[]; off: number };
type Block = { type: string; index: number; text: string; cells?: string[][]; languageRuns?: { lang: string }[] };

const same = (a: number[], b: number[]) => a.length === b.length && a.every((value, i) => value === b[i]);
const before = (a: Pos, b: Pos) => {
  for (let i = 0; i < Math.max(a.path.length, b.path.length); i++) {
    const step = (a.path[i] ?? -1) - (b.path[i] ?? -1);
    if (step) return step < 0;
  }
  return a.off < b.off;
};

/** Paragraphs and table cells from the open document, starting at the caret or covering the selection. */
export function quillReader(editor: { execute: Execute; docInspect(params: object): Promise<unknown> }): ReadSource {
  return {
    async parts() {
      const [{ blocks, defaultLanguage }, selection] = await Promise.all([
        editor.docInspect({}) as Promise<{ blocks: Block[]; defaultLanguage?: string }>,
        editor.execute('document.selection', {}) as Promise<{ anchor: Pos; focus: Pos }>,
      ]);
      const parts: (ReadPart & { path: number[] })[] = blocks.flatMap(block => {
        const lang = block.languageRuns?.[0]?.lang ?? defaultLanguage;
        const part = (text: string, path: number[]) => ({ id: path.join('.'), path, text, ...(lang && { lang }) });
        if (!block.cells) return [part(block.text ?? '', [block.index])];
        return block.cells.flatMap((row, r) => row.map((cell, c) => part(cell, [block.index, r, c, 0])));
      });
      const place = (pos: Pos) => {
        const exact = parts.findIndex(part => same(part.path, pos.path));
        if (exact >= 0) return { part: exact, offset: fromBytes(parts[exact]!.text, pos.off) };
        const block = parts.findIndex(part => part.path[0] === pos.path[0]);
        return { part: Math.max(0, block), offset: 0 };
      };
      const { anchor, focus } = selection;
      // A note, header or text box has its own positions. Read the body from the top.
      if (anchor.story !== 'body') return { parts, at: { part: 0, offset: 0 } };
      const [from, to] = before(focus, anchor) ? [focus, anchor] : [anchor, focus];
      const empty = same(from.path, to.path) && from.off === to.off;
      return { parts, at: place(from), ...(!empty && { end: place(to) }) };
    },
    show({ id, text }, { start, end }) {
      const at = (index: number) => ({ story: 'body', path: String(id).split('.').map(Number), off: byteLength(text.slice(0, index)) });
      return editor.execute('select.range', { anchor: at(start), focus: at(end) });
    },
    // The next reading should start here, and not cover only this sentence.
    hide() { void editor.execute('select.collapse', {}).catch(() => {}); },
  };
}
