import { useEffect, useLayoutEffect, useRef, useState, type PointerEvent as PE } from 'react';
import { clamp, Desk, hint } from './desk.web';
import { layer, type Layer, type Point, type Node, type Rect, type Page } from '../../prism/embedding/model';
import { hitTest, imageFor, local, renderPage, surface } from '../../prism/embedding/render.web';
import { pathData, pathLayer, pathNodes, normalizePath, resizeLayer } from '../../prism/embedding/vector.web';
import { beginStroke, floodFill, sampleColor } from '../../prism/embedding/pixel.web';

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
type Gesture = { move: (p: Point, e: PE) => void; end: (p: Point, e: PE) => void };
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
export function Canvas({ d }: { d: Desk }) {
  const ref = useRef<HTMLDivElement>(null);
  const pixels = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ width: 600, height: 480 });
  const [preview, setPreview] = useState<Preview>();
  const [marquee, setMarquee] = useState<Rect>();
  const gesture = useRef<Gesture | undefined>(undefined);
  const pointers = useRef(new Map<number, Point>());
  const space = useRef(false);
  /** A quick two or three finger tap: undo or redo, as painting apps on tablets do. */
  const tap = useRef({ fingers: 0, since: 0, moved: false });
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
  const point = (e: PE) => {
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
        })
        .catch((e) => {
          if (active) d.warn(e);
        });
    });
    return () => {
      active = false;
      cancelAnimationFrame(id);
    };
  }, [p, doc, preview, patch, resolution]);
  const cache = useRef<{ layer: Layer; source: HTMLImageElement } | undefined>(undefined);
  useEffect(() => {
    const l = d.selected;
    if (l?.src)
      void imageFor(l.src)
        .then((source) => {
          if (l === d.selected) cache.current = { layer: l, source };
        })
        .catch(d.warn);
  }, [d.selected]);

  function cancel() {
    gesture.current = undefined;
    setPreview(undefined);
    setMarquee(undefined);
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
    if (d.area && item.rotation) return d.tell('Rasterize the rotated layer or clear the marquee first.');
    const current = cache.current;
    if (item.src && current?.layer.src !== item.src)
      return d.tell('The image is still loading. Try the stroke again.');
    const image = item.src ? current?.source : null;
    const startInLayer = local(item, start);
    if (startInLayer.x < 0 || startInLayer.y < 0 || startInLayer.x > item.width || startInLayer.y > item.height)
      return d.tell('Start inside this layer or add a new pixel layer.');
    const buf = surface(image?.naturalWidth ?? item.width, image?.naturalHeight ?? item.height);
    if (image) buf.getContext('2d')!.drawImage(image, 0, 0);
    const map = (at: Point) => {
      const a = local(item, at);
      return { x: (a.x * buf.width) / item.width, y: (a.y * buf.height) / item.height };
    };
    const selection = d.area && box(map(d.area), map({ x: d.area.x + d.area.width, y: d.area.y + d.area.height }));
    const origin = map(start);
    if (tool === 'clone' && (e.altKey || !d.clone)) {
      d.clone = origin;
      d.tell('Clone source set. Paint the destination.');
      return;
    }
    const compose = (l: Layer) => (existing ? p.layers.map((v) => (v === item ? l : v)) : [...p.layers, l]);
    const finish = () => d.layersTo(hint[tool], compose({ ...item, src: buf.toDataURL() }), [item.id]);
    if (tool === 'bucket') {
      if (floodFill(buf, origin, d.color, d.tolerance, selection)) finish();
      return;
    }
    const pressure = (ev: PE) => (ev.pointerType === 'pen' ? ev.pressure || 0.1 : 1);
    const stroke = beginStroke(
      buf,
      {
        tool: tool as 'clone' | 'eraser' | 'brush',
        color: d.color,
        opacity: d.opacity,
        size: (d.size * buf.width) / item.width,
        hardness: d.hardness,
        selection,
        cloneSource: d.clone,
      },
      origin,
      pressure(e)
    );
    const show = () => setPreview({ layers: compose(item), live: { id: item.id, canvas: buf } });
    show();
    gesture.current = {
      move(at, ev) {
        stroke.move(map(at), pressure(ev));
        show();
      },
      end() {
        stroke.end();
        finish();
      },
    };
  }
  function begin(e: PE<HTMLDivElement>) {
    if (d.busy || d.panel || e.button === 2) return;
    e.currentTarget.focus({ preventScroll: true });
    e.currentTarget.setPointerCapture(e.pointerId);
    const pointer = { x: e.clientX, y: e.clientY };
    pointers.current.set(e.pointerId, pointer);
    if (e.pointerType === 'touch') {
      if (pointers.current.size === 1) tap.current = { fingers: 1, since: e.timeStamp, moved: false };
      else tap.current.fingers = Math.max(tap.current.fingers, pointers.current.size);
    }
    if (pointers.current.size > 1) {
      cancel();
      return;
    }
    const a = point(e),
      tool = d.tool;
    const target = (e.target as HTMLElement).dataset;
    const current = d.selected;
    if (space.current || e.button === 1 || tool === 'hand') {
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
    if (tool === 'dropper') {
      const c = pixels.current!;
      d.setFill(sampleColor(c, { x: (a.x * c.width) / p.width, y: (a.y * c.height) / p.height }));
      return;
    }
    if (tool === 'selection' || tool === 'crop') {
      const range = (b: Point) => box(clip(a, p), clip(b, p));
      gesture.current = {
        move(b) {
          setMarquee(range(b));
        },
        end(b) {
          const r = range(b);
          if (r.width < 1 || r.height < 1) {
            d.area = undefined;
            d.refresh();
            return;
          }
          if (tool === 'crop') {
            d.update('Crop page', {
              ...p,
              width: Math.round(r.width),
              height: Math.round(r.height),
              layers: p.layers.map((l) => ({ ...l, x: l.x - r.x, y: l.y - r.y })),
            });
            d.fitView();
            d.setTool('move');
            d.area = undefined;
          } else {
            d.area = r;
            d.refresh();
          }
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

  function move(e: PE) {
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
  const region = marquee ?? d.area;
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
      onPointerDown={(e) => {
        try {
          begin(e);
        } catch (err) {
          cancel();
          d.warn(err);
        }
      }}
      onPointerMove={(e) => {
        try {
          move(e);
        } catch (err) {
          cancel();
          d.warn(err);
        }
      }}
      onPointerUp={(e) => {
        pointers.current.delete(e.pointerId);
        const { fingers, since, moved } = tap.current;
        if (!pointers.current.size && fingers > 1) {
          tap.current.fingers = 0;
          if (!moved && fingers < 4 && e.timeStamp - since < 350) {
            const redo = fingers === 3;
            if (redo ? d.core.redoLabel : d.core.undoLabel) d.undo(redo);
          }
        }
        try {
          gesture.current?.end(point(e), e);
        } catch (err) {
          d.warn(err);
        } finally {
          cancel();
        }
      }}
      onPointerCancel={(e) => {
        pointers.current.delete(e.pointerId);
        cancel();
      }}
      onDoubleClick={() => {
        if (d.tool === 'move' && d.selected?.kind === 'text' && d.canEdit) d.show('Edit text');
      }}
      onContextMenu={(e) => {
        e.preventDefault();
        d.show('Commands');
      }}
    >
      <div className="ps-sheet" style={{ left: ox, top: oy, width, height }}>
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
        {region && (
          <div
            className="ps-marquee"
            style={{
              left: region.x * scale,
              top: region.y * scale,
              width: region.width * scale,
              height: region.height * scale,
            }}
          />
        )}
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
