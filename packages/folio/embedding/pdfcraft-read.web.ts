/// <reference lib="dom" />
import type { OfficeAdapter } from '../../studio-workspace/office-web/contract';
import type { PageRun, PdfPages } from '../../studio-workspace/office-web/pdf/pages.web';

interface PdfView {
  documents: { active: boolean; pages: number }[];
  active: { page: number; organize: boolean; selected_pages: number[]; viewport: [number, number, number, number]; pages_on_screen: { page: number; rect: [number, number, number, number] }[] } | null;
  window: { width: number };
}
interface PdfControl { request<T>(method: string, params: object | null): Promise<T> }

/** PdfCraft answers on its next frame, and `hashchange` makes an idle page draw one. */
export async function call<T = unknown>(win: Window, method: string, params: object | null = null): Promise<T> {
  const api = win.document.getElementById('pdfcraft') as (HTMLElement & PdfControl) | null;
  if (!api?.request) throw new Error('Folio is still opening.');
  const wake = () => win.dispatchEvent(new Event('hashchange'));
  const timer = setInterval(wake, 40);
  try { return await api.request<T>(method, params); } finally { clearInterval(timer); }
}
export const inspectState = (win: Window) => call<PdfView>(win, 'ui.state');
export const pause = (ms: number) => new Promise(done => setTimeout(done, ms));

/** PdfCraft keeps its text to itself, so the pages are read from the file it would save. */
export function folioReader(win: Window, app: OfficeAdapter): NonNullable<ReturnType<NonNullable<OfficeAdapter['reader']>>> {
  let file: { key: string; pages: PdfPages; runs: Map<number, PageRun[]> } | undefined;
  let now: { page: number; boxes: PageRun['box'][] } | undefined;
  const placed = async () => {
    const { active, window: { width } } = await inspectState(win);
    const unit = win.innerWidth / width;
    const rect = active?.pages_on_screen.find(p => p.page === now?.page)?.rect;
    return { unit, viewport: active?.viewport, boxes: rect && now ? now.boxes.map(([x, y, w, h]) => {
      const [wide, tall] = [rect[2] - rect[0], rect[3] - rect[1]];
      return [rect[0] + x * wide, rect[1] + y * tall, w * wide, h * tall] as [number, number, number, number];
    }) : [] };
  };
  return {
    async parts() {
      const [state, { docId, revision, dirty }] = [await inspectState(win), await app.inspect(win)];
      if (docId === undefined) return { parts: [], at: { part: 0, offset: 0 } };
      const key = [docId, revision, dirty].join('.');
      if (file?.key !== key) {
        file?.pages.close();
        file = undefined;
        const { openPages } = await import('../../studio-workspace/office-web/pdf/pages.web');
        file = { key, pages: await openPages(await app.localSnapshot!(win)), runs: new Map() };
      }
      const parts = [];
      for (let index = 0; index < file.pages.count; index++) {
        const { text, runs } = await file.pages.text(index);
        file.runs.set(index + 1, runs);
        parts.push({ id: index + 1, text });
      }
      if (!parts.some(part => part.text.trim())) throw new Error('This PDF is a picture of text. Use Scan & OCR first, then read it aloud.');
      return { parts, at: { part: Math.max(0, (state.active?.page ?? 1) - 1), offset: 0 } };
    },
    async show({ id }, { start, end }) {
      const boxes = (file?.runs.get(Number(id)) ?? []).filter(run => run.start < end && run.end > start).map((run): PageRun['box'] => {
        const [x, y, width, height] = run.box;
        const share = (at: number) => Math.min(1, Math.max(0, (at - run.start) / (run.end - run.start)));
        return [x + width * share(start), y, width * (share(end) - share(start)), height];
      });
      now = { page: Number(id), boxes };
      let { viewport, boxes: [first] } = await placed();
      if (!first) {
        await call(win, 'ui.set', { key: 'page', value: String(id) });
        await pause(120);
        ({ viewport, boxes: [first] } = await placed());
      }
      if (!first || !viewport) return;
      const [left, top, right, bottom] = viewport;
      if (first[1] < top + 30 || first[1] + first[3] > bottom - 30)
        await call(win, 'ui.wheel', { x: (left + right) / 2, y: (top + bottom) / 2, dy: top + (bottom - top) * .3 - first[1] });
    },
    async marks() {
      const { unit, boxes } = await placed();
      return boxes.map(([x, y, width, height]) => [x * unit, y * unit, width * unit, height * unit]);
    },
    hide() { now = undefined; },
  };
}
