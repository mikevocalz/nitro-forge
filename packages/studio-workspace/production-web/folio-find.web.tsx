import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import type { Edit, Source } from './folio-document.web';

type Result = { id: number; excerpt: string };

// Search extracted content, including unsaved text layers. Scans without a text layer require OCR.
export function FolioFind({ base, source, edits, order, jump, close }: {
  base: string;
  source: Source; edits: Edit[]; order: number[]; jump(id: number): void; close(): void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [status, setStatus] = useState('');
  const [at, setAt] = useState(0);
  const [recognized, setRecognized] = useState<Map<number, string>>();
  const [progress, setProgress] = useState('');
  const [running, setRunning] = useState(false);
  const revision = JSON.stringify(edits.filter(e => 'text' in e || e.kind === 'Move'));
  const job = useRef<AbortController | null>(null);

  // Never publish a partial index or let old work survive an edit, undo,
  // document switch, studio change or closed search bar.
  useLayoutEffect(() => {
    setRecognized(undefined);
    setRunning(false);
    setProgress('');
    return () => { job.current?.abort(); job.current = null; };
  }, [source, edits]);

  async function recognize() {
    if (job.current) {
      job.current.abort();
      job.current = null;
      setRunning(false);
      setProgress('OCR cancelled');
      return;
    }
    const run = new AbortController();
    job.current = run;
    setRunning(true);
    try {
      const index = await scanPages(base, source, edits, order, run.signal,
        n => setProgress('OCR ' + n + ' / ' + order.length));
      if (run.signal.aborted) return;
      setRecognized(index);
      setProgress(index.size ? 'English OCR · Search only' : 'OCR found no text');
    } catch {
      if (!run.signal.aborted) setProgress('Could not recognize text. Try again.');
    } finally {
      if (job.current === run) { job.current = null; setRunning(false); }
    }
  }

  useEffect(() => {
    let cancelled = false;
    const needle = searchKey(query);
    setResults([]);
    setAt(0);
    if (!needle) { setStatus(''); return; }
    setStatus('Searching…');
    const timer = setTimeout(async () => {
      const hits: Result[] = [];
      let skipped = 0;
      for (const id of order) {
        if (cancelled) return;
        let text = '';
        try {
          const sheet = await source.pdf.getPage(id);
          const content = await sheet.getTextContent();
          text = content.items.map(item => 'str' in item ? item.str : '').join(' ');
        } catch { if (!recognized?.has(id)) skipped++; }
        const layers = edits.map(e => e.page === id && 'text' in e ? e.text : '').join(' ');
        for (const value of [text + ' ' + layers, recognized?.get(id)]) {
          if (!value) continue;
          const line = value.trim().replace(/\s+/g, ' ');
          const index = searchKey(line).indexOf(needle);
          if (index < 0) continue;
          hits.push({ id, excerpt: line.slice(Math.max(0, index - 25), index + needle.length + 35) });
          break;
        }
      }
      if (cancelled) return;
      setResults(hits);
      setStatus((hits.length ? '' : 'No matching pages') + (skipped ? ' · ' + skipped + ' unavailable' : ''));
      if (hits[0]) jump(hits[0].id);
    }, 240);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [source, revision, recognized, query]);

  function move(by: number) {
    if (!results.length) return;
    const next = (at + by + results.length) % results.length;
    setAt(next);
    jump(results[next]!.id);
  }
  return <div className="nf-tools">
    <input autoFocus type="search" aria-label="Find text" placeholder="Find text in PDF" value={query}
      onChange={e => setQuery(e.target.value)}
      onKeyDown={e => { if (e.key === 'Enter') move(e.shiftKey ? -1 : 1); if (e.key === 'Escape') close(); }} />
    <span role="status">{results.length ? (at + 1) + ' / ' + results.length + ' pages' : ''}{status}</span>
    <Button label="Previous matching page" icon="back" disabled={results.length < 2} onPress={() => move(-1)} />
    <Button label="Next matching page" icon="next" disabled={results.length < 2} onPress={() => move(1)} />
    <Button label="Close search" icon="close" onPress={close} />
    <Button className="qf-text" label={running ? 'Cancel OCR' : 'Recognize text'}
      title="Recognize English text on this device for this search only" onPress={recognize}>
      {running ? 'Cancel OCR' : 'Recognize text · EN'}
    </Button>
    <span role="status">{progress}</span>
    <span>{results[at]?.excerpt}</span>
  </div>;
}

// Match printed numbers without changing the PDF or the displayed excerpt.
// Only fold dashes between adjacent digits. Spaces may separate distinct IDs.
function searchKey(value: string) {
  return value.trim().replace(/\s+/g, ' ')
    .replace(/[０-９]/g, digit => String(digit.charCodeAt(0) - 0xff10))
    .replace(/(\d)[‐‑‒–—−﹣－](?=\d)/g, '$1-')
    .toLowerCase();
}

// Keep only recognized strings between pages. Bound each PDF.js raster even
// for unusually large page boxes. The PDF, drafts and exports stay untouched.
async function scanPages(base: string, source: Source, edits: Edit[], order: number[],
  signal: AbortSignal, progress: (page: number) => void) {
  const index = new Map<number, string>();
  const canvas = document.createElement('canvas');
  let worker: Worker | undefined;
  let cancel: (() => void) | undefined;
  const abort = () => { worker?.terminate(); cancel?.(); };
  signal.addEventListener('abort', abort);
  try {
    for (const [i, id] of order.entries()) {
      signal.throwIfAborted();
      progress(i + 1);
      const sheet = await source.pdf.getPage(id);
      signal.throwIfAborted();
      const turn = edits.filter(e => e.kind === 'Rotate' && e.page === id).length * 90;
      const rotation = (sheet.rotate + turn) % 360;
      const size = sheet.getViewport({ scale: 1, rotation });
      const scale = 2400 / Math.max(size.width, size.height);
      const viewport = sheet.getViewport({ scale, rotation });
      canvas.width = Math.ceil(viewport.width);
      canvas.height = Math.ceil(viewport.height);
      const render = sheet.render({ canvas, viewport });
      cancel = () => render.cancel();
      await render.promise;
      signal.throwIfAborted();
      const { width, height } = canvas;
      const pixels = canvas.getContext('2d')!.getImageData(0, 0, width, height).data;
      canvas.width = canvas.height = 0;
      const text = await new Promise<string>((resolve, reject) => {
        worker ??= new Worker(base + 'folio/ocr.worker.js');
        cancel = reject;
        worker.onerror = worker.onmessageerror = () => reject();
        worker.onmessage = ({ data }) => typeof data === 'string' ? resolve(data) : reject();
        worker.postMessage({ width, height, pixels }, [pixels.buffer]);
      });
      if (text.trim()) index.set(id, text);
    }
    return index;
  } finally {
    signal.removeEventListener('abort', abort);
    worker?.terminate();
    canvas.width = canvas.height = 0;
  }
}
