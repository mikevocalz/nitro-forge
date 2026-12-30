/// <reference lib="dom" />
import type { Item, Slide } from '../templates/pptx';
import type { Pick } from './compose';
import type { PdfPages } from './pages.web';

export interface SlideLayout { per: 1 | 2; fill: boolean; notes: boolean }
const WIDE = 960, TALL = 540;

/**
 * PDF pages as picture slides, drawn once each at screen size. Every page is
 * finished and let go before the next, so a file full of photos fits in memory.
 */
export async function slidesFrom(pages: PdfPages, picks: readonly Pick[], { per, fill, notes }: SlideLayout, progress: (done: number) => void, signal: AbortSignal): Promise<Uint8Array> {
  const slides: Slide[] = [];
  const gap = 16;
  for (let i = 0; i < picks.length; i += per) {
    const items: Item[] = [];
    const words: string[] = [];
    for (const [n, pick] of picks.slice(i, i + per).entries()) {
      const box = per === 1 ? { x: 0, y: 0, width: WIDE, height: TALL } : { x: gap + n * ((WIDE - gap) / 2), y: gap, width: (WIDE - gap * 3) / 2, height: TALL - gap * 2 };
      const size = await pages.size(pick.page);
      const [w, h] = pick.turn % 180 ? [size.height, size.width] : [size.width, size.height];
      const scale = fill ? Math.max(box.width / w, box.height / h) : Math.min(box.width / w, box.height / h);
      // Twice the slide's size is sharp on a projector without making the file huge.
      const canvas = await pages.draw(pick.page, { width: w * scale * 2, height: h * scale * 2 }, pick.turn, signal);
      const blob = await new Promise<Blob | null>(done => canvas.toBlob(done, 'image/jpeg', 0.86));
      canvas.width = canvas.height = 0;
      if (!blob) throw new Error('The browser ran out of memory on page ' + (pick.page + 1) + '. Choose fewer pages.');
      const jpeg = new Uint8Array(await blob.arrayBuffer());
      const wide = Math.min(box.width, w * scale), tall = Math.min(box.height, h * scale);
      const cutX = (1 - wide / (w * scale)) / 2, cutY = (1 - tall / (h * scale)) / 2;
      const text = (await pages.text(pick.page)).text.trim();
      items.push({ jpeg, at: [box.x + (box.width - wide) / 2, box.y + (box.height - tall) / 2, wide, tall],
        alt: text.replace(/\s+/g, ' ').slice(0, 300) || 'PDF page ' + (pick.page + 1), crop: [cutX, cutY, cutX, cutY] });
      if (notes && text) words.push(text);
      progress(i + n + 1);
      signal.throwIfAborted();
    }
    slides.push({ bg: 'FFFFFF', items, notes: words.join('\n\n') });
  }
  const { pptx } = await import('../templates/pptx');
  return pptx({ display: 'Calibri', body: 'Calibri', colors: ['1F2430', 'FFFFFF', '2F6690', 'D9640F'], slides });
}
