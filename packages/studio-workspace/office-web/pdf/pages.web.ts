/// <reference lib="dom" />
/// <reference path="./pdfjs-worker.d.ts" />
import type { PDFDocumentProxy } from 'pdfjs-dist';

/** One run of text: where it starts in the page's text and its box on the page as people see it, 0 to 1 from the top left. */
export interface PageRun { start: number; end: number; box: [x: number, y: number, width: number, height: number] }
export interface PdfPages {
  count: number;
  /** Page size in points, turned the way people see it. */
  size(page: number): Promise<{ width: number; height: number }>;
  /** Draws a page to fit a box, in pixels. `turn` adds to the page's own rotation. */
  draw(page: number, box: { width: number; height: number }, turn?: number, signal?: AbortSignal): Promise<HTMLCanvasElement>;
  text(page: number): Promise<{ text: string; runs: PageRun[] }>;
  close(): void;
}

let engine: Promise<typeof import('pdfjs-dist')> | undefined;
/** PDF.js (Mozilla, Apache-2.0). It loads the first time a PDF is read outside the editor, and works in its own thread. */
const load = () => engine ??= (async () => {
  const [pdf, workerModule] = await Promise.all([
    import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?worker&inline')]);
  const Worker = workerModule.default as (new () => Worker) | undefined;
  if (Worker) pdf.GlobalWorkerOptions.workerPort = new Worker();
  else (globalThis as { pdfjsWorker?: object }).pdfjsWorker = workerModule;
  return pdf;
})().catch(error => { engine = undefined; throw error; });

export async function openPages(bytes: Uint8Array): Promise<PdfPages> {
  const pdf = await load();
  const task = pdf.getDocument({ data: bytes.slice() });
  let doc: PDFDocumentProxy;
  try { doc = await task.promise; }
  catch (error) {
    void task.destroy();
    throw new Error((error as Error)?.name === 'PasswordException' ? 'This PDF has a password. Remove the password first.' : 'This file is not a PDF that can be read.');
  }
  const page = (index: number) => doc.getPage(index + 1);
  return {
    count: doc.numPages,
    async size(index) {
      const { width, height } = (await page(index)).getViewport({ scale: 1 });
      return { width, height };
    },
    async draw(index, box, turn = 0, signal) {
      signal?.throwIfAborted();
      const sheet = await page(index);
      const rotation = (sheet.rotate + turn) % 360;
      const whole = sheet.getViewport({ scale: 1, rotation });
      const viewport = sheet.getViewport({ scale: Math.min(box.width / whole.width, box.height / whole.height), rotation });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const drawing = sheet.render({ canvas, viewport });
      const stop = () => drawing.cancel();
      signal?.addEventListener('abort', stop);
      try { await drawing.promise; }
      catch (error) { signal?.throwIfAborted(); throw error; }
      finally {
        signal?.removeEventListener('abort', stop);
        // A photo-heavy file would otherwise keep every decoded picture.
        sheet.cleanup();
      }
      return canvas;
    },
    async text(index) {
      const sheet = await page(index);
      const viewport = sheet.getViewport({ scale: 1 });
      const { items } = await sheet.getTextContent();
      const runs: PageRun[] = [];
      let text = '';
      let last: { y: number; size: number } | undefined;
      for (const item of items) {
        if (!('str' in item)) continue;
        const [a, b, , , x, y] = pdf.Util.transform(viewport.transform, item.transform) as [number, number, number, number, number, number];
        const size = item.height || Math.hypot(a, b);
        // A wide gap between lines starts a new paragraph; a heading should not run into the text below it.
        if (last && item.str.trim() && Math.abs(y - last.y) > 1) {
          const apart = Math.abs(y - last.y) > Math.max(size, last.size) * 1.75 || Math.abs(size - last.size) > 2;
          text = text.trimEnd() + (apart ? '\n' : ' ');
        }
        if (item.str.trim()) {
          runs.push({ start: text.length, end: text.length + item.str.length,
            box: [x / viewport.width, (y - size) / viewport.height, item.width / viewport.width, size * 1.25 / viewport.height] });
          last = { y, size };
        }
        text += item.str;
        if (item.hasEOL && !text.endsWith(' ')) text += ' ';
      }
      return { text, runs };
    },
    close: () => { void task.destroy(); },
  };
}
