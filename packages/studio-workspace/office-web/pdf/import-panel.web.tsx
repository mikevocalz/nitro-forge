/// <reference lib="dom" />
import { useEffect, useRef, useState } from 'react';
import { ChromeButton } from '../../../quill/embedding/quill-chrome.web';
import { insertPages, type Place } from '../../../folio/embedding/pdfcraft-pages.web';
import { insertSlides } from '../../../pitch/embedding/deckcraft-pages.web';
import type { OfficeTool, OfficeToolProps } from '../contract';
import { composePages, formatPages, parsePages, type PerSheet, type Pick } from './compose';
import { openPages, type PdfPages } from './pages.web';
import { slidesFrom } from './slides.web';

interface Source { name: string; bytes: Uint8Array; pages: PdfPages }

/** Draws its page when it is scrolled to, and lets go of it when the window closes. */
function Thumb({ pages, page, turn }: { pages: PdfPages; page: number; turn: number }) {
  const holder = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const node = holder.current!;
    const stop = new AbortController();
    const look = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      look.disconnect();
      pages.draw(page, { width: 240, height: 240 }, turn, stop.signal).then(canvas => {
        if (!stop.signal.aborted) node.replaceChildren(canvas);
      }, () => {});
    }, { rootMargin: '200px' });
    look.observe(node);
    return () => { stop.abort(); look.disconnect(); };
  }, [pages, page, turn]);
  return <span ref={holder} className="nf-sheet" aria-hidden="true" />;
}

