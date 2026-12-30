/// <reference lib="dom" />
import type { OfficeAdapter } from '../../studio-workspace/office-web/contract';
import { call, inspectState, pause } from './pdfcraft-read.web';

export type Place = 'before' | 'after' | 'end';
const run = (win: Window, id: string) => call(win, 'ui.command', { id });
const all = (win: Window) => call(win, 'ui.key', { key: 'a', ctrl: true });

async function until(win: Window, test: (state: Awaited<ReturnType<typeof inspectState>>) => boolean, problem: string) {
  for (const deadline = Date.now() + 60_000; ; await pause(80)) {
    const state = await inspectState(win);
    if (test(state)) return state;
    if (Date.now() > deadline) throw new Error(problem);
  }
}

/**
 * Adds every page of `bytes` to the open PDF. The pages travel by PdfCraft's own
 * copy and paste, so they arrive as one edit that Undo takes back.
 */
export async function insertPages(win: Window, app: OfficeAdapter, name: string, bytes: Uint8Array, place: Place) {
  const before = await inspectState(win);
  const target = before.documents.findIndex(doc => doc.active);
  const { pages } = before.documents[target]!;
  const current = before.active!.page;
  // PdfCraft pastes after a page, so there is no place before the first one.
  const after = place === 'end' ? pages : place === 'after' ? current : current - 1;
  await app.open(win, name, bytes);
  const opened = await until(win, state => state.documents.length > before.documents.length && !state.documents[target]!.active, name + ' did not open.');
  const count = opened.documents.find(doc => doc.active)!.pages;
  try {
    if (!opened.active!.organize) await run(win, 'page.organize');
    await until(win, state => !!state.active?.organize, 'The pages could not be selected.');
    await all(win);
    await until(win, state => state.active!.selected_pages.length === count, 'The pages could not be selected.');
    await run(win, 'page.copy');
  } finally { await run(win, 'file.close'); }
  await app.activate!(win, target);
  if ((await inspectState(win)).active!.organize) await run(win, 'page.organize');
  const paste = async (page: number, expected: number) => {
    await call(win, 'ui.set', { key: 'page', value: String(page) });
    await until(win, state => state.active!.page === page, 'The page could not be found.');
    await run(win, 'page.paste');
    await until(win, state => state.documents[target]!.pages === expected, 'The pages were not added.');
  };
  await paste(Math.max(1, after), pages + count);
  if (after === 0) {
    // Put the old first page behind the new ones.
    await call(win, 'ui.set', { key: 'page', value: '1' });
    // Opening the page grid drops the selection the paste left behind.
    await run(win, 'page.organize');
    await until(win, state => state.active!.page === 1 && !state.active!.selected_pages.length, 'The page could not be moved.');
    await run(win, 'page.cut');
    await until(win, state => state.documents[target]!.pages === pages + count - 1, 'The page could not be moved.');
    await run(win, 'page.organize');
    await paste(count, pages + count);
  }
}
