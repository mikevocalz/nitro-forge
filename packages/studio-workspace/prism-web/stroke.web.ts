import type { PointerEvent as PE } from 'react';
import { stabiliser, symmetryArms } from '../../prism/embedding/brush';
import { liveView } from '../../prism/embedding/live.web';
import type { Layer, Page, Point, Project, Rect } from '../../prism/embedding/model';
import { beginStroke } from '../../prism/embedding/pixel.web';
import { local, placed, renderPage } from '../../prism/embedding/render.web';
import { fitShape } from '../../prism/embedding/shape-fit';
import type { Desk } from './desk.web';

type Setup = {
  d: Desk;
  doc: Project;
  page: Page; // with the painted layer in it
  item: Layer;
  buffer: HTMLCanvasElement; // the layer's pixels, painted in place
  mask: Uint8Array | undefined;
  screen: HTMLCanvasElement;
  resolution: number;
  point: (e: { clientX: number; clientY: number }) => Point;
  finish: (freehand: HTMLCanvasElement | undefined) => void;
};
const holdTime = 500; // ms at rest before a drawn shape is corrected
const force = (e: { pointerType: string; pressure: number }) => (e.pointerType === 'pen' ? e.pressure || 0.1 : 1);

/** One stroke from press to lift. It paints once per frame however fast the pointer reports. */
export function strokeGesture({ d, doc, page, item, buffer, mask, screen, resolution, point, finish }: Setup, start: Point, e: PE) {
  const tool = d.tool as 'brush' | 'eraser' | 'clone';
  const [sx, sy] = [buffer.width / item.width, buffer.height / item.height];
  const inward = (p: Point) => {
    const a = local(item, p);
    return { x: a.x * sx, y: a.y * sy };
  };
  const outward = (p: Point) => placed(item, { x: p.x / sx, y: p.y / sy });
  const steady = stabiliser(tool === 'clone' ? 0 : d.smoothing);
  const origin = inward(start);
  steady.push(start.x, start.y, force(e), e.timeStamp);
  const stroke = beginStroke(
    buffer,
    {
      tool,
      brush: d.brush,
      size: d.size * sx,
      color: d.color,
      opacity: d.opacity,
      mask,
      cloneSource: d.clone,
      arms: tool === 'clone' ? undefined : symmetryArms(d.symmetry, inward),
      seed: Math.random() * 2 ** 32,
    },
    origin,
    force(e)
  );
  let frame = 0;
  let over = false;
  let quick: Awaited<ReturnType<typeof liveView>>;
  let ready = false;
  let drawing = false,
    again = false;
  let waiting: Rect[] = [];
  let freehand: HTMLCanvasElement | undefined;

  const onPage = (r: Rect): Rect => {
    const corners = [r, { x: r.x + r.width, y: r.y }, { x: r.x, y: r.y + r.height }, { x: r.x + r.width, y: r.y + r.height }].map(outward);
    const [x, y] = [Math.min(...corners.map((c) => c.x)), Math.min(...corners.map((c) => c.y))];
    return { x, y, width: Math.max(...corners.map((c) => c.x)) - x, height: Math.max(...corners.map((c) => c.y)) - y };
  };
  /** For a layer tied to its neighbours: the full renderer, as often as it can keep up. */
  async function whole() {
    if (drawing) {
      again = true;
      return;
    }
    drawing = true;
    try {
      do {
        again = false;
        const result = await renderPage(doc, page, false, resolution, { id: item.id, canvas: buffer });
        if (over) return;
        const ctx = screen.getContext('2d')!;
        ctx.clearRect(0, 0, screen.width, screen.height);
        ctx.drawImage(result, 0, 0);
        result.width = 0;
      } while (again);
    } catch (error) {
      d.warn(error);
    } finally {
      drawing = false;
    }
  }
  function draw() {
    frame = 0;
    if (over) return;
    waiting.push(...stroke.flush());
    if (!ready || !waiting.length) return;
    if (quick) waiting.forEach((r) => quick!(onPage(r)));
    else void whole();
    waiting = [];
  }
  const schedule = () => {
    frame ||= requestAnimationFrame(draw);
  };
  void liveView(doc, page, item, buffer, screen, resolution)
    .catch(() => undefined)
    .then((view) => {
      quick = view;
      ready = true;
      if (!over) schedule();
    });
  schedule();

  const go = ([x, y, p]: [number, number, number]) => stroke.move(inward({ x, y }), p);
  let rest = start;
  let timer = 0;
  const hold = () => {
    if (over || freehand || !d.correct || tool === 'clone') return;
    steady.finish().forEach(go);
    const path = stroke.path;
    const points = Array.from({ length: path.length / 3 }, (_, i) => outward({ x: path[i * 3]!, y: path[i * 3 + 1]! }));
    const fit = fitShape(points);
    if (!fit) return;
    waiting.push(...stroke.end());
    freehand = document.createElement('canvas');
    freehand.width = buffer.width;
    freehand.height = buffer.height;
    freehand.getContext('2d')!.drawImage(buffer, 0, 0);
    const forces = Array.from({ length: path.length / 3 }, (_, i) => path[i * 3 + 2]!).sort((a, b) => a - b);
    const middle = forces[forces.length >> 1]!;
    stroke.replay(fit.points.flatMap((p) => {
      const q = inward(p);
      return [q.x, q.y, middle];
    }));
    schedule();
    d.tell(fit.kind + '. Undo brings back your own line.');
  };
  const stop = () => {
    over = true;
    clearTimeout(timer);
    cancelAnimationFrame(frame);
  };
  return {
    move(_: Point, ev: PE) {
      if (freehand) return;
      const seen = ev.nativeEvent.getCoalescedEvents?.() ?? [];
      for (const one of seen.length ? seen : [ev]) {
        const at = point(one);
        go(steady.push(at.x, at.y, force(one), one.timeStamp));
      }
      const at = point(ev);
      if (Math.hypot(at.x - rest.x, at.y - rest.y) * d.scale > 4) {
        rest = at;
        clearTimeout(timer);
        timer = window.setTimeout(hold, holdTime);
      }
      schedule();
    },
    end() {
      if (!freehand) {
        steady.finish().forEach(go);
        waiting.push(...stroke.end());
      }
      draw();
      stop();
      finish(freehand);
    },
    cancel: stop,
    /** The page was drawn again underneath: put the unfinished stroke back on it. */
    repaint() {
      waiting.push({ x: 0, y: 0, width: buffer.width, height: buffer.height });
      schedule();
    },
  };
}
