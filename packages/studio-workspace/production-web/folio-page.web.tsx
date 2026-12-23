import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { Mark, Edit, Point, Label } from './folio-document.web';

import { labelPlacement, stampFrame } from './folio-document.web';

export type Tool = 'Read' | 'Eraser' | Mark['kind'] | Label['kind'];
type PageProps = {
  pdf: PDFDocumentProxy;
  page: number;
  edits: Edit[];
  zoom?: number;
  tool?: Tool;
  color?: string;
  width?: number;
  text?: string;
  angle?: number;
  onMark?(edit: Edit): void;
  onErase?(edit: Edit): void;
};

export function Paper({ pdf, page, edits, zoom, tool = 'Read', color = '#fc573a', width = 3, text = '', angle = 0, onMark, onErase }: PageProps) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sheet, setSheet] = useState<PDFPageProxy>();
  const [failed, setFailed] = useState(false);
  const [draft, setDraftState] = useState<Mark>();
  // Pointer events can arrive faster than React renders: a mouse chord starts
  // the stroke from a pointermove, and the next move may come before that
  // render. The handlers read the live stroke here, not a stale closure.
  const live = useRef<Mark>(undefined);
  const setDraft = (next: Mark | undefined) => { live.current = next; setDraftState(next); };
  const [visible, setVisible] = useState(zoom != null);
  const marks = edits.filter(edit => edit.page === page);
  const turn = marks.filter(m => m.kind === 'Rotate').length * 90;
  useEffect(() => {
    if (zoom != null) return;
    const observer = new IntersectionObserver(([entry]) => setVisible(!!entry?.isIntersecting), { rootMargin: '150px' });
    observer.observe(frame.current!);
    return () => observer.disconnect();
  }, [zoom]);
  useEffect(() => {
    if (!visible) return;
    let active = true;
    pdf.getPage(page).then(p => { if (active) setSheet(p); }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [pdf, page, visible]);
  useEffect(() => {
    if (!sheet || !visible) return;
    const node = canvas.current!;
    const rotation = (sheet.rotate + turn) % 360;
    const base = sheet.getViewport({ scale: 1, rotation });
    const scale = Math.min((zoom ? Math.max(1300, 1200 * zoom) : 210) / base.width,
      4096 / base.height, 4096 / base.width);
    const viewport = sheet.getViewport({ scale, rotation });
    node.width = Math.ceil(viewport.width);
    node.height = Math.ceil(viewport.height);
    const task = sheet.render({ canvas: node, viewport });
    let active = true;
    task.promise.catch(() => { if (active) setFailed(true); });
    return () => { active = false; task.cancel(); };
  }, [sheet, turn, zoom, visible]);
  const view = sheet?.getViewport({ scale: 1, rotation: (sheet.rotate + turn) % 360 });
  function point(e: PointerEvent<SVGSVGElement>): Point {
    const r = e.currentTarget.getBoundingClientRect();
    const [x, y] = view!.convertToPdfPoint((e.clientX - r.left) * view!.width / r.width,
      (e.clientY - r.top) * view!.height / r.height);
    return { x: x!, y: y! };
  }
  function placeLabel(x: number, y: number) {
    if (!sheet || !view || !text.trim() ||
      (tool !== 'Stamp' && tool !== 'Signature' && tool !== 'Text' && tool !== 'Watermark')) return;
    const unit = sheet.userUnit;
    const tilt = tool === 'Watermark' ? angle : 0;
    const label = labelPlacement(tool, text.trim(), width, x / unit, y / unit,
      view.width / unit, view.height / unit, tilt);
    const [px, py] = view.convertToPdfPoint(label.x * unit, label.y * unit);
    onMark?.({ ...label, x: px!, y: py!, kind: tool, page, text: text.trim(), color, angle: sheet.rotate + turn + tilt });
  }
  function startStroke(e: PointerEvent<SVGSVGElement>) {
    if (tool !== 'Ink' && tool !== 'Highlight') return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraft({ kind: tool, color, width, points: [point(e)] });
  }
  function endStroke(e: PointerEvent<SVGSVGElement>) {
    const draft = live.current;
    if (!draft || !e.isPrimary) return;
    // A coalesced right-only move may be the first indication of a left
    // release. Its position is already outside the stroke.
    const points = e.pointerType === 'mouse' && (e.type === 'pointermove' || e.button !== 0)
      ? draft.points
      : [...draft.points, point(e)];
    onMark?.({ ...draft, page, points });
    setDraft(undefined);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
  }
  return <div ref={frame} className="folio-paper" style={{
    aspectRatio: view ? view.width + ' / ' + view.height : '3 / 4',
    width: zoom ? 'min(' + (zoom * 100) + '%, ' + (zoom * 780) + 'px)' : '100%',
  }}>
    {failed && <span role="alert">Page unavailable</span>}
    {visible && <canvas ref={canvas} aria-label={'PDF page ' + page} />}
    {view && visible && <svg viewBox={'0 0 ' + view.width + ' ' + view.height}
      style={{ touchAction: tool === 'Read' ? 'auto' : 'none', cursor: tool === 'Read' ? 'inherit' : 'crosshair' }}
      {...(tool === 'Stamp' && {
        role: 'button', tabIndex: 0, 'aria-label': 'Place ' + text + ' stamp in center',
        onKeyDown: (e: React.KeyboardEvent<SVGSVGElement>) => {
          if (e.key !== 'Enter' && e.key !== ' ') return;
          e.preventDefault();
          if (!e.repeat) placeLabel(view.width / 2, view.height / 2);
        },
      })}
      onPointerDown={e => {
        if (tool === 'Read' || !e.isPrimary || e.button !== 0) return;
        if (tool === 'Eraser') {
          // Hit-test the actual displayed strokes, newest first, using a
          // screen-space tolerance that stays usable on zoomed-out pages.
          const matrix = e.currentTarget.querySelector('g')?.getScreenCTM();
          if (!matrix) return;
          const p = point(e);
          const radius = 10 / Math.hypot(matrix.a, matrix.b);
          for (let i = marks.length - 1; i >= 0; i--) {
            const mark = marks[i]!;
            if (mark.kind !== 'Ink' && mark.kind !== 'Highlight') continue;
            const hit = mark.points.some((a, j) => {
              const b = mark.points[j + 1] ?? a;
              const x = b.x - a.x, y = b.y - a.y;
              const t = Math.max(0, Math.min(1, ((p.x - a.x) * x + (p.y - a.y) * y) / (x*x + y*y || 1)));
              return Math.hypot(p.x - a.x - t*x, p.y - a.y - t*y) <= radius + mark.width / 2;
            });
            if (hit) return onErase?.(mark);
          }
          return;
        }
        if (tool !== 'Ink' && tool !== 'Highlight') {
          const rect = e.currentTarget.getBoundingClientRect();
          placeLabel((e.clientX - rect.left) * view.width / rect.width,
            (e.clientY - rect.top) * view.height / rect.height);
          return;
        }
        startStroke(e);
      }}
      onPointerMove={e => {
        if (!e.isPrimary) return;
        // During a mouse chord only the first down and final up get their
        // own events. Intermediate button changes arrive as pointermove.
        if (e.pointerType === 'mouse') {
          if (!(e.buttons & 1)) return endStroke(e);
          if (!live.current && e.button === 0) return startStroke(e);
        }
        const mark = live.current;
        if (!mark) return;
        setDraft({ ...mark, points: [...mark.points, point(e)] });
      }}
      onPointerUp={endStroke}
      onPointerCancel={() => setDraft(undefined)}>
      <g transform={'matrix(' + view.transform.join(' ') + ')'}>
        {[...marks, draft].map((mark, i) => !mark || mark.kind === 'Rotate' || mark.kind === 'Move' ? null :
          'text' in mark ? <g key={i} transform={`translate(${mark.x} ${mark.y}) rotate(${mark.angle})`}>
            {mark.kind === 'Stamp' && <StampFrame mark={mark} />}
            <text fontWeight={mark.kind === 'Stamp' ? 'bold' : undefined} fontFamily={mark.kind === 'Signature' ? 'Times New Roman, serif' : 'Helvetica, Arial, sans-serif'}
            fontStyle={mark.kind === 'Signature' ? 'italic' : undefined} textLength={mark.length} lengthAdjust="spacingAndGlyphs" fontSize={mark.size} fill={mark.color}
            textAnchor={mark.kind === 'Watermark' ? 'middle' : 'start'}
            opacity={mark.kind === 'Watermark' ? 0.32 : 1}
            transform="scale(1 -1)">{mark.text}</text></g> :
          <polyline key={i} stroke={mark.color} strokeWidth={mark.width} strokeLinecap="round" fill="none"
            opacity={mark.kind === 'Ink' ? 1 : 0.38} points={mark.points.map(p => p.x + ',' + p.y).join(' ')} />)}
      </g>
    </svg>}
  </div>;
}

function StampFrame({ mark }: { mark: Label }) {
  const { borderWidth, ...box } = stampFrame(mark);
  return <rect {...box} fill="none" stroke={mark.color} strokeWidth={borderWidth} />;
}
