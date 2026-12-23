import { useEffect, useMemo, useRef, useState } from 'react';
import { SegmentedControl } from '@nitro-forge/studio-workspace/ui';
import { ChromeButton as Button, Icon, type IconName } from '../../quill/embedding/quill-chrome.web';
import { useTablet, isTablet } from '../src/tablet';
import { BrandLockup } from './mark.web';
import { FolioFind } from './folio-find.web';
import { FillCopy } from './folio-forms.web';
import { downloadPdf, pageOrder, exportPdf, openPdf, samplePdf, validatePdfCopy, type HistoryEntry, visibleEdits, type Source } from './folio-document.web';
import { inspectSignatures, type SignatureReport } from './folio-document.web';
import { Paper, type Tool } from './folio-page.web';

import { listDrafts, readDraft, deleteDraft, draftWriter } from './folio-drafts.web';

const toolOptions = (['Read', 'Ink', 'Highlight', 'Eraser', 'Text', 'Signature', 'Stamp', 'Watermark'] as const)
  .map(value => ({ value, label: value }));

const toolIcons: Record<Tool, IconName> = {
  Read: 'book', Ink: 'ink', Highlight: 'highlighter', Eraser: 'eraser', Text: 'type', Signature: 'write', Stamp: 'resolve', Watermark: 'page',
};

const stamps = ['Approved', 'Draft', 'For review', 'Confidential']
  .map(label => ({ label, value: label.toUpperCase() }));

const styles = `
.folio dialog { width:min(450px,95%); max-height:75dvh; overflow:auto; color:inherit; background:var(--nf-panel); border:1px solid #51545e; border-radius:var(--radius-md) }
.folio dialog::backdrop { background:#080a10bd }
.folio dialog section { display:flex; align-items:center; justify-content:space-between; gap:8px; border-top:1px solid #ffffff20 }
.folio dialog strong { overflow-wrap:anywhere }
.folio .nf-stage { padding:0 24px 72px }
.folio .folio-paper { position:relative; margin:auto; background:white; box-shadow:0 1px 2px #0008,0 16px 48px -12px #000c; color:#1b1c20 }
.folio-paper canvas,.folio-paper svg { position:absolute; inset:0; height:100%; width:100%; display:block }
.folio .nf-panel { flex:0 0 168px; width:168px; padding:12px }
.folio-pages-head { display:flex; align-items:center; justify-content:space-between; margin-bottom:8px }
.folio-pages-head h3 { margin:0 }
.folio-pages-head h3 small { font-weight:500; color:var(--nf-muted); margin-left:4px }
.folio .folio-pages-head .qf-btn { min-width:28px; height:28px; padding:0 5px }
.folio .folio-thumb { width:100%; height:auto; padding:10px 14px 6px; flex-direction:column; margin-bottom:4px; gap:7px; font-size:11px; color:var(--nf-muted) }
.folio .folio-thumb .folio-paper { box-shadow:0 1px 5px #0009 }
.folio .folio-thumb[aria-pressed=true] { background:none; color:var(--accent); font-weight:650 }
.folio .folio-thumb[aria-pressed=true] .folio-paper { box-shadow:0 0 0 2px var(--nf-panel),0 0 0 4px var(--accent) }
.folio footer { position:absolute; left:50%; bottom:18px; transform:translateX(-50%); z-index:2; display:flex; align-items:center; gap:3px; padding:5px 6px; white-space:nowrap;
  background:var(--nf-panel); border-radius:var(--radius-md); box-shadow:inset 0 1px #ffffff14,0 0 0 1px #0007,0 12px 32px -6px #000c }
.folio footer input { width:40px; height:30px; text-align:center; color:inherit; background:var(--nf-well); border:0; border-radius:var(--radius-sm); appearance:textfield; font-weight:600 }
.folio footer input::-webkit-inner-spin-button { appearance:none }
.folio footer > span:not(.nf-sep) { padding:0 4px; color:var(--nf-muted) }
.folio .folio-color { width:32px; height:32px; padding:0; border:none; background:none; cursor:pointer }
.folio [role=alert] { color:#ffb49c; padding:8px 12px }
.folio .nf-tools input:is([type=text],[type=search]) { height:32px; background:var(--nf-well); padding:0 10px; color:inherit; border:1px solid #70737d; border-radius:var(--radius-sm); width:190px }
.folio .nf-tools select { width:75px }
.folio .nf-tools label:not(:has(> input[type=range])) { display:flex; align-items:center; gap:8px; white-space:nowrap }
.folio .nf-tools label:has(> input[type=range]) { width:150px; height:32px; margin:0; justify-content:flex-end }
.folio .folio-history { flex:0 0 232px; width:232px; padding:14px }
.folio-history .qf-btn { display:flex; width:100%; justify-content:flex-start }
.folio-history p { color:var(--nf-muted); line-height:1.5; font-size:12px; margin:0 0 10px }
.folio-history h3 + strong { display:block; font-weight:600 }
.folio-history details { margin:0 0 10px }
.folio-history summary { cursor:pointer; padding:6px 0; font-weight:550 }
.folio-history hr { border:0; height:1px; background:var(--nf-line); margin:14px 0 }
@media(max-width:760px){
.folio .nf-stage { padding:0 4px 68px }
.folio .nf-panel { position:absolute; z-index:3; inset:6px auto 6px 6px }
.folio .folio-history { inset:6px 6px 6px auto }
.folio .nf-head .qf-text svg,.folio .nf-head .qf-primary svg,.folio .folio-status,.folio .nf-brand b { display:none }
.folio .nf-head .qf-btn { padding:0 7px }
.folio .nf-title { text-align:left }
.folio footer { gap:1px; bottom:12px }
}
`;

