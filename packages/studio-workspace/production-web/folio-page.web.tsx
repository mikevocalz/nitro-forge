import { useEffect, useRef, useState, type PointerEvent } from 'react';
import type { PDFDocumentProxy, PDFPageProxy } from 'pdfjs-dist';
import type { Mark, Edit, Point, Label } from './folio-document.web';

export type Tool = 'Read' | Mark['kind'] | Label['kind'];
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
};

export function Paper({ pdf, page, edits, zoom, tool = 'Read', color = '#fc573a', width = 3, text = '', angle = 0, onMark }: PageProps) {
  const frame = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [sheet, setSheet] = useState<PDFPageProxy>();
  const [failed, setFailed] = useState(false);
  const [draft, setDraft] = useState<Mark>();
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
  return <div ref={frame} className="folio-paper" style={{
    aspectRatio: view ? view.width + ' / ' + view.height : '3 / 4',
    width: zoom ? 'min(' + (zoom * 100) + '%, ' + (zoom * 780) + 'px)' : '100%',
  }}>
    {failed && <span role="alert">Page unavailable</span>}
    {visible && <canvas ref={canvas} aria-label={'PDF page ' + page} />}
    {view && visible && <svg viewBox={'0 0 ' + view.width + ' ' + view.height}
      style={{ touchAction: tool === 'Read' ? 'auto' : 'none', cursor: tool === 'Read' ? 'inherit' : 'crosshair' }}
      onPointerDown={e => {
        if (tool === 'Read' || !e.isPrimary || e.button !== 0) return;
        if (tool === 'Text' || tool === 'Watermark') {
          if (!text.trim() || !sheet) return;
          const location = point(e);
          if (tool === 'Watermark') {
            const [x, y] = view.convertToPdfPoint(view.width / 2, view.height / 2);
            location.x = x!;
            location.y = y!;
          }
          onMark?.({ ...location, kind: tool, page, size: width, text: text.trim(), color,
            angle: sheet.rotate + turn + (tool === 'Watermark' ? angle : 0) });
          return;
        }
        e.currentTarget.setPointerCapture(e.pointerId);
        setDraft({ kind: tool, color, width, points: [point(e)] });
      }}
      onPointerMove={e => {
        if (!draft || !e.isPrimary) return;
        const p = point(e);
        setDraft(mark => mark && { ...mark, points: [...mark.points, p] });
      }}
      onPointerUp={e => {
        if (!draft || !e.isPrimary) return;
        onMark?.({ ...draft, page, points: [...draft.points, point(e)] });
        setDraft(undefined);
      }}
      onPointerCancel={() => setDraft(undefined)}>
      <g transform={'matrix(' + view.transform.join(' ') + ')'}>
        {[...marks, draft].map((mark, i) => !mark || mark.kind === 'Rotate' || mark.kind === 'Move' ? null :
          'text' in mark ? <text key={i} fontFamily="Helvetica, Arial, sans-serif" fontSize={mark.size} fill={mark.color}
            textAnchor={mark.kind === 'Watermark' ? 'middle' : 'start'}
            opacity={mark.kind === 'Watermark' ? 0.32 : 1}
            transform={`translate(${mark.x} ${mark.y}) rotate(${mark.angle}) scale(1 -1)`}>{mark.text}</text> :
          <polyline key={i} stroke={mark.color} strokeWidth={mark.width} strokeLinecap="round" fill="none"
            opacity={mark.kind === 'Ink' ? 1 : 0.38} points={mark.points.map(p => p.x + ',' + p.y).join(' ')} />)}
      </g>
    </svg>}
  </div>;
}
