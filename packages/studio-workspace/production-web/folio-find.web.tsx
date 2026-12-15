import { useEffect, useState } from 'react';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import type { Edit, Source } from './folio-document.web';

type Result = { id: number; excerpt: string };

// Search extracted content, including unsaved text layers. Scans without a text layer require OCR.
export function FolioFind({ source, edits, order, jump, close }: {
  source: Source; edits: Edit[]; order: number[]; jump(id: number): void; close(): void;
}) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<Result[]>([]);
  const [status, setStatus] = useState('');
  const [at, setAt] = useState(0);
  const revision = JSON.stringify(edits.filter(e => 'text' in e || e.kind === 'Move'));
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
        try {
          const sheet = await source.pdf.getPage(id);
          const content = await sheet.getTextContent();
          const text = content.items.map(item => 'str' in item ? item.str : '').join(' ') + ' ' +
            edits.map(e => e.page === id && 'text' in e ? e.text : '').join(' ');
          const line = text.trim().replace(/\s+/g, ' ');
          const index = searchKey(line).indexOf(needle);
          if (index >= 0) hits.push({ id, excerpt: line.slice(Math.max(0, index - 25), index + needle.length + 35) });
        } catch { skipped++; }
      }
      if (cancelled) return;
      setResults(hits);
      setStatus((hits.length ? '' : 'No matching pages') + (skipped ? ' · ' + skipped + ' unavailable' : ''));
      if (hits[0]) jump(hits[0].id);
    }, 240);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [source, revision, query]);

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
