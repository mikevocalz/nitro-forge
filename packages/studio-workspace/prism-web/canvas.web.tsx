import { useEffect, useLayoutEffect, useReducer, useRef, useState, type PointerEvent as PE } from 'react';
import { gridBackground } from './transparency';
import { clamp, Desk, hint } from './desk.web';
import { layer, type Layer, type Point, type Node, type Rect, type Page } from '../../prism/embedding/model';
import { hitTest, imageFor, local, renderPage, surface } from '../../prism/embedding/render.web';
import { Painter } from '../../prism/embedding/brush';
import { defaultBrush } from '../../prism/embedding/brushes';
import { combine, selection, type SelectMode, type Selection } from '../../prism/embedding/selection';
import { layerMask, onLayer, pageSize, pick, traced } from '../../prism/embedding/select.web';
import { guiding, SelectionView, SymmetryGuide, TipMark } from './overlays.web';
import { fillAreas, pointer } from './selecting.web';
import { strokeGesture } from './stroke.web';
import { pathData, pathLayer, pathNodes, normalizePath, resizeLayer } from '../../prism/embedding/vector.web';
import { fillPixels, floodFill, sampleColor } from '../../prism/embedding/pixel.web';

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function box(a: Point, b: Point) {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), width: Math.abs(a.x - b.x), height: Math.abs(a.y - b.y) };
}
function clip(p: Point, page: Page) {
  return { x: clamp(p.x, 0, page.width), y: clamp(p.y, 0, page.height) };
}
function ruler(length: number, offset: number, scale: number) {
  const unit = 10 ** Math.floor(Math.log10(85 / scale));
  const step = [1, 2, 5, 10].map((n) => n * unit).find((n) => n * scale >= 56)!;
  const start = Math.floor(-offset / scale / step) * step;
  return Array.from({ length: Math.ceil(length / scale / step) + 2 }, (_, i) => {
    const value = start + i * step;
    return (
      <span key={i} style={{ left: offset + value * scale, width: step * scale }}>
        {+value.toFixed(2)}
      </span>
    );
  });
}
type Gesture = {
  move: (p: Point, e: PE) => void;
  end: (p: Point, e: PE) => void;
  cancel?: () => void;
  repaint?: () => void;
};
/** Shift adds, Alt takes away, both keep the overlap. Otherwise the toolbar decides. */
const selectMode = (d: Desk, e: PE): SelectMode =>
  e.shiftKey && e.altKey ? 'intersect' : e.shiftKey ? 'add' : e.altKey ? 'subtract' : d.selectMode;
type Preview = { layers: Layer[]; live?: { id: string; canvas: HTMLCanvasElement } };
function snapped(delta: number, points: number[], lines: number[], range: number) {
  let closest = range,
    result = delta;
  for (const p of points)
    for (const target of lines) {
      const gap = Math.abs(p + delta - target);
      if (gap < closest) {
        closest = gap;
        result = target - p;
      }
    }
  return result;
}