function ImportPages({ app, title, work, close }: OfficeToolProps) {
  const slides = app.id === 'pitch';
  const [source, setSource] = useState<Source>();
  const [picks, setPicks] = useState<Pick[]>([]);
  const [range, setRange] = useState('');
  const [per, setPer] = useState<PerSheet>(1);
  const [place, setPlace] = useState<Place>('after');
  const [fill, setFill] = useState(false);
  const [notes, setNotes] = useState(false);
  const [message, setMessage] = useState('');
  const [done, setDone] = useState<number>();
  // Once the finished pages go into the open file, it is too late to cancel.
  const [adding, setAdding] = useState(false);
  const stop = useRef<AbortController | undefined>(undefined);
  const opened = useRef<PdfPages | undefined>(undefined);
  useEffect(() => () => { stop.current?.abort(); opened.current?.close(); }, []);

  const choose = (next: Pick[]) => { setPicks(next); setRange(formatPages(next.map(pick => pick.page))); setMessage(''); };
  async function open(file: File) {
    setMessage('Reading ' + file.name + '…');
    setSource(undefined);
    opened.current?.close();
    try {
      const bytes = new Uint8Array(await file.arrayBuffer());
      const pages = opened.current = await openPages(bytes);
      setSource({ name: file.name, bytes, pages });
      choose(Array.from({ length: pages.count }, (_, page) => ({ page, turn: 0 })));
    } catch (error) { setMessage(error instanceof Error ? error.message : String(error)); }
  }
  function type(text: string) {
    setRange(text);
    const pages = parsePages(text, source!.pages.count);
    setMessage(pages ? '' : `Use page numbers from 1 to ${source!.pages.count}, such as 1-3, 8.`);
    // Pages that stay chosen keep their turns.
    if (pages) setPicks(pages.map(page => ({ page, turn: picks.find(pick => pick.page === page)?.turn ?? 0 })));
  }
  const at = (page: number) => picks.findIndex(pick => pick.page === page);
  const move = (from: number, by: number) => {
    const next = [...picks];
    const [pick] = next.splice(from, 1);
    next.splice(from + by, 0, pick!);
    choose(next);
  };
  async function run() {
    const control = stop.current = new AbortController();
    setMessage('');
    setDone(0);
    try {
      if (slides) {
        const deck = await slidesFrom(source!.pages, picks, { per: per === 1 ? 1 : 2, fill, notes }, setDone, control.signal);
        control.signal.throwIfAborted();
        setAdding(true);
        await work(win => insertSlides(win, deck));
      } else {
        const bytes = await composePages(source!.bytes, picks, per, setDone, control.signal);
        control.signal.throwIfAborted();
        setAdding(true);
        await work(win => insertPages(win, app, source!.name, bytes, place));
      }
      close();
    } catch (error) {
      setMessage((error as Error)?.name === 'AbortError' ? 'Stopped. Nothing was added.' : error instanceof Error ? error.message : String(error));
    } finally { stop.current = undefined; setDone(undefined); setAdding(false); }
  }
  const busy = done !== undefined;
  const sheets = Math.ceil(picks.length / per);
  const made = slides ? 'slide' : 'page';
  const wrong = !!source && !parsePages(range, source.pages.count);
  const pickFile = <label className="nf-pick rounded-sm">{source ? 'Another PDF' : 'Choose a PDF'}
    <input type="file" aria-label="PDF" accept=".pdf,application/pdf" disabled={busy} onChange={event => {
      const file = event.currentTarget.files?.[0];
      event.currentTarget.value = '';
      if (file) void open(file);
    }} /></label>;

  return <form className="nf-form nf-import" onSubmit={event => { event.preventDefault(); void run(); }}>
    <fieldset className="nf-choice" disabled={busy}>
      {pickFile}
      {source && <>
        <label>Pages<input className="rounded-sm" value={range} aria-invalid={wrong} placeholder="1-3, 8" onChange={event => type(event.currentTarget.value)} /></label>
        <ChromeButton label="Choose all pages" onPress={() => choose(Array.from({ length: source.pages.count }, (_, page) => ({ page, turn: 0 })))}>All</ChromeButton>
        <ChromeButton label="Choose no pages" onPress={() => choose([])}>None</ChromeButton>
      </>}
    </fieldset>
    {source && <p className="nf-from">{source.name}, {source.pages.count} {source.pages.count === 1 ? 'page' : 'pages'}</p>}
    {source && <ol className="nf-sheets" aria-label="Pages in the PDF">{Array.from({ length: source.pages.count }, (_, page) => {
      const order = at(page), pick = picks[order];
      const name = 'page ' + (page + 1);
      return <li key={page} data-on={!!pick}>
        <button type="button" className="rounded-sm" disabled={busy} aria-pressed={!!pick} aria-label={'Page ' + (page + 1) + (pick ? ', ' + (order + 1) + ' in order' : '')}
          onClick={() => choose(pick ? picks.filter(other => other.page !== page) : [...picks, { page, turn: 0 }])}>
          <Thumb pages={source.pages} page={page} turn={pick?.turn ?? 0} />
          <b>{pick ? order + 1 : ''}</b><small>{page + 1}</small>
        </button>
        {pick && <span className="nf-turns">
          <ChromeButton label={'Move ' + name + ' earlier'} icon="chevronLeft" disabled={busy || order === 0} onPress={() => move(order, -1)} />
          <ChromeButton label={'Turn ' + name} icon="redo" disabled={busy} onPress={() => setPicks(picks.map(other => other === pick ? { ...pick, turn: (pick.turn + 90) % 360 } : other))} />
          <ChromeButton label={'Move ' + name + ' later'} icon="chevronRight" disabled={busy || order === picks.length - 1} onPress={() => move(order, 1)} />
        </span>}
      </li>;
    })}</ol>}
    {source && <fieldset className="nf-choice nf-options" disabled={busy}>
      <label>{slides ? 'Pages on a slide' : 'Pages on a sheet'}<select className="rounded-sm" value={per} onChange={event => setPer(Number(event.currentTarget.value) as PerSheet)}>
        <option value={1}>One</option><option value={2}>Two, side by side</option>{!slides && <option value={4}>Four</option>}
      </select></label>
      {slides ? <>
        <label>Page size<select className="rounded-sm" value={fill ? 'fill' : 'fit'} onChange={event => setFill(event.currentTarget.value === 'fill')}>
          <option value="fit">Show the whole page</option><option value="fill">Fill and trim the edges</option></select></label>
        <label className="nf-check"><input type="checkbox" checked={notes} onChange={event => setNotes(event.currentTarget.checked)} />Copy the page text to the speaker notes</label>
      </> : <label>Put them<select className="rounded-sm" value={place} onChange={event => setPlace(event.currentTarget.value as Place)}>
        <option value="after">After the current page</option><option value="before">Before the current page</option><option value="end">At the end</option></select></label>}
    </fieldset>}
    {message && <p role={wrong ? 'alert' : 'status'}>{message}</p>}
    {!source && !message && <p>{slides ? 'Each page becomes a picture on its own slide.' : `Its pages join ${title || 'the open PDF'}. You can undo it.`}</p>}
    {busy && <progress aria-label="Pages done" max={picks.length} value={done} />}
    {source && (busy ? <button type="button" className="qf-btn nf-primary rounded-sm" disabled={adding} onClick={() => stop.current?.abort()}>{adding ? 'Adding to the file…' : `Cancel, ${done} of ${picks.length} done`}</button>
      : <button type="submit" className="qf-btn nf-primary rounded-sm" disabled={!picks.length || wrong}>{picks.length ? `Import ${sheets} ${made}${sheets === 1 ? '' : 's'}` : 'Import'}</button>)}
  </form>;
}

