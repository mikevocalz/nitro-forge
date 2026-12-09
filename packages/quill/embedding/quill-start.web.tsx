/**
 * Quill's document browser. It covers WordCraft's own start screen whenever
 * WordCraft is in its File view (`uiInspect().ui.backstage`), and every
 * action on it runs a WordCraft command:
 * - a template: `file.new {template}` with WordCraft's bundled `blank`,
 *   `sample` (the studio handbook), `letter` and `resume`, then
 *   `ui.tab {tab: "Home"}` to leave the File view;
 * - Open: the browser's file picker, then `file.open {path, data}`;
 * - a recent file: `file.open {path}` from `uiInspect().ui.recent`.
 * Page thumbnails are WordCraft's own renders of each template, cut from its
 * start screen with `screenshot({region})`. Where that capture fails the page
 * shows the template's name set on a blank page instead of a picture.
 */
import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { forgeRadius } from '@nitro-forge/studio-workspace/theme';
import { useWordCraftCanvas } from './wordcraft-bridge.web';
import { ChromeButton, clearInput, clickElement, controlRadius, Icon, inputFile } from './quill-chrome.web';
import { useEditorApi, useLiveRead, useQuillChrome } from './quill-live.web';

const templates = [
  { id: 'blank', label: 'Blank', detail: 'An empty page' },
  { id: 'sample', label: 'Studio handbook', detail: 'Headings, a list and a table' },
  { id: 'letter', label: 'Letter', detail: 'Sender, date and a short letter' },
  { id: 'resume', label: 'Résumé', detail: 'Experience, education and skills' },
] as const;

/**
 * Where WordCraft 0.20.2 draws each template's page on its start screen, in
 * points: a 200 pt navigation column, cards on a 152 pt pitch from x 262,
 * rows 226 pt apart from y 89, each page 128 by 166 pt. Measured in a browser
 * on 2026-12-09 at 1376 and 834 pt wide.
 */
function thumbnailRegion(index: number, windowWidth: number): [number, number, number, number] {
  const columns = Math.max(1, Math.floor((windowWidth - 286) / 152));
  const x = 262 + (index % columns) * 152;
  const y = 89 + Math.floor(index / columns) * 226;
  return [x, y, x + 128, y + 166];
}

type Shot = { base64?: string; mime?: string };

/** Captures WordCraft's template thumbnails while its start screen is drawn behind this one. */
function useTemplateThumbnails(active: boolean, windowWidth: number | null, theme: string): Record<string, string> {
  const editor = useEditorApi();
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  useEffect(() => {
    if (!active || !windowWidth) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    // WordCraft paints its start screen, and repaints it after a theme change, a few frames after it reports it.
    const capture = async (attempt: number) => {
      const api = editor();
      const next: Record<string, string> = {};
      if (api?.screenshot) {
        for (const [index, template] of templates.entries()) {
          try {
            const shot = await api.screenshot({ region: thumbnailRegion(index, windowWidth) }) as Shot;
            if (shot.base64) next[template.id] = `data:${shot.mime ?? 'image/png'};base64,${shot.base64}`;
          } catch { /* Keep the typeset page for this template. */ }
        }
      }
      if (cancelled) return;
      if (Object.keys(next).length === templates.length || attempt >= 4) setThumbs(next);
      else timer = setTimeout(() => void capture(attempt + 1), 700);
    };
    timer = setTimeout(() => void capture(0), 600);
    return () => { cancelled = true; clearTimeout(timer); };
  }, [active, windowWidth, theme]);
  return thumbs;
}

type Recent = { path: string; name: string };
function readRecent(entries: unknown): Recent[] {
  if (!Array.isArray(entries)) return [];
  return entries.flatMap(entry => {
    const path = typeof entry === 'string' ? entry
      : entry && typeof entry === 'object' && typeof (entry as { path?: unknown }).path === 'string' ? (entry as { path: string }).path : null;
    if (!path) return [];
    return [{ path, name: path.split(/[\\/]/).pop() || path }];
  }).slice(0, 12);
}

function toBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let at = 0; at < bytes.length; at += 0x8000) binary += String.fromCharCode(...bytes.subarray(at, at + 0x8000));
  return btoa(binary);
}

const pageRatio = 11 / 8.5;

/** A page as it would print: the template's own render, or its name set on an empty page. */
function PageThumb({ src, label, width }: { src: string | undefined; label: string; width: number }) {
  const { palette } = useQuillChrome();
  const style: CSSProperties = {
    width, height: Math.round(width * pageRatio), background: palette.paper, overflow: 'hidden',
    boxShadow: '0 0 0 1px #1B1D211F, 0 1px 2px #1B1D2124, 0 10px 24px -8px #1B1D2147',
    display: 'block', transition: 'transform 180ms cubic-bezier(0.16,1,0.3,1), box-shadow 180ms ease-out',
  };
  if (src) return <img src={src} alt="" width={width} height={Math.round(width * pageRatio)} style={{ ...style, objectFit: 'cover', outline: '1px solid #0000001a', outlineOffset: -1 }} />;
  return <span style={{ ...style, padding: width * 0.12, color: palette.paperInk }} aria-hidden="true">
    <span style={{ fontSize: Math.max(11, width * 0.085), fontWeight: 600, display: 'block' }}>{label}</span>
  </span>;
}