/** Previews stay transient. Only the completed gesture advances the history. */
/** Tools that leave marks, so the controls get out of their way. */
const painting = ['brush', 'eraser', 'clone'];
export function Canvas({ d }: { d: Desk }) {
  const ref = useRef<HTMLDivElement>(null);
  const pixels = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 600, height: 480 });
  const [preview, setPreview] = useState<Preview>();
  const [marquee, setMarquee] = useState<Rect>();
  /** A selection being drawn: its outline in page units, or the brush's mask so far. */
  const [trace, setTrace] = useState('');
  const [painted, setPainted] = useState<Selection>();
  const [rough, setRough] = useState('');
  const [hover, setHover] = useState<Point>();
  const [redraw, drawAgain] = useReducer((n: number) => n + 1, 0);
  const mark = useRef<SVGSVGElement>(null);
  const gesture = useRef<Gesture | undefined>(undefined);
  const pointers = useRef(new Map<number, Point>());
  const space = useRef(false);
  /** A quick two or three finger tap: undo or redo, as painting apps on tablets do. */
  const tap = useRef({ fingers: 0, since: 0, moved: false, drifted: false, from: { x: 0, y: 0 } });
  const waits = useRef<number[]>([]);
  const p = d.page,
    doc = d.doc;
  const patch = d.preview;
  const layers =
    preview?.layers ??
    (patch ? p.layers.map((l) => (l.id === patch.id ? { ...l, ...patch.props } : l)) : p.layers);
  const rulerSize = !d.focus && d.rulers && size.width >= 530 ? 19 : 0;
  const margin = (size.width < 530 ? 30 : 68) + rulerSize;
  // On tablets the rail, page control and tool options float over the canvas.
  const [marginX, marginY] = d.tablet && !d.focus ? [152, 112] : [margin, margin];
  const fit = Math.max(0.01, Math.min((size.width - marginX) / p.width, (size.height - marginY) / p.height));
  const scale = fit * d.zoom;
  const ox = (size.width + rulerSize - p.width * scale) / 2 + d.pan.x;
  const oy = (size.height + rulerSize - p.height * scale) / 2 + d.pan.y;
  const width = p.width * scale,
    height = p.height * scale;
  const point = (e: { clientX: number; clientY: number }) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left - ox) / scale, y: (e.clientY - r.top - oy) / scale };
  };
  const offset = (x: number, y: number) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: x - r.left - (r.width + rulerSize) / 2, y: y - r.top - (r.height + rulerSize) / 2 };
  };
  useLayoutEffect(() => {
    const root = ref.current!;
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width) setSize({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(root);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey || !e.shiftKey)
        d.zoomBy(Math.exp(clamp(-e.deltaY * 0.0025, -0.45, 0.45)), offset(e.clientX, e.clientY));
      else {
        d.pan = { x: d.pan.x - e.deltaX - e.deltaY, y: d.pan.y };
        d.refresh();
      }
    };
    const keyboard = (e: KeyboardEvent) => {
      if (e.code === 'Space') space.current = e.type === 'keydown';
    };
    const reset = () => {
      space.current = false;
      d.pressing = false;
      d.held = undefined;
      pointers.current.clear();
      cancel();
    };
    root.addEventListener('wheel', wheel, { passive: false });
    window.addEventListener('keydown', keyboard);
    window.addEventListener('keyup', keyboard);
    window.addEventListener('blur', reset);
    return () => {
      observer.disconnect();
      root.removeEventListener('wheel', wheel);
      window.removeEventListener('keydown', keyboard);
      window.removeEventListener('keyup', keyboard);
      window.removeEventListener('blur', reset);
    };
  }, [d, rulerSize]);
  useLayoutEffect(() => {
    d.fit = fit;
    d.refresh();
  }, [d, fit]);
  useEffect(() => {
    cancel();
  }, [p.id, d.tool, doc]);
  const resolution = Math.min(
    Math.max(0.05, scale * Math.min(window.devicePixelRatio || 1, 2)),
    4096 / Math.max(p.width, p.height),
    Math.sqrt(12000000 / (p.width * p.height))
  );
  useLayoutEffect(() => {
    let active = true;
    const canvas = pixels.current!;
    const id = requestAnimationFrame(() => {
      void renderPage(doc, { ...p, layers }, false, resolution, preview?.live, () => !active)
        .then((result) => {
          if (!active) return;
          canvas.width = result.width;
          canvas.height = result.height;
          canvas.getContext('2d')!.drawImage(result, 0, 0);
          gesture.current?.repaint?.();
        })
        .catch((e) => {
          if (active) d.warn(e);
        });
    });
    return () => {
      active = false;
      cancelAnimationFrame(id);
    };
  }, [p, doc, preview, patch, resolution, redraw]);
  /** The chosen layer's pixels, ready for the next stroke. A finished stroke leaves its own canvas here. */
  const cache = useRef<{ src: string; source: HTMLImageElement | HTMLCanvasElement } | undefined>(undefined);
  useEffect(() => {
    const src = d.selected?.src;
    if (src && cache.current?.src !== src)
      void imageFor(src)
        .then((source) => {
          if (src === d.selected?.src) cache.current = { src, source };
        })
        .catch(d.warn);
  }, [d.selected?.src]);

  function cancel() {
    gesture.current?.cancel?.();
    gesture.current = undefined;
    setPreview(undefined);
    setMarquee(undefined);
    setTrace('');
    setRough('');
    setPainted(undefined);
  }
  function transient(label: string, fn: (at: Point, e: PE) => Layer[]) {
    gesture.current = {
      move(at, e) {
        setPreview({ layers: fn(at, e) });
      },
      end(at, e) {
        d.layersTo(label, fn(at, e));
      },
    };
  }
  function paint(start: Point, e: PE) {
    const tool = d.tool;
    if (!['brush', 'eraser', 'clone', 'bucket'].includes(tool)) return;
    const target = d.selected;
    if (target && (target.locked || !target.visible)) return d.tell('Select an unlocked, visible pixel layer.');
    const existing = target?.kind === 'image';
    if (!existing && (tool === 'clone' || tool === 'eraser'))
      return d.tell('Choose a pixel layer or rasterize the selected artwork.');
    const item = existing
      ? target
      : layer('image', { name: 'Paint', width: p.width, height: p.height, fill: 'none' });
    const current = cache.current;
    if (item.src && current?.src !== item.src) return d.tell('The image is still loading. Try the stroke again.');
    const image = item.src ? current?.source : null;
    const startInLayer = local(item, start);
    if (startInLayer.x < 0 || startInLayer.y < 0 || startInLayer.x > item.width || startInLayer.y > item.height)
      return d.tell('Start inside this layer or add a new pixel layer.');
    const [w, h] = !image ? [item.width, item.height] : 'naturalWidth' in image ? [image.naturalWidth, image.naturalHeight] : [image.width, image.height];
    const buf = surface(w, h);
    const ctx = buf.getContext('2d', { willReadFrequently: true })!;
    if (image) ctx.drawImage(image, 0, 0);
    const map = (at: Point) => {
      const a = local(item, at);
      return { x: (a.x * buf.width) / item.width, y: (a.y * buf.height) / item.height };
    };
    const origin = map(start);
    if (tool === 'clone' && (e.altKey || !d.clone)) {
      d.clone = origin;
      d.tell('Clone source set. Paint the destination.');
      return;
    }
    const compose = (l: Layer) => (existing ? p.layers.map((v) => (v === item ? l : v)) : [...p.layers, l]);
    const keep = (canvas: HTMLCanvasElement, label: string) => {
      const src = canvas.toDataURL();
      const next = { ...item, src };
      const held = d.layers.some((l) => l.id === item.id);
      cache.current = { src, source: canvas };
      d.layersTo(label, held ? d.layers.map((l) => (l.id === item.id ? next : l)) : [...d.layers, next], [item.id]);
    };
    if (tool === 'bucket') {
      if (d.fillKind === 'area') {
        if (floodFill(buf, origin, d.color, d.tolerance, d.area && layerMask(d.area, item, buf.width, buf.height))) keep(buf, 'Flood fill');
        return;
      }
      const mask = d.area && onLayer(d.area, item, buf.width, buf.height);
      const ramp = (to: Point) => {
        const next = surface(buf.width, buf.height);
        next.getContext('2d')!.drawImage(buf, 0, 0);
        fillPixels(next, { color: d.color, end: d.stroke, from: origin, to: map(to), opacity: d.opacity }, mask);
        return next;
      };
      gesture.current = {
        move(at) {
          setPreview({ layers: compose(item), live: { id: item.id, canvas: ramp(at) } });
        },
        end(at) {
          if (distance(start, at) * scale > 2) keep(ramp(at), 'Gradient fill');
        },
      };
      return;
    }
    if (tool === 'brush' || tool === 'eraser') d.library.used(d.brushIds[tool]);
    const stroke = strokeGesture(
      {
        d,
        doc,
        page: { ...p, layers: compose(item) },
        item,
        buffer: buf,
        mask: d.area && layerMask(d.area, item, buf.width, buf.height),
        screen: pixels.current!,
        resolution,
        point,
        finish(freehand) {
          if (freehand) keep(freehand, hint[tool]);
          keep(buf, freehand ? 'Correct shape' : hint[tool]);
        },
      },
      start,
      e
    );
    let done = false;
    gesture.current = {
      ...stroke,
      end() {
        done = true;
        stroke.end();
      },
      cancel() {
        stroke.cancel();
        if (!done) drawAgain();
      },
    };
  }

  /** Follows the pointer with the outline of a lasso. The desk decides what the closed shape does. */
  function lasso(a: Point, mode: SelectMode) {
    const fresh = !d.lasso.length;
    if (fresh) d.lassoMode = mode;
    else if (d.lasso.length > 2 && distance(a, d.lasso[0]!) * scale < 14) return d.finishLasso();
    d.lasso = [...d.lasso, a];
    let dragged = false;
    gesture.current = {
      move(b) {
        if (distance(d.lasso.at(-1)!, b) * scale < 2.5) return;
        dragged = true;
        d.lasso = [...d.lasso, b];
        d.refresh();
      },
      end() {
        // A drag draws the whole outline. Clicks place corners until the shape is closed.
        if (fresh && dragged) d.finishLasso();
        else d.refresh();
      },
      cancel() {
        if (fresh && dragged) d.lasso = [];
      },
    };
    d.refresh();
  }
  /** Shows the rough stroke as it is drawn. The finished areas appear when it ends. */
  function magic(a: Point) {
    const [w, h] = pageSize(p);
    const painter = new Painter(w, h, pointer, d.size);
    const points = [a];
    const middle: number[] = [];
    painter.move(a.x, a.y, 1);
    const show = () => setRough(points.map((q) => q.x + ' ' + q.y).join('L') + (points.length < 2 ? 'h.01' : ''));
    show();
    gesture.current = {
      move(_, ev) {
        const seen = ev.nativeEvent.getCoalescedEvents?.() ?? [];
        for (const one of seen.length ? seen : [ev]) {
          const at = point(one);
          painter.move(at.x, at.y, 1);
          points.push(at);
        }
        show();
      },
      end() {
        painter.finish();
        for (let i = 0; i < painter.path.length; i += 3) {
          const [x, y] = [Math.floor(painter.path[i]!), Math.floor(painter.path[i + 1]!)];
          if (x >= 0 && y >= 0 && x < w && y < h) middle.push(y * w + x);
        }
        fillAreas(d, painter.coverage, middle);
      },
    };
  }
  function select(a: Point, e: PE) {
    const kind = d.selectKind;
    const mode = selectMode(d, e);
    if (kind === 'wand') {
      const item = d.sampleAll ? undefined : d.selected;
      if (!d.sampleAll && (!item || item.kind === 'adjust')) return d.tell('Select a layer, or turn on All layers.');
      void d.task('Selecting', async () => {
        const found = await pick(doc, p, item, a, d.tolerance, d.contiguous);
        d.setArea(combine(d.area, found, mode), 'Magic wand');
      });
      return;
    }
    if (kind === 'brush') {
      const [w, h] = pageSize(p);
      const painter = new Painter(w, h, { ...defaultBrush, hardness: d.hardness }, d.size);
      const base = d.area?.data;
      const data = mode === 'intersect' || !base ? new Uint8Array(w * h) : base.slice();
      let frame = 0;
      const draw = () => {
        frame = 0;
        for (const r of painter.take())
          for (let y = r.y; y < r.y + r.height; y++)
            for (let x = r.x, i = y * w + x; x < r.x + r.width; x++, i++) {
              const v = painter.coverage[i]! >> 8,
                was = base ? base[i]! : 0;
              data[i] = mode === 'subtract' ? Math.min(was, 255 - v) : mode === 'intersect' ? Math.min(was, v) : Math.max(was, v);
            }
        setPainted({ width: w, height: h, data, box: { x: 0, y: 0, width: w, height: h } });
      };
      painter.move(a.x, a.y, 1);
      draw();
      gesture.current = {
        move(_, ev) {
          const seen = ev.nativeEvent.getCoalescedEvents?.() ?? [];
          for (const one of seen.length ? seen : [ev]) {
            const at = point(one);
            painter.move(at.x, at.y, 1);
          }
          frame ||= requestAnimationFrame(draw);
        },
        end() {
          painter.finish();
          cancelAnimationFrame(frame);
          draw();
          d.setArea(selection(w, h, data), 'Selection brush');
        },
        cancel: () => cancelAnimationFrame(frame),
      };
      return;
    }
    if (kind === 'lasso') return lasso(a, mode);
    const shiftAtStart = e.shiftKey;
    const range = (b: Point, ev: PE) => {
      const r = box(a, b);
      if (ev.shiftKey && !shiftAtStart) {
        const side = Math.max(r.width, r.height);
        return { x: b.x < a.x ? a.x - side : a.x, y: b.y < a.y ? a.y - side : a.y, width: side, height: side };
      }
      return r;
    };
    gesture.current = {
      move(b, ev) {
        const r = range(b, ev);
        const [rx, ry] = [r.width / 2, r.height / 2];
        setTrace(
          kind === 'rect'
            ? `M${r.x} ${r.y}h${r.width}v${r.height}h${-r.width}z`
            : `M${r.x} ${r.y + ry}a${rx} ${ry} 0 1 0 ${r.width} 0a${rx} ${ry} 0 1 0 ${-r.width} 0z`
        );
      },
      end(b, ev) {
        const r = range(b, ev);
        if (r.width * scale < 3 || r.height * scale < 3) {
          if (mode === 'new') d.setArea(undefined, 'Deselect');
          return;
        }
        const shape = traced(p, (ctx) => {
          if (kind === 'rect') ctx.rect(r.x, r.y, r.width, r.height);
          else ctx.ellipse(r.x + r.width / 2, r.y + r.height / 2, r.width / 2, r.height / 2, 0, 0, Math.PI * 2);
        });
        d.setArea(combine(d.area, shape, mode), kind === 'rect' ? 'Rectangle selection' : 'Ellipse selection');
      },
    };
  }
  function pickColor(a: Point) {
    const c = pixels.current!;
    const color = sampleColor(c, { x: (a.x * c.width) / p.width, y: (a.y * c.height) / p.height });
    if (color) d.setFill(color);
  }
  function settle(app: Element | null) {
    waits.current.forEach(clearTimeout);
    waits.current = [];
    app?.removeAttribute('data-working');
  }
  function begin(e: PE<HTMLDivElement>) {
    const pen = e.pointerType === 'pen';
    if (d.busy || d.panel || (e.button === 2 && !pen)) return;
    if (e.button === 2) {
      if (d.gestures.side === 'dropper') pickColor(point(e));
      return;
    }
    d.presses++;
    d.pressing = true;
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const pointer = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, pointer);
    if (e.pointerType === 'touch') {
      if (pointers.current.size === 1) tap.current = { ...tap.current, fingers: 1, since: e.timeStamp, moved: false };
      else tap.current.fingers = Math.max(tap.current.fingers, pointers.current.size);
    }
    if (pointers.current.size > 1) {
      settle(e.currentTarget.closest('.ps-app'));
      cancel();
      return;
    }
    const a = point(e),
      tool = d.tool;
    const target = (e.target as HTMLElement).dataset;
    const current = d.selected;
    const marks = painting.includes(tool);
    if (marks) {
      const app = e.currentTarget.closest('.ps-app');
      if (d.gestures.clear) waits.current.push(window.setTimeout(() => app?.setAttribute('data-working', ''), 160));
      if (d.gestures.hold === 'dropper' && e.pointerType !== 'mouse')
        waits.current.push(window.setTimeout(() => {
          if (tap.current.drifted) return;
          cancel();
          pickColor(a);
        }, 520));
    }
    tap.current.drifted = false;
    tap.current.from = pointer;
    if (space.current || e.button === 1 || tool === 'hand' || (marks && e.pointerType === 'touch' && d.gestures.finger === 'pan')) {
      const pan = d.pan;
      gesture.current = {
        move(_, ev) {
          d.pan = { x: pan.x + ev.clientX - pointer.x, y: pan.y + ev.clientY - pointer.y };
          d.refresh();
        },
        end() {},
      };
      return;
    }
    if (tool === 'zoom') {
      d.zoomBy(e.altKey ? 0.67 : 1.5, offset(e.clientX, e.clientY));
      return;
    }
    // Sample the composited artwork without switching out of the shape tool.
    // setFill targets the next shape here, leaving selected layers untouched.
    const sampleShape = e.altKey && ['rect', 'ellipse', 'polygon', 'star'].includes(tool);
    if (tool === 'dropper' || sampleShape) {
      if (a.x < 0 || a.y < 0 || a.x >= p.width || a.y >= p.height) return;
      const c = pixels.current!;
      const color = sampleColor(c, { x: (a.x * c.width) / p.width, y: (a.y * c.height) / p.height });
      if (color) d.setFill(color);
      return;
    }
    if (target.axis !== undefined) {
      gesture.current = {
        move(b) {
          const at = clip(b, p);
          d.symmetry = { ...d.symmetry, x: Math.round(at.x), y: Math.round(at.y) };
          d.refresh();
        },
        end() {},
      };
      return;
    }
    if (tool === 'selection') return select(a, e);
    if (tool === 'bucket' && d.fillKind === 'magic') return magic(a);
    if (tool === 'bucket' && d.fillKind === 'lasso') return lasso(a, 'new');
    if (tool === 'crop') {
      const range = (b: Point) => box(clip(a, p), clip(b, p));
      gesture.current = {
        move(b) {
          setMarquee(range(b));
        },
        end(b) {
          const r = range(b);
          if (r.width < 1 || r.height < 1) return;
          d.area = undefined;
          d.update('Crop page', {
            ...p,
            width: Math.round(r.width),
            height: Math.round(r.height),
            layers: p.layers.map((l) => ({ ...l, x: l.x - r.x, y: l.y - r.y })),
          });
          d.fitView();
          d.setTool('move');
        },
      };
      return;
    }
    if (tool === 'gradient') {
      if (!current || current.kind === 'image' || !d.canEdit)
        return d.tell('Select a vector shape or text frame first.');
      transient('Gradient', (b) =>
        p.layers.map((l) =>
          l === current
            ? {
                ...l,
                fill: l.fill === 'none' ? d.color : l.fill,
                gradient: {
                  end: l.gradient?.end ?? (d.stroke === l.fill ? '#ffffff' : d.stroke),
                  angle: (Math.atan2(b.y - a.y, b.x - a.x) * 180) / Math.PI - l.rotation,
                },
              }
            : l
        )
      );
      return;
    }
    if (tool === 'pen') {
      if (d.points.length > 2 && distance(a, d.points[0]!) * scale < 12) {
        d.finishPath(true);
        return;
      }
      d.points = [...d.points, a];
      d.refresh();
      gesture.current = {
        move(b) {
          d.points[d.points.length - 1] = { ...a, out: b, in: { x: 2 * a.x - b.x, y: 2 * a.y - b.y } };
          d.refresh();
        },
        end() {},
      };
      return;
    }
    if (tool === 'pencil' || tool === 'line') {
      const nodes: Node[] = [a];
      const curve = (b: Point) =>
        pathLayer(tool === 'line' ? [a, b] : [...nodes, b], {
          name: hint[tool],
          fill: 'none',
          stroke: d.color,
          strokeWidth: tool === 'line' ? d.lineWidth || 3 : Math.max(1, d.size / 8),
        });
      gesture.current = {
        move(b) {
          if (tool === 'pencil' && distance(nodes.at(-1)!, b) * scale > 2) nodes.push(b);
          setPreview({ layers: [...p.layers, curve(b)] });
        },
        end(b) {
          if (distance(a, b) * scale > 1 || nodes.length > 2) d.add([curve(b)], hint[tool]);
        },
      };
      return;
    }
    if (tool === 'rect' || tool === 'ellipse' || tool === 'polygon' || tool === 'star' || tool === 'text') {
      const base = layer(tool, { name: hint[tool], fill: d.color, stroke: d.stroke, strokeWidth: d.lineWidth });
      const object = (b: Point, shift: boolean) => {
        const r = box(a, b);
        if (r.width * scale < 3 || r.height * scale < 3) {
          r.width = p.width * (tool === 'text' ? 0.45 : 0.2);
          r.height = tool === 'text' ? p.height * 0.16 : r.width;
        }
        if (shift || tool === 'star' || tool === 'polygon') r.height = r.width;
        return {
          ...base,
          ...r,
          ...(tool === 'text' && {
            text: '',
            fontFamily: 'Arial',
            fontSize: Math.max(8, Math.min(r.height * 0.45, p.width * 0.055)),
          }),
        };
      };
      gesture.current = {
        move(b, ev) {
          const l = object(b, ev.shiftKey);
          if (tool === 'text') setMarquee(l);
          else setPreview({ layers: [...p.layers, l] });
        },
        end(b, ev) {
          d.add([object(b, ev.shiftKey)], 'Add ' + hint[tool]);
          d.setTool('move');
          if (tool === 'text') d.show('Edit text');
        },
      };
      return;
    }
    if (tool !== 'move' && tool !== 'node') {
      paint(a, e);
      return;
    }
    if (current && !current.locked && target.node !== undefined) {
      const idx = Number(target.node),
        handle = target.handle;
      d.node = idx;
      d.refresh();
      const nodes = pathNodes(current);
      transient('Edit curve', (b) => {
        const pos = local(current, b),
          prev = nodes[idx]!;
        const delta = (pt: Point) => ({ x: pt.x + pos.x - prev.x, y: pt.y + pos.y - prev.y });
        const next = handle
          ? { ...prev, [handle]: pos }
          : { ...prev, ...pos, ...(prev.in && { in: delta(prev.in) }), ...(prev.out && { out: delta(prev.out) }) };
        return p.layers.map((l) =>
          l === current
            ? normalizePath({ ...l, kind: 'path', nodes: nodes.map((n, i) => (i === idx ? next : n)) })
            : l
        );
      });
      return;
    }
    if (current && !current.locked && target.handle) {
      const signX = target.handle.includes('e') ? 1 : -1,
        signY = target.handle.includes('s') ? 1 : -1;
      const r = (current.rotation * Math.PI) / 180;
      transient('Transform', (b, ev) =>
        p.layers.map((l) => {
          if (l !== current) return l;
          const cx = l.x + l.width / 2,
            cy = l.y + l.height / 2;
          if (target.handle === 'rotate') {
            const angle = (Math.atan2(b.y - cy, b.x - cx) * 180) / Math.PI + 90;
            return { ...l, rotation: ev.shiftKey ? Math.round(angle / 15) * 15 : angle };
          }
          const w = Math.max(1, l.width + signX * ((b.x - a.x) * Math.cos(r) + (b.y - a.y) * Math.sin(r)));
          const h = ev.shiftKey
            ? (w * l.height) / (l.width || 1)
            : Math.max(1, l.height + signY * ((b.y - a.y) * Math.cos(r) - (b.x - a.x) * Math.sin(r)));
          const dx = (signX * (w - l.width)) / 2,
            dy = (signY * (h - l.height)) / 2;
          return {
            ...resizeLayer(l, w, h),
            x: cx + dx * Math.cos(r) - dy * Math.sin(r) - w / 2,
            y: cy + dx * Math.sin(r) + dy * Math.cos(r) - h / 2,
          };
        })
      );
      return;
    }
    const hit = hitTest(p, a, 7 / scale);
    if (!hit) {
      d.select();
      return;
    }
    if (e.shiftKey || !d.selection.includes(hit.id)) d.select(hit.id, e.shiftKey);
    if (!d.selection.includes(hit.id)) return;
    if (tool === 'node') {
      if (hit.kind !== 'path') d.convert();
      return;
    }
    const moving = d.selection;
    const others = p.layers.filter((l) => !moving.includes(l.id) && l.visible);
    const xs = [0, p.width / 2, p.width, ...others.flatMap((l) => [l.x, l.x + l.width])];
    const ys = [0, p.height / 2, p.height, ...others.flatMap((l) => [l.y, l.y + l.height])];
    let dragged = false;
    const translate = (b: Point, ev: PE) => {
      const snap = d.snap && !ev.altKey;
      const dx = snap
        ? snapped(b.x - a.x, [hit.x, hit.x + hit.width / 2, hit.x + hit.width], xs, 4 / scale)
        : b.x - a.x;
      const dy = snap
        ? snapped(b.y - a.y, [hit.y, hit.y + hit.height / 2, hit.y + hit.height], ys, 4 / scale)
        : b.y - a.y;
      return p.layers.map((l) => (!l.locked && moving.includes(l.id) ? { ...l, x: l.x + dx, y: l.y + dy } : l));
    };
    gesture.current = {
      move(b, ev) {
        if (distance(a, b) * scale > 2) dragged = true;
        if (dragged) setPreview({ layers: translate(b, ev) });
      },
      end(b, ev) {
        if (dragged) d.layersTo('Move layers', translate(b, ev));
      },
    };
  }

  const tipped = ['brush', 'eraser', 'clone'].includes(d.tool) || (d.tool === 'bucket' && d.fillKind === 'magic') || (d.tool === 'selection' && d.selectKind === 'brush');
  function track(e: PE) {
    const tip = mark.current;
    if (tip) {
      const r = ref.current!.getBoundingClientRect();
      tip.style.visibility = e.pointerType === 'touch' ? 'hidden' : 'visible';
      tip.style.transform = `translate(${e.clientX - r.left}px,${e.clientY - r.top}px)`;
    }
    if (d.lasso.length && !gesture.current) setHover(point(e));
  }
  function move(e: PE) {
    track(e);
    const pts = pointers.current;
    if (!pts.has(e.pointerId)) return;
    const [a, b] = [...pts.values()];
    pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (a && b) {
      if (distance(e.pointerId === [...pts.keys()][0] ? a : b, { x: e.clientX, y: e.clientY }) > 6) tap.current.moved = true;
      const [s, t] = [...pts.values()];
      const ratio = distance(s!, t!) / Math.max(1, distance(a, b));
      d.zoomBy(ratio, offset((a.x + b.x) / 2, (a.y + b.y) / 2));
      d.pan = { x: d.pan.x + (s!.x + t!.x - a.x - b.x) / 2, y: d.pan.y + (s!.y + t!.y - a.y - b.y) / 2 };
      d.refresh();
      return;
    }
    gesture.current?.move(point(e), e);
  }
  const accent = 'var(--accent)';
  const spacing = 32 * scale;
  return (
    <div
      ref={ref}
      className="ps-stage"
      tabIndex={0}
      role="application"
      aria-label={`${d.studioName} canvas`}
      data-tool={d.tool}
      data-values={d.values}
      data-tip={tipped && d.size * scale > 7}
      onPointerDown={(e) => {
        try {
          begin(e);
        } catch (err) {
          cancel();
          d.warn(err);
        }
      }}
      onPointerMove={(e) => {
        if (distance(tap.current.from, { x: e.clientX, y: e.clientY }) > 6) tap.current.drifted = true;
        try {
          move(e);
        } catch (err) {
          cancel();
          d.warn(err);
        }
      }}
      onPointerUp={(e) => {
        settle(e.currentTarget.closest('.ps-app'));
        pointers.current.delete(e.pointerId);
        const { fingers, since, moved } = tap.current;
        if (!pointers.current.size && fingers > 1) {
          tap.current.fingers = 0;
          if (!moved && fingers < 5 && e.timeStamp - since < 350) d.tap(d.gestures[fingers === 2 ? 'two' : fingers === 3 ? 'three' : 'four']);
        }
        try {
          gesture.current?.end(point(e), e);
        } catch (err) {
          d.warn(err);
        } finally {
          cancel();
          d.pressing = pointers.current.size > 0;
          // The key was let go while drawing: go back now that the stroke is safe.
          if (d.held && !d.held.key) d.release();
        }
      }}
      onPointerCancel={(e) => {
        settle(e.currentTarget.closest('.ps-app'));
        pointers.current.delete(e.pointerId);
        d.pressing = false;
        cancel();
      }}
      onPointerLeave={() => {
        if (mark.current) mark.current.style.visibility = 'hidden';
      }}
      onDoubleClick={() => {
        if (d.lasso.length > 2) d.finishLasso();
        if (d.tool === 'move' && d.selected?.kind === 'text' && d.canEdit) d.show('Edit text');
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        d.show('Commands');
      }}
    >
      <div className="ps-sheet" style={{ left: ox, top: oy, width, height, background: gridBackground(d.transparency) }}>
        <canvas ref={pixels} aria-label={p.name} />
        {d.grid && spacing >= 4 && (
          <div className="ps-grid" style={{ backgroundSize: spacing + 'px ' + spacing + 'px' }} />
        )}
        {d.guides && (
          <>
            <div className="ps-guide" style={{ inset: p.margin * scale }} />
            <div className="ps-guide" style={{ inset: -p.bleed * scale, borderColor: '#ff746b' }} />
          </>
        )}
        {marquee && (
          <div
            className="ps-marquee"
            style={{
              left: marquee.x * scale,
              top: marquee.y * scale,
              width: marquee.width * scale,
              height: marquee.height * scale,
            }}
          />
        )}
        {(trace || d.lasso.length > 0) && (
          <svg className="ps-trace" viewBox={'0 0 ' + p.width + ' ' + p.height} aria-hidden>
            {[0, 1].map((i) => (
              <path key={i} d={trace || 'M' + [...d.lasso, ...(hover && !gesture.current ? [hover] : [])].map((q) => q.x + ' ' + q.y).join('L')} />
            ))}
            {!trace && !gesture.current && <circle cx={d.lasso[0]!.x} cy={d.lasso[0]!.y} r={5 / scale} />}
          </svg>
        )}
        {rough && (
          <svg className="ps-rough" viewBox={'0 0 ' + p.width + ' ' + p.height} aria-hidden>
            <path d={'M' + rough} stroke={d.color} strokeWidth={d.size} />
          </svg>
        )}
        {guiding(d) && <SymmetryGuide s={d.symmetry} page={p} scale={scale} />}
        {(d.tool === 'node' || d.tool === 'move' || d.tool === 'gradient') &&
          layers
            .filter((l) => d.selection.includes(l.id) && l.visible && l.kind !== 'adjust')
            .map((l) => (
              <div
                className="ps-bound"
                key={l.id}
                style={{
                  left: l.x * scale,
                  top: l.y * scale,
                  width: l.width * scale,
                  height: l.height * scale,
                  transform: 'rotate(' + l.rotation + 'deg)',
                }}
              >
                {d.canEdit &&
                  l.id === d.selected?.id &&
                  d.tool === 'move' &&
                  ['nw', 'ne', 'se', 'sw', 'rotate'].map((h) => (
                    <i className={'ps-handle ps-' + h} key={h} data-handle={h} />
                  ))}
                {d.tool === 'node' &&
                  l === layers.find((i) => i.id === d.selected?.id) &&
                  !l.locked &&
                  l.kind === 'path' && (
                    <svg
                      className="ps-nodes"
                      viewBox={'0 0 ' + (l.width || 1) + ' ' + (l.height || 1)}
                      style={{ transform: 'scale(' + (l.flipX ? -1 : 1) + ',' + (l.flipY ? -1 : 1) + ')' }}
                    >
                      <path d={pathData(l)} stroke={accent} strokeWidth={1 / scale} fill="none" />
                      {l.nodes?.map((n, i) => (
                        <g key={i}>
                          {(['in', 'out'] as const).map(
                            (h) =>
                              n[h] && (
                                <g key={h}>
                                  <path
                                    d={'M' + n.x + ' ' + n.y + 'L' + n[h].x + ' ' + n[h].y}
                                    stroke={accent}
                                    strokeWidth={1 / scale}
                                  />
                                  <circle
                                    cx={n[h].x}
                                    cy={n[h].y}
                                    r={4 / scale}
                                    data-node={i}
                                    data-handle={h}
                                    fill={accent}
                                  />
                                </g>
                              )
                          )}
                          <circle
                            cx={n.x}
                            cy={n.y}
                            r={5 / scale}
                            data-node={i}
                            fill={i === d.node ? accent : '#ffffff'}
                          />
                        </g>
                      ))}
                    </svg>
                  )}
              </div>
            ))}
        {d.tool === 'pen' && d.points.length > 0 && (
          <svg className="ps-nodes" viewBox={'0 0 ' + p.width + ' ' + p.height}>
            <path
              d={pathData({ ...layer('path'), nodes: d.points })}
              stroke={accent}
              strokeWidth={2 / scale}
              fill="none"
            />
            {d.points.map((n, i) => (
              <circle key={i} cx={n.x} cy={n.y} r={5 / scale} fill={accent} />
            ))}
          </svg>
        )}
      </div>
      {(painted ?? d.area) && (
        <SelectionView s={painted ?? d.area!} look={d.selectLook} view={{ x: ox, y: oy, scale, ...size }} />
      )}
      {tipped && <TipMark d={d} mark={mark} scale={scale} />}
      {!!rulerSize && (
        <>
          <div className="ps-ruler">{ruler(size.width, ox, scale)}</div>
          <div className="ps-ruler ps-vertical" style={{ width: size.height }}>
            {ruler(size.height, oy, scale)}
          </div>
          <div className="ps-origin" />
        </>
      )}
    </div>
  );
}