export const importPagesTool: OfficeTool = { tab: 'Organize', label: 'Import pages', icon: 'insert', view: ImportPages, wide: true };
export const slidesFromPdfTool: OfficeTool = { label: 'Slides from PDF', icon: 'page', view: ImportPages, wide: true };

export const importCss = `
.nf-office .nf-import .nf-choice { align-items:end; gap:8px 12px; }
.nf-office .nf-import .nf-choice > label:not(.nf-check,.nf-pick) { flex:1 1 150px; }
.nf-office .nf-pick { position:relative; display:flex!important; align-items:center; flex:0 1 auto; max-width:240px; min-height:36px; padding:0 14px; font-size:13px!important; font-weight:600; color:var(--qd-text)!important; background:var(--qr-edge); overflow:hidden; text-overflow:ellipsis; white-space:nowrap; cursor:pointer; }
.nf-office .nf-pick input { position:absolute; inset:0; opacity:0; cursor:pointer; padding:0; }
.nf-office .nf-pick:focus-within { outline:2px solid var(--qs-color); outline-offset:1px; }
.nf-office .nf-form select { height:36px; padding:0 8px; font:inherit; font-size:13px; color:var(--qd-text); background:var(--qd-well); border:1px solid var(--qr-edge); color-scheme:dark; }
.nf-sheets { list-style:none; margin:4px 0; padding:4px; display:grid; grid-template-columns:repeat(auto-fill,minmax(112px,1fr)); gap:12px 8px; max-height:46dvh; overflow:auto; overscroll-behavior:contain; scrollbar-width:thin; background:var(--qd-well); }
.nf-sheets li { display:flex; flex-direction:column; align-items:center; }
.nf-sheets li > button { position:relative; display:flex; flex-direction:column; align-items:center; width:100%; padding:8px 4px 4px; border:0; font:inherit; color:var(--qd-muted); background:none; cursor:pointer; }
.nf-sheets li > button:focus-visible { outline:2px solid var(--qs-color); outline-offset:-2px; }
.nf-sheets li[data-on=true] > button { background:var(--qd-active); color:var(--qd-text); }
.nf-sheet { display:grid; place-items:center; width:100%; height:112px; }
.nf-sheet canvas { max-width:100%; max-height:112px; box-shadow:0 0 0 1px #0004,0 1px 4px #0005; }
.nf-sheets li:not([data-on=true]) .nf-sheet canvas { opacity:.45; }
.nf-sheets b { position:absolute; top:4px; left:4px; min-width:22px; height:22px; padding:0 5px; line-height:22px; font-size:12px; text-align:center; border-radius:var(--radius-sm); color:#16171a; background:var(--qs-color); }
.nf-sheets b:empty { display:none; }
.nf-office .nf-sheets small { margin:4px 0 0; font-size:12px; color:inherit; }
.nf-turns { display:flex; justify-content:center; }
.nf-office .nf-turns .qf-btn { min-width:32px; height:32px; padding:0; }
.nf-import progress { appearance:none; width:100%; height:4px; border:0; background:var(--qd-well); }
.nf-import progress::-webkit-progress-bar { background:var(--qd-well); }
.nf-import progress::-webkit-progress-value { background:var(--qs-color); }
.nf-import progress::-moz-progress-bar { background:var(--qs-color); }
@media (pointer:coarse) and (min-width:700px) and (min-height:560px) {
  .nf-office .nf-pick,.nf-office .nf-form select { min-height:44px; font-size:15px!important; }
  .nf-sheets { grid-template-columns:repeat(auto-fill,minmax(136px,1fr)); }
  .nf-office .nf-turns .qf-btn { min-width:44px; height:44px; }
}
`;
