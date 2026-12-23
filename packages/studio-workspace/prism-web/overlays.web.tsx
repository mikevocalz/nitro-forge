import { useEffect, useLayoutEffect, useRef, type RefObject } from 'react';
import { tipOutline, type Symmetry } from '../../prism/embedding/brush';
import type { Page } from '../../prism/embedding/model';
import { drawSelection, type Look, type Selection } from '../../prism/embedding/selection';
import type { Desk } from './desk.web';

type Window = { x: number; y: number; scale: number; width: number; height: number };

/** The selection over the page, at screen sharpness for any zoom. The outline marches unless motion is reduced. */
export function SelectionView({ s, look, view }: { s: Selection; look: Look; view: Window }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const { x, y, scale, width, height } = view;
  useLayoutEffect(() => {
    const canvas = ref.current!;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.round(width * ratio)),
      h = Math.max(1, Math.round(height * ratio));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext('2d')!;
    const image = ctx.createImageData(w, h);
    const edge = drawSelection(s, { x: x * ratio, y: y * ratio, scale: scale * ratio, width: w, height: h }, look, image.data);
    if (!edge) {
      ctx.putImageData(image, 0, 0);
      return;
    }
    const pixels = new Uint32Array(image.data.buffer);
    const dash = Math.round(5 * ratio);
    let phase = 0;
    const draw = () => {
      for (const i of edge) {
        const on = Math.floor(((i % w) + Math.floor(i / w) + phase) / dash) % 2;
        pixels[i] = on ? 0xffffffff : 0xff1a1212;
        // A second pixel keeps the line visible on dense screens.
        if (ratio > 1 && (i + 1) % w) pixels[i + 1] = pixels[i]!;
      }
      ctx.putImageData(image, 0, 0);
      phase = (phase + 1) % (dash * 2);
    };
    draw();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const timer = setInterval(draw, 90);
    return () => clearInterval(timer);
  }, [s, look, x, y, scale, width, height]);
  return <canvas ref={ref} className="ps-selected" data-look={look} aria-hidden />;
}

export const guiding = (d: Desk) => d.symmetry.mode !== 'off' && (d.tool === 'brush' || d.tool === 'eraser');
export function SymmetryGuide({ s, page, scale }: { s: Symmetry; page: Page; scale: number }) {
  const { x, y, mode, count } = s;
  const far = Math.hypot(page.width, page.height);
  const lines = [
    ...(mode === 'vertical' || mode === 'both' ? [`M${x} 0V${page.height}`] : []),
    ...(mode === 'horizontal' || mode === 'both' ? [`M0 ${y}H${page.width}`] : []),
    ...(mode === 'radial'
      ? Array.from({ length: count }, (_, i) => {
          const turn = (i / count) * Math.PI * 2 - Math.PI / 2;
          return `M${x} ${y}l${Math.cos(turn) * far} ${Math.sin(turn) * far}`;
        })
      : []),
  ].join('');
  return (
    <svg className="ps-symmetry" viewBox={`0 0 ${page.width} ${page.height}`} aria-hidden>
      <path className="ps-under" d={lines} />
      <path d={lines} />
      <circle className="ps-reach" cx={x} cy={y} r={22 / scale} data-axis="" />
      <circle cx={x} cy={y} r={7 / scale} />
    </svg>
  );
}

/** The size and shape of the tip under the pointer. Moved by hand, so a hover never draws the whole app again. */
export function TipMark({ d, mark, scale }: { d: Desk; mark: RefObject<SVGSVGElement | null>; scale: number }) {
  const { tool, brush } = d;
  const selecting = tool === 'selection';
  useEffect(() => {
    if (mark.current) mark.current.style.visibility = 'hidden';
  }, [mark, tool]);
  const across = Math.max(2, d.size * scale);
  const plain = selecting || tool === 'clone' || tool === 'bucket';
  const path = plain ? tipOutline({ tip: 'round' }) : tipOutline(brush);
  const turn = plain ? '' : `rotate(${brush.angle}) scale(1 ${brush.roundness})`;
  return (
    <svg ref={mark} className="ps-tipmark" viewBox="-1 -1 2 2" style={{ width: across, height: across, margin: -across / 2 }} aria-hidden>
      <g transform={turn}>
        <path className="ps-under" d={path} />
        <path d={path} />
      </g>
    </svg>
  );
}