export function StartScreen({ leading }: { leading?: ReactNode }) {
  const { palette, theme, run, report } = useQuillChrome();
  const canvas = useWordCraftCanvas();
  const thumbs = useTemplateThumbnails(canvas.backstage && canvas.ready, canvas.window?.width ?? null, theme);
  const recent = useLiveRead(async editor => readRecent(((await editor.uiInspect({})) as { ui?: { recent?: unknown } }).ui?.recent));
  const picker = useRef<HTMLInputElement>(null);
  const [width, setWidth] = useState(1024);
  const [busy, setBusy] = useState<string | null>(null);
  const thumbWidth = width >= 1100 ? 168 : width >= 760 ? 144 : 128;

  const start = async (label: string, open: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(label);
    try {
      const result = await open();
      if (result !== undefined) await run('ui.tab', { tab: 'Home' });
    } finally { setBusy(null); }
  };

  const openFile = async (file: Blob & { name: string }) => {
    try {
      const data = toBase64(await file.arrayBuffer());
      await start(file.name, () => run('file.open', { path: file.name, data }));
    } catch (cause) {
      report(`${file.name} could not be read. ${cause instanceof Error ? cause.message : ''}`.trim());
    }
  };

  return <section aria-label="Documents" className="qf" ref={node => {
    if (node) { const next = (node as unknown as { clientWidth: number }).clientWidth; if (next && next !== width) setWidth(next); }
  }} style={{
    position: 'absolute', inset: 0, zIndex: 40, overflowY: 'auto', background: palette.desk,
    padding: width >= 760 ? '40px 56px 56px' : '28px 24px 40px',
  }}>
    <header style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 36, flexWrap: 'wrap' }}>
      {leading}
      <h1 style={{ margin: 0, fontSize: 30, lineHeight: 1.1, fontWeight: 650, letterSpacing: '-0.02em', flex: 1, minWidth: 160, color: palette.text }}>Documents</h1>
      <ChromeButton label="Open a file from this device" icon="folder" className="qf-text"
        onPress={() => clickElement(picker.current)} disabled={!!busy}
        title="Open a Word, OpenDocument, RTF, Markdown or text file"><span>Open</span></ChromeButton>
      <input ref={picker} type="file" hidden accept=".docx,.docm,.dotx,.doc,.odt,.rtf,.md,.markdown,.txt,.html,.htm"
        onChange={event => { const file = inputFile(event.currentTarget); clearInput(event.currentTarget); if (file) void openFile(file); }} />
    </header>

    <h2 style={{ margin: '0 0 16px', fontSize: 15, fontWeight: 600, color: palette.text }}>New</h2>
    <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: width >= 760 ? 32 : 20 }}>
      {templates.map(template => <li key={template.id}>
        <button type="button" className="qf-start-card" disabled={!canvas.ready || !!busy}
          aria-label={`New ${template.label} document. ${template.detail}`}
          onClick={() => { void start(template.label, () => run('file.new', { template: template.id })); }}
          style={{ appearance: 'none', border: 0, background: 'transparent', padding: 0, margin: 0, cursor: 'pointer', color: palette.text,
            display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 12, font: 'inherit', textAlign: 'left', borderRadius: forgeRadius.sm }}>
          <PageThumb src={thumbs[template.id]} label={template.label} width={thumbWidth} />
          <span style={{ display: 'flex', flexDirection: 'column', gap: 2, width: thumbWidth }}>
            <span style={{ fontSize: 14, fontWeight: 600 }}>{busy === template.label ? 'Opening…' : template.label}</span>
            <span style={{ fontSize: 12, color: palette.muted, lineHeight: 1.35 }}>{template.detail}</span>
          </span>
        </button>
      </li>)}
    </ul>

    <h2 style={{ margin: '48px 0 12px', fontSize: 15, fontWeight: 600, color: palette.text }}>Recent</h2>
    {recent && recent.length
      ? <ul role="list" style={{ listStyle: 'none', margin: 0, padding: 0, maxWidth: 640 }}>
        {recent.map(item => <li key={item.path}>
          <button type="button" className="qf-btn qf-list-btn" style={controlRadius} disabled={!!busy} aria-label={`Open ${item.name}`}
            onClick={() => { void start(item.name, () => run('file.open', { path: item.path })); }}>
            <Icon name="file" /><span style={{ fontSize: 14 }}>{item.name}</span>
          </button>
        </li>)}
      </ul>
      : <p className="qf-note" style={{ maxWidth: 420, margin: 0, fontSize: 13 }}>
        Files you open appear here. Choose Open to bring in a Word, OpenDocument, RTF or Markdown file from this device.
      </p>}
  </section>;
}