const compact = () => window.innerWidth <= 760;
const confirmLoss = () => window.confirm('Discard unexported changes to this PDF?');

export function Folio({ onExit, exitLabel, base, active: focused = true }: { active?: boolean; onExit(): void; exitLabel: string; base: string }) {
  const [source, setSource] = useState<Source & { signatures: SignatureReport; id: string; save: ReturnType<typeof draftWriter> }>();
  const locked = source && (source.signatures.unreadable || source.signatures.names.length > 0);
  const [drafts, setDrafts] = useState<Awaited<ReturnType<typeof listDrafts>>>([]);
  const library = useRef<HTMLDialogElement>(null);
  const [saveState, setSaveState] = useState('Local AutoSave');
  const [checkpoint, setCheckpoint] = useState<{ edits: HistoryEntry[]; cursor: number }>();
  const [tracking, setTracking] = useState(true);
  const [conflict, setConflict] = useState(false);
  const [savedView, setSavedView] = useState<{ page: number; zoom: number }>();

  const [page, setPage] = useState(1);
  const tablet = useTablet();
  const [pages, setPages] = useState(false);
  const [history, setHistory] = useState(false);
  const [edits, setEdits] = useState<HistoryEntry[]>([]);
  const [cursor, setCursor] = useState(0);
  const [saved, setSaved] = useState(0);
  const [tool, setTool] = useState<Tool>('Read');
  const [find, setFind] = useState(false);
  const [label, setLabel] = useState('');
  const [angle, setAngle] = useState(30);
  const isLabel = tool === 'Stamp' || tool === 'Text' || tool === 'Watermark' || tool === 'Signature';
  // Standard PDF Helvetica uses WinAnsi encoding. Reject unsupported text before placement.
  const supported = /^[ -~\u00a1-\u00ff€‘’“”–—…•]*$/.test(label);
  const [color, setColor] = useState('#fa4826');
  const [width, setWidth] = useState(3);
  const [zoom, setZoom] = useState(1);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const picker = useRef<HTMLInputElement>(null);
  const generation = useRef(0);
  // Do not skip an undo back to the previous checkpoint while a newer write
  // is in flight. The queued undo must become the last committed revision.
  const unconfirmed = useRef<ReturnType<typeof draftWriter> | null>(null);
  const applied = useMemo(() => edits.slice(0, cursor), [edits, cursor]);
  const active = useMemo(() => visibleEdits(applied), [applied]);
  const dirty = saved !== cursor;
  const atRisk = dirty && (checkpoint?.edits !== edits || checkpoint.cursor !== cursor);
  useEffect(() => {
    if (!source || !edits.length || !tracking || conflict) return;
    if (unconfirmed.current !== source.save && checkpoint?.edits === edits && checkpoint.cursor === cursor &&
        savedView?.page === page && savedView.zoom === zoom) {
      setSaveState('Saved locally');
      return;
    }
    let current = true;
    setSaveState('Saving…');
    const timer = setTimeout(() => {
      unconfirmed.current = source.save;
      source.save({ name: source.name, edits, cursor, page, zoom })
        .then(ok => {
          if (!current) return;
          if (!ok) {
            setConflict(true);
            setCheckpoint(undefined);
            setSaveState('Draft changed elsewhere');
            return;
          }
          unconfirmed.current = null;
          setSavedView({ page, zoom });
          setCheckpoint({ edits, cursor });
          setSaveState('Saved locally');
        }, () => {
          if (current) setSaveState('AutoSave failed');
        });
    }, 180);
    return () => { current = false; clearTimeout(timer); };
  }, [source, edits, cursor, tracking, page, zoom, checkpoint, savedView, conflict]);
  async function showDrafts() {
    try {
      setDrafts(await listDrafts());
      library.current?.showModal();
    } catch { setError('Local drafts unavailable. Export your PDF before leaving.'); }
  }
  function separateDraft(copy: boolean) {
    if (!source) return;
    const id = Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    const name = copy ? source.name.replace(/(?:\.pdf)?$/i, ' (copy).pdf') : source.name;
    setSource({ ...source, id, name, save: draftWriter(id, source.bytes) });
    setConflict(false);
    setTracking(copy);
    setCheckpoint(undefined);
    setSaveState(copy ? 'Saving…' : 'AutoSave paused');
  }
  async function remove(id: string, updated: number) {
    if (!window.confirm('Delete this local draft and its history?')) return;
    const ticket = generation.current;
    try {
      const removed = await deleteDraft(id, updated);
      if (generation.current !== ticket) return;
      if (!removed) {
        library.current?.close();
        setError('The draft changed. Reopen Local drafts to review it before deleting.');
        return;
      }
      if (source?.id === id) separateDraft(false);
      setDrafts(items => items.filter(item => item.id !== id));
    } catch { if (generation.current === ticket) { library.current?.close(); setError('Unable to delete this draft.'); } }
  }
  const total = source?.pdf.numPages ?? 0;
  const order = pageOrder(total, active);
  const position = order.indexOf(page);
  const navigate = (offset: number) => jump(order[position + offset] ?? 0);

  async function open(file?: File, id?: string) {
    if (atRisk && !confirmLoss()) return;
    const ticket = ++generation.current;
    setBusy(true);
    setError('');
    try {
      const draft = id ? await readDraft(id) : undefined;
      if (draft && (!draft.bytes || !draft.changes)) throw new Error();
      const bytes = await (draft ? draft.bytes : file ? file.arrayBuffer().then(b => new Uint8Array(b)) : samplePdf());
      if (ticket !== generation.current) return;
      const [signatures, pdf] = await Promise.all([inspectSignatures(bytes), openPdf(base, bytes)]);
      if (generation.current !== ticket) return void pdf.destroy();
      const draftId = id ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      unconfirmed.current = null;
      setConflict(false);
      setSource({ signatures, id: draftId, save: draftWriter(draftId, bytes, draft?.changes.updated), name: draft?.changes.name ?? file?.name ?? 'Field Notes.pdf', bytes, pdf });
      if (compact()) { setPages(false); setHistory(false); }
      setPage(draft?.changes.page ?? 1);
      setCursor(draft?.changes.cursor ?? 0);
      setSaved(0);
      setEdits(draft?.changes.edits ?? []);
      setCheckpoint(draft?.changes);
      setTracking(true);
      setSaveState(draft ? 'Saved locally' : 'Local AutoSave');
      const restoredZoom = draft?.changes.zoom ?? 1;
      const scale = restoredZoom >= 0.5 && restoredZoom <= 4 && Number.isInteger(restoredZoom * 4) ? restoredZoom : 1;
      setZoom(scale);
      setSavedView({ page: draft?.changes.page ?? 1, zoom: scale });
      setTool('Read');
      setFind(false);
      setLabel('');
    } catch {
      if (generation.current === ticket) setError('Could not open this PDF. Try an unlocked, valid PDF or reload Folio.');
    } finally {
      if (generation.current === ticket) setBusy(false);
    }
  }
  useEffect(() => {
    const media = window.matchMedia('(max-width:760px)');
    const collapse = () => { if (media.matches) { setPages(false); setHistory(false); } };
    media.addEventListener('change', collapse);
    setPages(!compact());
    setHistory(window.innerWidth > 1100 && !isTablet());
    void open();
    return () => { media.removeEventListener('change', collapse); generation.current++; };
  }, []);
  useEffect(() => () => { void source?.pdf.destroy(); }, [source?.pdf]);
  useEffect(() => {
    if (!atRisk) return;
    const guard = (e: BeforeUnloadEvent) => { e.preventDefault(); e.returnValue = true; };
    window.addEventListener('beforeunload', guard);
    return () => window.removeEventListener('beforeunload', guard);
  }, [atRisk]);

  function add(edit: HistoryEntry) {
    if (locked) return;
    if (edit.kind === 'Signature') {
      setLabel('');
      setTool('Read');
    }
    if (saved > cursor) setSaved(-1);
    setEdits([...applied, edit]);
    setCursor(cursor + 1);
  }
  function jump(n: number) {
    if (n < 1 || n > total || !Number.isInteger(n)) return;
    setPage(n);
    if (compact()) { setPages(false); setHistory(false); }
  }
  function step(direction: -1 | 1) {
    const edit = edits[direction > 0 ? cursor : cursor - 1];
    if (!edit) return;
    jump(edit.page);
    setCursor(cursor + direction);
  }
  async function download() {
    if (!source || busy) return;
    // Older Folio versions may have saved annotations over a signed PDF.
    // Never silently rewrite that file or strand those existing draft edits.
    if (locked && active.length && !window.confirm('Export the existing draft edits as a separate PDF? The copy may invalidate digital signatures. Choose Original in History to export unchanged bytes.')) return;
    setBusy(true);
    setError('');
    try {
      const bytes = await exportPdf(source, active);
      if (active.length) await validatePdfCopy(base, bytes);
      downloadPdf(bytes, source.name, 'folio');
      setSaved(cursor);
    } catch { setError('PDF export failed. Keep this tab open to preserve your edits.'); }
    finally { setBusy(false); }
  }
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (e.defaultPrevented || (e.target instanceof Element && e.target.closest('[role=radiogroup], select')) ||
        document.querySelector('.folio dialog[open]') || !focused || busy || e.target instanceof HTMLInputElement) return;
      if (e.ctrlKey || e.metaKey) {
        if (e.key.toLowerCase() === 'f') setFind(true);
        else if (e.key.toLowerCase() === 'z') step(e.shiftKey ? 1 : -1);
        else if (e.key.toLowerCase() === 's') void download();
        else return;
      } else if (e.key === 'ArrowRight') navigate(1);
      else if (e.key === 'ArrowLeft') navigate(-1);
      else if (e.key === 'Escape') { setTool('Read'); if (compact()) { setPages(false); setHistory(false); } }
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });
  const views = <div className="nf-group">
    <Button label="Pages" icon="docs" pressed={pages} onPress={() => { setPages(!pages); if (compact()) setHistory(false); }} />
    <Button label="Find in PDF" icon="find" pressed={find} onPress={() => setFind(!find)} />
    <Button label="Edit history" icon="inspector" pressed={history} onPress={() => { setHistory(!history); if (compact()) setPages(false); }} />
  </div>;
  const undoRedo = <div className="nf-group">
    <Button label="Undo" icon="undo" disabled={!cursor} onPress={() => step(-1)} />
    <Button label="Redo" icon="redo" disabled={cursor === edits.length} onPress={() => step(1)} />
  </div>;
  function chooseTool(value: string) {
    const next = toolOptions.find(option => option.value === value)?.value;
    if (!next || next === tool) return;
    setTool(next);
    setWidth(next === 'Ink' ? 3 : next === 'Watermark' ? 40 : next === 'Signature' ? 24 : 18);
    setLabel(next === 'Watermark' ? 'DRAFT' : next === 'Stamp' ? stamps[0]!.value : '');
    setColor(next === 'Highlight' ? '#ffcd00' : next === 'Signature' ? '#183866' : '#fa4826');
    if (compact()) { setHistory(false); setPages(false); }
  }
  return <div className="nf-desk folio">
    <style>{styles}</style>
    <input type="file" accept=".pdf,application/pdf" hidden ref={picker} onChange={e => {
      const file = e.target.files?.[0];
      e.target.value = '';
      if (file) void open(file);
    }} />
    <header className="nf-head">
      <Button label={exitLabel} icon="chevronLeft" onPress={() => { if (!atRisk || confirmLoss()) onExit(); }} />
      <BrandLockup id="folio" />
      {tablet && source && views}
      <div className="nf-title">
        <span title={source?.name}>{source?.name}{dirty && ' •'}</span>
        <small role="status" className="folio-status">{saveState}</small>
      </div>
        <span className="nf-gap" />
      {tablet && source && undoRedo}
      <Button label="Local drafts" className="qf-text" disabled={busy} onPress={() => void showDrafts()}>Drafts</Button>
      <Button label="Open PDF" icon="folder" className="qf-text" disabled={busy} onPress={() => picker.current?.click()}>Open</Button>
      <Button label="Export PDF" icon="export" className="qf-primary" disabled={!source || busy} onPress={() => void download()}>Export PDF</Button>
    </header>
    <dialog ref={library} aria-label="Local drafts">
      <section><strong>Local drafts</strong><Button icon="close" label="Close drafts" onPress={() => library.current?.close()} /></section>
      <p>AutoSave stores edited PDFs and their history in this browser. Export a copy before clearing site data.</p>
      <p role="status">{saveState}</p>
      <label><input type="checkbox" disabled={conflict} checked={tracking && !conflict} onChange={e => {
        setTracking(e.target.checked);
        setSaveState(e.target.checked ? 'Local AutoSave' : 'AutoSave paused');
      }} /> AutoSave this document locally</label>
      {!drafts.length && <p>No saved drafts yet.</p>}
      {drafts.map(item => <section key={item.id}>
        <div><strong>{item.name}</strong><br />{new Date(item.updated).toLocaleString()}</div>
        <Button className="qf-text" label={'Restore ' + item.name} onPress={() => { library.current?.close(); void open(undefined, item.id); }}>Restore</Button>
        <Button icon="close" label={'Delete ' + item.name} onPress={() => void remove(item.id, item.updated)} />
      </section>)}
    </dialog>
    {conflict && <div role="alert">Another tab changed or deleted this draft. Save a separate copy to keep your edits.
      <Button label="Save separate draft" disabled={busy} onPress={() => separateDraft(true)}>Save separate draft</Button>
    </div>}
    {saveState === 'AutoSave failed' && <div role="alert">AutoSave failed. Export a copy to keep your changes.</div>}
    {error && <div role="alert">{error}</div>}
    {busy && <div role="status">Preparing PDF…</div>}
    {source && <>
      <div className="nf-tools folio-strip" inert={busy}>
        {!tablet && views}
        {!tablet && undoRedo}
        {locked ? <div role="status">
          {source.signatures.unreadable ? 'Read only · Could not check digital signatures.' :
            'Read only · Digital signatures detected. Identity and validity are unverified.'}
        </div> : <>
        <span className="nf-gap" />
        {tablet ? <div className="folio-tools" role="radiogroup" aria-label="Folio tool">
          {toolOptions.map(({ value }) => <button key={value} type="button" role="radio" aria-checked={tool === value}
            className="rounded-md" onClick={() => chooseTool(value)}><Icon name={toolIcons[value]} />{value}</button>)}
        </div> : <div className="nf-group nf-modes">
          <SegmentedControl aria-label="Folio tool" options={toolOptions} value={tool}
            onChange={chooseTool} />
        </div>}
        <span className="nf-gap" />
        <FillCopy base={base} source={source} edits={active} />
        <Button label="Rotate page clockwise" className="qf-text" icon={tablet ? 'redo' : undefined} onPress={() => add({ kind: 'Rotate', page })}>{tablet ? 'Rotate' : 'Rotate 90°'}</Button>
        </>}
      </div>
      {find && focused && <FolioFind base={base} source={source} edits={active} order={order} jump={jump} close={() => setFind(false)} />}
      {tool !== 'Read' && <div className="nf-tools folio-options" inert={busy}>
        {tool === 'Stamp' ? <div className="nf-group nf-modes" onKeyDownCapture={e => {
          if (e.key !== 'Enter' || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
          const option = (e.target as Element).closest<HTMLElement>('[role=radio]');
          if (!option) return;
          e.preventDefault();
          e.stopPropagation();
          if (!e.repeat) option.click();
        }}>
          <SegmentedControl aria-label="Stamp text" options={stamps} value={label} onChange={setLabel} />
        </div> : isLabel && <label>{tool}
          <input type="text" aria-label={tool === 'Signature' ? 'Signature name' : 'Annotation text'}
            style={tool === 'Signature' ? { font: 'italic 18px "Times New Roman", serif' } : undefined}
            placeholder={tool === 'Signature' ? 'Type your name' : 'Type a note'} maxLength={150}
            value={label} onChange={e => setLabel(e.target.value)} />
        </label>}
        {tool === 'Watermark' && <label>Angle
          <select aria-label="Watermark angle" value={angle} onChange={e => setAngle(+e.target.value)}>
            {[-45, -30, 0, 30, 45, 90].map(deg => <option key={deg} value={deg}>{deg}°</option>)}
          </select>
        </label>}
        {tool === 'Eraser' ? <span>Tap an ink stroke or highlight to erase it.</span> : <div className="nf-group">
          <input type="color" className="folio-color" aria-label="Stroke color" value={color} onChange={e => setColor(e.target.value)} />
          <label><input type="range" min={isLabel ? 6 : 1} max={isLabel ? 90 : 40} aria-label={isLabel ? "Text size" : "Stroke width"} value={width} onChange={e => setWidth(+e.target.value)} />{width} pt</label>
        </div>}
        {isLabel && <span role="status">{!supported ? 'Use Western Latin characters.' : tool === 'Stamp'
          ? 'Tap to place the stamp or focus the page and press Enter to center it.' : tool === 'Signature'
          ? 'Tap to place your name. This visual mark has no digital certificate.' : tool === 'Text' ? 'Type a note, then tap to place it.' : 'Tap the page to stamp its center.'}</span>}
      </div>}
      <div className="nf-body" inert={busy}>
        {pages && <aside className="nf-panel" aria-label="Page thumbnails">
          <div className="folio-pages-head">
            <h3>Pages <small>{total}</small></h3>
            <span>
            <Button icon="promote" label="Move page earlier" disabled={locked || position === 0} onPress={() => add({ kind: 'Move', page, to: position - 1 })} />
            <Button icon="demote" label="Move page later" disabled={locked || position === total - 1} onPress={() => add({ kind: 'Move', page, to: position + 1 })} />
            </span>
          </div>
          {order.map((id, i) =>
            <Button key={id} label={'Page ' + (i + 1)} className="folio-thumb" pressed={page === id} onPress={() => jump(id)}>
              <Paper key={source.pdf.loadingTask.docId} pdf={source.pdf} page={id} edits={active} />
              {i + 1}
            </Button>)}
        </aside>}
        <main key={source.pdf.loadingTask.docId + ':' + page} className="nf-stage">
          <Paper pdf={source.pdf} page={page} edits={active} zoom={zoom} tool={tool} text={supported ? label : ""} angle={angle} color={color} width={width} onMark={add}
            onErase={mark => {
              const target = applied.indexOf(mark);
              if (target >= 0) add({ kind: 'Erase', target, page });
            }} />
        </main>
        {history && <aside className="nf-panel folio-history">
          <h3>Document</h3>
          <strong>{total} {total === 1 ? 'page' : 'pages'}</strong>
          <p>{(source.bytes.length / 1024).toFixed(1)} KB · Original PDF</p>
          <details>
            <summary>PDF properties</summary>
            {Object.entries({
              Title: source.signatures.title, Author: source.signatures.author,
              Created: source.signatures.created, Modified: source.signatures.modified,
            }).map(([key, value]) => <p key={key} style={{ overflowWrap: 'anywhere' }}>
              <strong>{key}</strong><br /><bdi>{value || 'Unavailable'}</bdi>
            </p>)}
          </details>
          <p>{tool === 'Eraser' ? 'Only strokes added in this draft can be erased.' : tool === 'Read' ? 'Use the arrow keys to turn pages.' : isLabel ? 'Tap the page to place text.' : 'Drag on the page to mark it. Choose Read to scroll.'}</p>
          {source.signatures.names.length > 0 && <>
            <h3>Digital signatures</h3>
            <p>Names from the PDF. Folio has not verified these identities or checked for changes after signing.</p>
            {source.signatures.names.map((name, i) => <p key={i} style={{ overflowWrap: 'anywhere' }}>{i + 1}. <bdi>{name}</bdi></p>)}
          </>}
          <hr />
          <h3>History</h3>
          <Button label="Restore original" className="qf-text" pressed={cursor === 0} icon="file" onPress={() => setCursor(0)}>Original</Button>
          {edits.map((edit, i) => <Button key={i} label={'Restore step ' + (i + 1)} className="qf-text" pressed={cursor === i + 1}
            icon={edit.kind === 'Ink' ? 'ink' : edit.kind === 'Highlight' ? 'highlighter' : 'text' in edit ? 'type' : 'page'}
            onPress={() => { jump(edit.page); setCursor(i + 1); }}>{edit.kind} · p. {order.indexOf(edit.page) + 1}</Button>)}
          {dirty && <p>Export a copy to share your changes. Marks are saved as page content.</p>}
        </aside>}
      </div>
      <footer inert={busy}>
        <Button label="Previous page" disabled={position === 0} icon="chevronLeft" onPress={() => navigate(-1)} />
        <input aria-label="Page number" key={position} type="number" min="1" max={total} defaultValue={position + 1}
          onBlur={e => { jump(order[+e.target.value - 1] ?? 0); e.target.value = String(position + 1); }}
          onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <span>of {total}</span>
        <Button label="Next page" icon="chevronRight" disabled={position === total - 1} onPress={() => navigate(1)} />
        <span className="nf-sep" />
        <Button label="Zoom out" icon="minus" disabled={zoom <= 0.5} onPress={() => setZoom(zoom - 0.25)} />
        <Button label="Fit width" onPress={() => setZoom(1)}>{zoom * 100}%</Button>
        <Button label="Zoom in" icon="plus" disabled={zoom >= 4} onPress={() => setZoom(zoom + 0.25)} />
      </footer>
    </>}
  </div>;
}
