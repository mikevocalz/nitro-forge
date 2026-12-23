/// <reference lib="dom" />
import { bytesToBase64 } from '@nitro-forge/ignition';

type Deck = Window & { deckcraft: { execute<T>(id: string, params: object): Promise<T>; docInspect(): Promise<{ slides: unknown[]; selection: { slide: number } }> } };

/** Adds the slides of a PPTX after the current one, as a single edit that Undo takes back. */
export async function insertSlides(win: Window, bytes: Uint8Array) {
  const api = (win as Deck).deckcraft;
  const { slides, selection } = await api.docInspect();
  const at = slides.length ? selection.slide + 1 : 0;
  await api.execute('slide.reuse', { data: bytesToBase64(bytes), name: 'PDF pages.pptx', keepFormatting: true, at });
  if ((await api.docInspect()).slides.length <= slides.length) throw new Error('The slides were not added.');
  await api.execute('slide.go', { index: at });
}
