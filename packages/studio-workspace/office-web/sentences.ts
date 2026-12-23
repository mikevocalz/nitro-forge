export interface Span { start: number; end: number }

interface Segmenter { segment(text: string): Iterable<{ segment: string; index: number }> }
type SegmenterClass = new (locale: string | undefined, options: { granularity: 'sentence' }) => Segmenter;

/** Sentences with their place in the text. Line breaks always end one, so headings and list items stand alone. */
export function sentences(text: string, locale?: string): Span[] {
  const { Segmenter } = Intl as unknown as { Segmenter?: SegmenterClass };
  const spans: Span[] = [];
  const add = (start: number, end: number) => {
    const part = text.slice(start, end);
    const from = start + part.length - part.trimStart().length;
    const to = start + part.trimEnd().length;
    // Punctuation on its own has nothing to say.
    if (/[\p{L}\p{N}]/u.test(text.slice(from, to))) spans.push({ start: from, end: to });
  };
  let at = 0;
  for (const line of text.split(/(?<=[\n\u000b\u2029])/)) {
    if (Segmenter) for (const part of new Segmenter(locale, { granularity: 'sentence' }).segment(line)) add(at + part.index, at + part.index + part.segment.length);
    else for (const match of line.matchAll(/[^.!?…]+[.!?…]*["'”’)\]]*\s*/g)) add(at + match.index, at + match.index + match[0].length);
    at += line.length;
  }
  return spans;
}

/** The sentence that holds `offset`, or the next one after it. -1 when there is none. */
export const sentenceAt = (spans: readonly Span[], offset: number) => spans.findIndex(span => span.end > offset);

/** UTF-8 length, the unit WordCraft counts positions in. */
export const byteLength = (text: string) => new TextEncoder().encode(text).length;
/** The character at a UTF-8 position. */
export const fromBytes = (text: string, bytes: number) => new TextDecoder().decode(new TextEncoder().encode(text).slice(0, bytes)).length;
