import { PDFDocument, degrees, type PDFPage } from 'pdf-lib';

/** One page to bring in, counted from 0, with extra clockwise turns in degrees. */
export interface Pick { page: number; turn: number }
export type PerSheet = 1 | 2 | 4;

/** "1-3, 8, 12-10" as page numbers in that order. `undefined` when it is not a list of pages this file has. */
export function parsePages(text: string, count: number): number[] | undefined {
  const pages: number[] = [];
  for (const part of text.split(',').map(item => item.trim()).filter(Boolean)) {
    const match = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part);
    if (!match) return undefined;
    const from = Number(match[1]), to = Number(match[2] ?? match[1]);
    if (Math.min(from, to) < 1 || Math.max(from, to) > count) return undefined;
    for (let page = from; from <= to ? page <= to : page >= to; page += from <= to ? 1 : -1) pages.push(page - 1);
  }
  return pages;
}

/** The shortest way to write a list of pages. */
export function formatPages(pages: readonly number[]): string {
  const parts: string[] = [];
  for (let i = 0; i < pages.length;) {
    const step = (pages[i + 1] ?? NaN) - pages[i]!;
    let end = i;
    if (Math.abs(step) === 1) while (pages[end + 1]! - pages[end]! === step) end++;
    parts.push(end > i ? `${pages[i]! + 1}-${pages[end]! + 1}` : String(pages[i]! + 1));
    i = end + 1;
  }
  return parts.join(', ');
}

/** Where each page goes on a shared sheet: side by side for two, in reading order for four. */
export function cells(per: 2 | 4, width: number, height: number) {
  const edge = 18, gap = 12, rows = per / 2;
  const w = (width - edge * 2 - gap) / 2, h = (height - edge * 2 - gap * (rows - 1)) / rows;
  return Array.from({ length: per }, (_, i) => ({ x: edge + (i % 2) * (w + gap), y: height - edge - h - Math.floor(i / 2) * (h + gap), width: w, height: h }));
}

const quarter = (turn: number) => ((turn % 360) + 360) % 360;
const seen = (page: PDFPage, turn: number) => {
  const { width, height } = page.getCropBox();
  return quarter(page.getRotation().angle + turn) % 180 ? { width: height, height: width } : { width, height };
};

/** A PDF of only the chosen pages, in order and turned, with one, two or four to a sheet. */
export async function composePages(source: Uint8Array, picks: readonly Pick[], per: PerSheet, progress?: (done: number) => void, signal?: AbortSignal): Promise<Uint8Array> {
  let from: PDFDocument;
  try { from = await PDFDocument.load(source, { updateMetadata: false }); }
  catch (error) { throw new Error(/encrypted/i.test(String(error)) ? 'This PDF has a password. Remove the password first.' : 'This file is not a PDF Folio can read.'); }
  const doc = await PDFDocument.create({ updateMetadata: false });
  const pause = async (done: number) => {
    progress?.(done);
    // Give the screen a moment, so Cancel can be pressed.
    await new Promise(next => setTimeout(next, 0));
    signal?.throwIfAborted();
  };
  if (per === 1) {
    // Pages copied together share their fonts and pictures.
    const pages = await doc.copyPages(from, picks.map(pick => pick.page));
    for (const [i, page] of pages.entries()) {
      page.setRotation(degrees(quarter(page.getRotation().angle + picks[i]!.turn)));
      doc.addPage(page);
      if (i % 8 === 7) await pause(i + 1);
    }
  } else {
    const first = seen(from.getPage(picks[0]!.page), picks[0]!.turn);
    const size: [number, number] = per === 2 ? [first.height, first.width] : [first.width, first.height];
    for (let i = 0; i < picks.length; i += per) {
      const sheet = doc.addPage(size);
      for (const [n, box] of cells(per, ...size).entries()) {
        const pick = picks[i + n];
        if (!pick) break;
        const page = from.getPage(pick.page);
        const { x, y, width, height } = page.getCropBox();
        const drawn = await doc.embedPage(page, { left: x, bottom: y, right: x + width, top: y + height });
        const turn = quarter(page.getRotation().angle + pick.turn);
        const view = seen(page, pick.turn);
        const scale = Math.min(box.width / view.width, box.height / view.height);
        const w = view.width * scale, h = view.height * scale;
        const left = box.x + (box.width - w) / 2, bottom = box.y + (box.height - h) / 2;
        // A turned page is drawn from the corner its own lower left lands on.
        const [px, py] = turn === 90 ? [left, bottom + h] : turn === 180 ? [left + w, bottom + h] : turn === 270 ? [left + w, bottom] : [left, bottom];
        sheet.drawPage(drawn, { x: px, y: py, width: width * scale, height: height * scale, rotate: degrees(-turn) });
      }
      await pause(Math.min(picks.length, i + per));
    }
  }
  signal?.throwIfAborted();
  return doc.save();
}
