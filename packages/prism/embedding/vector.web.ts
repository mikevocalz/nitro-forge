import { layer, page, type Layer, type Node, type Page, type Point, type Project } from './model.ts';
import { pageLayers, textFlow } from './layout.web.ts';

function mapNodes(nodes: Node[], transform: (p: Point) => Point): Node[] {
  return nodes.map((node) => ({
    ...transform(node),
    ...(node.in && { in: transform(node.in) }),
    ...(node.out && { out: transform(node.out) }),
    ...(node.move && { move: true }),
    ...(node.close && { close: true }),
  }));
}

export function scaleNodes(nodes: Node[], sx: number, sy: number) {
  return mapNodes(nodes, (p) => ({ x: p.x * sx, y: p.y * sy }));
}

export function resizeLayer(item: Layer, width: number, height: number): Layer {
  return {
    ...item,
    width,
    height,
    ...(item.nodes && { nodes: scaleNodes(item.nodes, width / (item.width || 1), height / (item.height || 1)) }),
  };
}

// A tool can convert a primitive to its node representation without a raster round trip.
export function pathNodes(item: Layer): Node[] {
  const { width: w, height: h } = item;
  if (item.kind === 'path') return item.nodes ?? [];
  if (item.kind === 'line')
    return [
      { x: 0, y: 0 },
      { x: w, y: h },
    ];
  if (item.kind === 'star' || item.kind === 'polygon') {
    const star = item.kind === 'star';
    const count = Math.min(1000, Math.max(3, Math.round(item.sides ?? (star ? 5 : 6)))) * (star ? 2 : 1);
    return Array.from({ length: count }, (_, i) => {
      const a = (2 * Math.PI * i) / count,
        r = star && i % 2 ? 0.45 : 1;
      return { x: (w / 2) * (1 + Math.sin(a) * r), y: (h / 2) * (1 - Math.cos(a) * r), close: i === count - 1 };
    });
  }
  const k = (4 * (Math.SQRT2 - 1)) / 3;
  if (item.kind === 'ellipse') {
    const x = w / 2,
      y = h / 2;
    return [
      { x, y: 0, in: { x: x * (1 - k), y: 0 }, out: { x: x * (1 + k), y: 0 } },
      { x: w, y, in: { x: w, y: y * (1 - k) }, out: { x: w, y: y * (1 + k) } },
      { x, y: h, in: { x: x * (1 + k), y: h }, out: { x: x * (1 - k), y: h } },
      { x: 0, y, in: { x: 0, y: y * (1 + k) }, out: { x: 0, y: y * (1 - k) }, close: true },
    ];
  }
  const r = Math.min(item.radius ?? 0, w / 2, h / 2);
  if (r <= 0)
    return [
      { x: 0, y: 0 },
      { x: w, y: 0 },
      { x: w, y: h },
      { x: 0, y: h, close: true },
    ];
  const d = r * (1 - k);
  return [
    { x: r, y: 0, in: { x: d, y: 0 } },
    { x: w - r, y: 0, out: { x: w - d, y: 0 } },
    { x: w, y: r, in: { x: w, y: d } },
    { x: w, y: h - r, out: { x: w, y: h - d } },
    { x: w - r, y: h, in: { x: w - d, y: h } },
    { x: r, y: h, out: { x: d, y: h } },
    { x: 0, y: h - r, in: { x: 0, y: h - d } },
    { x: 0, y: r, out: { x: 0, y: d }, close: true },
  ];
}

export function walk(
  nodes: Node[],
  move: (node: Node) => void,
  edge: (a: Node, b: Node) => void,
  close: () => void
) {
  let first: Node | undefined, prev: Node | undefined;
  for (const node of nodes) {
    if (!prev || node.move) {
      first = node;
      move(node);
    } else edge(prev, node);
    prev = node;
    if (node.close && first) {
      if (node.out || first.in) edge(node, first);
      close();
      prev = undefined;
    }
  }
}

export function pathData(item: Layer): string {
  const xy = (p: Point) => p.x + ' ' + p.y;
  let result = '';
  walk(
    pathNodes(item),
    (n) => {
      result += 'M' + xy(n);
    },
    (a, b) => {
      result += a.out || b.in ? 'C' + xy(a.out ?? a) + ' ' + xy(b.in ?? b) + ' ' + xy(b) : 'L' + xy(b);
    },
    () => {
      result += 'Z';
    }
  );
  return result;
}

// Include the actual extrema of each cubic in the frame. A distant control
// point should not push the selection box away from the visible outline.
function extrema(a: number, b: number, c: number, d: number, include: (v: number) => void) {
  const A = d - 3 * c + 3 * b - a,
    B = 2 * (c - 2 * b + a),
    C = b - a;
  const root = Math.sqrt(B * B - 4 * A * C);
  for (const t of Math.abs(A) < 1e-10 ? [-C / B] : [(-B - root) / (2 * A), (-B + root) / (2 * A)]) {
    if (t > 0 && t < 1) {
      const s = 1 - t;
      include(s ** 3 * a + 3 * s * s * t * b + 3 * s * t * t * c + t ** 3 * d);
    }
  }
}

function nodeFrame(nodes: Node[]) {
  if (!nodes.length) throw new Error('A path needs at least one point.');
  let x = Infinity,
    y = Infinity,
    right = -Infinity,
    bottom = -Infinity;
  const includeX = (v: number) => {
    x = Math.min(x, v);
    right = Math.max(right, v);
  };
  const includeY = (v: number) => {
    y = Math.min(y, v);
    bottom = Math.max(bottom, v);
  };
  const include = (p: Point) => {
    includeX(p.x);
    includeY(p.y);
  };
  walk(
    nodes,
    include,
    (a, b) => {
      include(b);
      if (a.out || b.in) {
        extrema(a.x, a.out?.x ?? a.x, b.in?.x ?? b.x, b.x, includeX);
        extrema(a.y, a.out?.y ?? a.y, b.in?.y ?? b.y, b.y, includeY);
      }
    },
    () => {}
  );
  return {
    x,
    y,
    width: right - x || 1,
    height: bottom - y || 1,
    nodes: mapNodes(nodes, (p) => ({ x: p.x - x, y: p.y - y })),
  };
}

export function pathLayer(nodes: Node[], attrs: Partial<Layer> = {}): Layer {
  return layer('path', { ...attrs, kind: 'path', ...nodeFrame(nodes) });
}

/** Refit an edited outline and keep every point in place on the page.
 * Rotation and flips act around the layer centre, so move that centre by
 * the rotated and flipped change in the local midpoint. */
export function normalizePath(item: Layer): Layer {
  if (item.kind !== 'path' || !item.nodes?.length) return item;
  const frame = nodeFrame(item.nodes);
  const dx = (frame.x + (frame.width - item.width) / 2) * (item.flipX ? -1 : 1);
  const dy = (frame.y + (frame.height - item.height) / 2) * (item.flipY ? -1 : 1);
  const angle = (item.rotation * Math.PI) / 180;
  const cos = Math.cos(angle),
    sin = Math.sin(angle);
  return {
    ...item,
    ...frame,
    x: item.x + (item.width - frame.width) / 2 + dx * cos - dy * sin,
    y: item.y + (item.height - frame.height) / 2 + dx * sin + dy * cos,
  };
}

// Convert SVG endpoint arcs to cubic segments no wider than a quarter turn.
function arc(
  start: Point,
  end: Point,
  width: number,
  height: number,
  rotation: number,
  large: boolean,
  sweep: boolean,
  add: (c1: Point, c2: Point, to: Point) => void
) {
  const radians = (rotation * Math.PI) / 180;
  const c = Math.cos(radians),
    s = Math.sin(radians);
  const dx = (start.x - end.x) / 2,
    dy = (start.y - end.y) / 2;
  const x = dx * c + dy * s,
    y = -dx * s + dy * c;
  const scale = Math.max(1, Math.hypot(x / width, y / height));
  const rx = Math.abs(width) * scale,
    ry = Math.abs(height) * scale;
  const u = x / rx,
    v = y / ry;
  const k = (large === sweep ? -1 : 1) * Math.sqrt(Math.max(0, 1 / (u * u + v * v) - 1));
  const cx = k * v,
    cy = -k * u;
  const from = Math.atan2(v - cy, u - cx);
  let delta = Math.atan2(-v - cy, -u - cx) - from;
  if (sweep && delta < 0) delta += 2 * Math.PI;
  if (!sweep && delta > 0) delta -= 2 * Math.PI;
  const steps = Math.ceil(Math.abs(delta) / (Math.PI / 2));
  const step = delta / steps,
    handle = (4 / 3) * Math.tan(step / 4);
  function at(angle: number, tangent: number) {
    const px = rx * (cx + Math.cos(angle) - tangent * Math.sin(angle));
    const py = ry * (cy + Math.sin(angle) + tangent * Math.cos(angle));
    return { x: start.x - dx + px * c - py * s, y: start.y - dy + px * s + py * c };
  }
  for (let i = 0; i < steps; i++) {
    const a = from + i * step,
      b = a + step;
    add(at(a, handle), at(b, -handle), i === steps - 1 ? end : at(b, 0));
  }
}

// SVG's shorthand commands inherit the preceding operation and, for smooth
// curves, one reflected handle. Normalize them once for the node tool.
export function parsePath(data: string): Node[] {
  const number = /[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?/y;
  const nodes: Node[] = [];
  let i = 0,
    first = 0,
    cmd = '',
    previous = '',
    cursor = { x: 0, y: 0 },
    start = cursor,
    control = cursor;
  const bad = () => new Error('Invalid SVG path at character ' + i + '.');
  const skip = () => {
    while (i < data.length && /[\s,]/.test(data[i]!)) i++;
  };
  function read(flag = false) {
    skip();
    if (flag && (data[i] === '0' || data[i] === '1')) return Number(data[i++]);
    number.lastIndex = i;
    const n = Number(number.exec(data)?.[0]);
    if (!Number.isFinite(n) || flag) throw bad();
    i = number.lastIndex;
    return n;
  }
  function append(p: Point, move = false) {
    if (nodes.length >= 100000) throw new Error('SVG path exceeds 100,000 points.');
    nodes.push(move ? { ...p, move: true } : { ...p });
    cursor = p;
    if (move) {
      start = p;
      first = nodes.length - 1;
    }
  }
  function cubic(c1: Point, c2: Point, to: Point) {
    nodes[nodes.length - 1]!.out = c1;
    append(to);
    nodes[nodes.length - 1]!.in = c2;
    control = c2;
  }
  while (i < data.length) {
    skip();
    if (i >= data.length) break;
    if (/[a-z]/i.test(data[i]!)) cmd = data[i++]!;
    const op = cmd.toUpperCase();
    if (!cmd || (!nodes.length && op !== 'M')) throw bad();
    const origin = cmd === op ? { x: 0, y: 0 } : cursor;
    const point = () => ({ x: read() + origin.x, y: read() + origin.y });
    const reflect = () => ({ x: 2 * cursor.x - control.x, y: 2 * cursor.y - control.y });
    if (previous === 'Z' && op !== 'M' && op !== 'Z') append(cursor, true);
    switch (op) {
      case 'M':
        append(point(), true);
        cmd = cmd === 'M' ? 'L' : 'l';
        break;
      case 'L':
        append(point());
        break;
      case 'H':
        append({ x: read() + origin.x, y: cursor.y });
        break;
      case 'V':
        append({ x: cursor.x, y: read() + origin.y });
        break;
      case 'C':
        cubic(point(), point(), point());
        break;
      case 'S':
        cubic(previous === 'C' || previous === 'S' ? reflect() : cursor, point(), point());
        break;
      case 'Q':
      case 'T': {
        const q = op === 'Q' ? point() : previous === 'Q' || previous === 'T' ? reflect() : cursor;
        const to = point();
        const handle = (p: Point) => ({ x: (p.x + 2 * q.x) / 3, y: (p.y + 2 * q.y) / 3 });
        cubic(handle(cursor), handle(to), to);
        control = q;
        break;
      }
      case 'A': {
        const rx = read(),
          ry = read(),
          rotation = read(),
          large = !!read(true),
          sweep = !!read(true);
        const to = point();
        if (!rx || !ry) append(to);
        else if (cursor.x !== to.x || cursor.y !== to.y) arc(cursor, to, rx, ry, rotation, large, sweep, cubic);
        break;
      }
      case 'Z': {
        // A final cubic to the start is the closing segment. Give its handle to
        // the first point so dragging that point also moves the closing curve.
        const end = nodes[nodes.length - 1]!;
        if (nodes.length > first + 2 && end.x === start.x && end.y === start.y) {
          if (end.in) nodes[first]!.in = end.in;
          nodes.pop();
        }
        nodes[nodes.length - 1]!.close = true;
        cursor = start;
        cmd = '';
        break;
      }
      default:
        throw bad();
    }
    previous = op;
  }
  return nodes;
}

export function gradientLine(item: Layer): [Point, Point] {
  const a = ((item.gradient?.angle ?? 0) * Math.PI) / 180;
  const dx = Math.cos(a),
    dy = Math.sin(a);
  const span = Math.abs(dx * item.width) + Math.abs(dy * item.height);
  const at = (t: number) => ({ x: item.width / 2 + dx * span * t, y: item.height / 2 + dy * span * t });
  return [at(-0.5), at(0.5)];
}

function xml(text: string) {
  return text
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '')
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

const embedded = /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/]+=*$/i;

/** Export stand-alone artwork. Keep type as text, images embedded and paths editable. */
export function exportSvg(project: Project, current: Page): string {
  const { width, height, background } = current;
  const layers = pageLayers(project, current);
  const frames = layers.some((l) => l.kind === 'text') ? textFlow(project, current) : undefined;
  const defs: string[] = [];
  const artwork = layers
    .map((l, index) => {
      if (!l.visible || l.opacity === 0) return '';
      const w = l.width,
        h = l.height;
      const transform = `translate(${l.x + w / 2} ${l.y + h / 2}) rotate(${l.rotation}) scale(${l.flipX ? -1 : 1} ${l.flipY ? -1 : 1}) translate(${-w / 2} ${-h / 2})`;
      const blend = l.blend === 'source-over' ? '' : ` style="mix-blend-mode:${xml(l.blend)}"`;
      let fill = xml(l.fill);
      if (l.gradient && fill !== 'none') {
        const [a, b] = gradientLine(l);
        defs.push(
          `<linearGradient id="paint${index}" gradientUnits="userSpaceOnUse" x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}"><stop stop-color="${fill}"/><stop offset="1" stop-color="${xml(l.gradient.end)}"/></linearGradient>`
        );
        fill = `url(#paint${index})`;
      }
      const filters = [
        l.brightness !== undefined && `brightness(${l.brightness}%)`,
        l.contrast !== undefined && `contrast(${l.contrast}%)`,
        l.saturation !== undefined && `saturate(${l.saturation}%)`,
        l.grayscale && 'grayscale(1)',
        l.invert && 'invert(1)',
        l.blur && `blur(${l.blur}px)`,
      ]
        .filter(Boolean)
        .join(' ');
      const props = `aria-label="${xml(l.name)}" opacity="${l.opacity}" transform="${transform}"${blend}${filters ? ' filter="' + filters + '"' : ''}`;
      const paint = `fill="${fill}" fill-rule="${l.fillRule ?? 'nonzero'}" stroke="${xml(l.stroke)}" stroke-width="${l.strokeWidth}" stroke-linecap="round" stroke-linejoin="round"`;
      if (l.kind === 'image') {
        if (!l.src) return '';
        if (!embedded.test(l.src)) throw new Error('An image is missing its embedded data.');
        return `<image ${props} width="${w}" height="${h}" href="${l.src}" preserveAspectRatio="none"/>`;
      }
      if (l.kind === 'text') {
        const lines = frames?.get(l.id)?.lines ?? [];
        const font = `font-family="${xml(l.fontFamily ?? 'Arial')}" font-size="${l.fontSize ?? 24}" font-weight="${l.fontWeight ?? 400}" font-style="${l.italic ? 'italic' : 'normal'}" letter-spacing="${l.letterSpacing ?? 0}" text-decoration="${l.underline ? 'underline' : 'none'}"`;
        const text = lines.map((line) => `<tspan x="${line.x}" y="${line.y}">${xml(line.text)}</tspan>`).join('');
        return `<text ${props} ${paint} ${font} xml:space="preserve">${text}</text>`;
      }
      if (l.kind === 'rect') return `<rect ${props} ${paint} width="${w}" height="${h}" rx="${l.radius ?? 0}"/>`;
      if (l.kind === 'ellipse')
        return `<ellipse ${props} ${paint} cx="${w / 2}" cy="${h / 2}" rx="${w / 2}" ry="${h / 2}"/>`;
      return `<path ${props} ${paint} d="${pathData(l)}"/>`;
    })
    .join('\n');
  const paper =
    background === 'none'
      ? ''
      : `<rect data-prism-paper="true" width="${width}" height="${height}" fill="${xml(background)}"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><title>${xml(current.name)}</title><defs>${defs.join('')}</defs>${paper}${artwork}</svg>`;
}

function num(value: string | null, fallback = 0) {
  const result = parseFloat(value ?? '');
  return Number.isFinite(result) ? result : fallback;
}

// Absolute SVG length units use the same 96 px per inch as Prism's pages.
function lengthPx(value: string | null, fallback: number) {
  const unit = value?.trim().toLowerCase().slice(-2);
  const factor =
    unit === 'in'
      ? 96
      : unit === 'cm'
        ? 96 / 2.54
        : unit === 'mm'
          ? 96 / 25.4
          : unit === 'pt'
            ? 96 / 72
            : unit === 'pc'
              ? 16
              : 1;
  return num(value, fallback) * factor;
}

function attr(node: Element, key: string, fallback = 0) {
  return lengthPx(node.getAttribute(key), fallback);
}

function property(node: Element, key: string, fallback: string): string {
  const style = (node as SVGElement).style?.getPropertyValue(key);
  return style || node.getAttribute(key) || fallback;
}

function matrixOf(node: Element) {
  const t = (node as SVGGraphicsElement).transform?.baseVal?.consolidate()?.matrix;
  if (!t && node.getAttribute('transform')?.trim()) throw new Error('Prism could not read an SVG transform.');
  return t ? new DOMMatrix([t.a, t.b, t.c, t.d, t.e, t.f]) : new DOMMatrix();
}

function transformLayer(item: Layer, matrix: DOMMatrix) {
  const { a, b, c, d } = matrix;
  const w = Math.hypot(a, b),
    h = Math.hypot(c, d);
  if (!w || !h) return;
  const apply = (p: Point) => matrix.transformPoint({ x: p.x + item.x, y: p.y + item.y });
  const textOrImage = item.kind === 'image' || item.kind === 'text';
  if (item.kind === 'path' || (!textOrImage && Math.abs(a * c + b * d) > 1e-6)) {
    const nodes = mapNodes(pathNodes(item), (p) => {
      const pt = apply(p);
      return { x: pt.x, y: pt.y };
    });
    if (item.gradient) {
      const angle = (item.gradient.angle * Math.PI) / 180;
      item.gradient.angle =
        (Math.atan2(b * Math.cos(angle) + d * Math.sin(angle), a * Math.cos(angle) + c * Math.sin(angle)) * 180) /
        Math.PI;
    }
    return pathLayer(nodes, item);
  }
  const mid = apply({ x: item.width / 2, y: item.height / 2 });
  item.width *= w;
  item.height *= h;
  item.x = mid.x - item.width / 2;
  item.y = mid.y - item.height / 2;
  item.rotation = (Math.atan2(b, a) * 180) / Math.PI;
  if (a * d - b * c < 0) item.flipY = true;
  if (item.fontSize) item.fontSize *= h;
  if (item.radius) item.radius *= Math.min(w, h);
  return item;
}

function geometry(node: Element, ctx: CanvasRenderingContext2D): Layer | undefined {
  const x = attr(node, 'x'),
    y = attr(node, 'y'),
    width = attr(node, 'width'),
    height = attr(node, 'height');
  switch (node.localName) {
    case 'rect':
      return layer('rect', { x, y, width, height, radius: attr(node, 'rx', attr(node, 'ry')) });
    case 'ellipse':
    case 'circle': {
      const rx = attr(node, 'rx', attr(node, 'r')),
        ry = attr(node, 'ry', attr(node, 'r'));
      return layer('ellipse', {
        x: attr(node, 'cx') - rx,
        y: attr(node, 'cy') - ry,
        width: 2 * rx,
        height: 2 * ry,
      });
    }
    case 'line':
      return pathLayer([
        { x: attr(node, 'x1'), y: attr(node, 'y1') },
        { x: attr(node, 'x2'), y: attr(node, 'y2') },
      ]);
    case 'polygon':
    case 'polyline':
    case 'path': {
      const d =
        node.localName === 'path'
          ? node.getAttribute('d')
          : 'M' + (node.getAttribute('points') ?? '') + (node.localName === 'polygon' ? 'Z' : '');
      if (!d?.trim()) return;
      return pathLayer(parsePath(d));
    }
    case 'image': {
      const src = node.getAttribute('href') ?? node.getAttribute('xlink:href') ?? '';
      if (!embedded.test(src)) throw new Error('Embed PNG, JPEG or WebP images before importing this SVG.');
      return layer('image', { x, y, width, height, src });
    }
    case 'text': {
      const spans = [...node.children].filter((span) => span.localName === 'tspan');
      const first = spans[0];
      const text = first ? spans.map((span) => span.textContent ?? '').join('\n') : (node.textContent ?? '');
      if (!text) return;
      const fontSize = num(property(node, 'font-size', '16'), 16);
      const fontFamily =
        property(node, 'font-family', 'Arial')
          .replace(/[^a-zA-Z0-9 ,\-]/g, '')
          .trim() || 'Arial';
      const weight = property(node, 'font-weight', '400');
      const fontWeight = weight === 'bold' ? 700 : num(weight, 400);
      const italic = property(node, 'font-style', '') === 'italic';
      const underline = property(node, 'text-decoration', '') === 'underline';
      const letterSpacing = num(property(node, 'letter-spacing', '0'));
      const x0 = first ? attr(first, 'x', x) : x,
        y0 = first ? attr(first, 'y', y) : y;
      const lineHeight = spans[1] && attr(spans[1], 'y') > y0 ? (attr(spans[1], 'y') - y0) / fontSize : 1.2;
      ctx.font = (italic ? 'italic ' : '') + fontWeight + ' ' + fontSize + 'px ' + fontFamily;
      const lines = text.split('\n');
      const textWidth = lines.reduce(
        (max, line) => Math.max(max, ctx.measureText(line).width + line.length * letterSpacing),
        1
      );
      const metrics = ctx.measureText('Mg');
      const ascent = metrics.actualBoundingBoxAscent || fontSize * 0.8;
      const descent = metrics.actualBoundingBoxDescent || fontSize * 0.2;
      const baseline = ascent + Math.max(0, (fontSize - ascent - descent) / 2);
      const anchor = property(node, 'text-anchor', 'start');
      const dx = anchor === 'middle' ? textWidth / 2 : anchor === 'end' ? textWidth : 0;
      return layer('text', {
        text,
        x: x0 - dx,
        y: y0 - baseline,
        width: Math.ceil(textWidth) + 1,
        height: Math.ceil(lines.length * fontSize * lineHeight),
        fontFamily,
        fontSize,
        fontWeight,
        italic,
        underline,
        letterSpacing,
        lineHeight,
      });
    }
  }
}

/** Parse in an inert XML document. Never inject source markup, load resources,
 * or carry arbitrary attributes, styles or links into the project. */
export function importSvg(source: string): Page {
  if (source.length > 32 * 1024 * 1024 || /<!ENTITY/i.test(source))
    throw new Error('Unsupported or oversized SVG.');
  // Some vector snippets omit xmlns. Give these bare elements SVG geometry APIs.
  const data = source.replace(/<svg(?=[\s>])([^>]*)>/, (opening: string, attributes: string) =>
    /\sxmlns\s*=/.test(attributes) ? opening : '<svg xmlns="http://www.w3.org/2000/svg"' + attributes + '>'
  );
  const doc = new DOMParser().parseFromString(data, 'image/svg+xml');
  const root = doc.documentElement;
  if (root.localName !== 'svg' || doc.querySelector('parsererror')) throw new Error('Select a valid SVG file.');
  const [vx = 0, vy = 0, vw, vh] = (root.getAttribute('viewBox') ?? '')
    .trim()
    .split(/[\s,]+/)
    .map(Number);
  const dimension = (axis: string, fallback: number) => {
    const raw = root.getAttribute(axis);
    return Math.round(raw?.includes('%') ? fallback : lengthPx(raw, fallback));
  };
  const width = dimension('width', vw || 300),
    height = dimension('height', vh || 150);
  if (!(width > 0 && height > 0 && width <= 16384 && height <= 16384 && width * height <= 33554432))
    throw new Error('SVG dimensions must fit 32 megapixels and 16,384 pixels per side.');
  const current = page({
    width,
    height,
    background: 'none',
    name: root.querySelector('title')?.textContent || 'Artwork',
    margin: Math.round(Math.min(width, height) * 0.05),
    bleed: 0,
  });
  const ctx = document.createElement('canvas').getContext('2d')!;
  function color(value: string): string {
    if (value === 'none' || value === 'transparent') return 'none';
    ctx.fillStyle = '#000000';
    ctx.fillStyle = value;
    const paint = ctx.fillStyle;
    const rgb = paint.match(/^rgba?\((\d+),\s*(\d+),\s*(\d+)/);
    if (rgb)
      return (
        '#' +
        rgb
          .slice(1)
          .map((v) => Number(v).toString(16).padStart(2, '0'))
          .join('')
      );
    return /^#[0-9a-f]{6}$/i.test(paint) ? paint : '#000000';
  }
  let visited = 0,
    points = 0;
  function visit(node: Element, parent: DOMMatrix, inherited: Partial<Layer>, depth: number) {
    if (depth > 64 || ++visited > 20000) throw new Error('SVG contains too many nested elements.');
    if (
      ['defs', 'symbol', 'metadata', 'title', 'desc', 'style', 'script', 'foreignObject'].includes(node.localName)
    )
      return;
    if (property(node, 'display', '') === 'none' || property(node, 'visibility', '') === 'hidden') return;
    const matrix = parent.multiply(matrixOf(node));
    const fill = property(node, 'fill', inherited.fill ?? '#000000');
    const stroke = property(node, 'stroke', inherited.stroke ?? 'none');
    const strokeWidth = num(property(node, 'stroke-width', ''), inherited.strokeWidth ?? 1);
    const fillRule =
      property(node, 'fill-rule', inherited.fillRule ?? 'nonzero') === 'evenodd' ? 'evenodd' : 'nonzero';
    const opacity = (inherited.opacity ?? 1) * num(property(node, 'opacity', '1'), 1);
    if (['svg', 'g', 'a', 'switch'].includes(node.localName)) {
      for (const child of node.children)
        visit(child, matrix, { fill, stroke, strokeWidth, fillRule, opacity }, depth + 1);
      return;
    }
    if (node.localName === 'rect' && node.getAttribute('data-prism-paper') === 'true') {
      current.background = color(fill);
      return;
    }
    const item = geometry(node, ctx);
    if (!item) return;
    points += item.nodes?.length ?? 0;
    if (current.layers.length >= 2000 || points > 100000)
      throw new Error('Simplify this SVG before importing it.');
    const gradientId = /^url\(["']?#([^"')]+)["']?\)/.exec(fill)?.[1];
    const gradient = gradientId && doc.getElementById(gradientId);
    item.fill = color(fill);
    if (gradient && gradient.localName === 'linearGradient') {
      const stops = gradient.querySelectorAll('stop');
      if (stops.length) {
        const x1 = attr(gradient, 'x1'),
          y1 = attr(gradient, 'y1');
        const dx = attr(gradient, 'x2', 1) - x1,
          dy = attr(gradient, 'y2') - y1;
        const angle = (Math.atan2(dy, dx) * 180) / Math.PI;
        item.fill = color(property(stops[0]!, 'stop-color', 'black'));
        const end = color(property(stops[stops.length - 1]!, 'stop-color', 'black'));
        if (end !== 'none') item.gradient = { angle, end };
      }
    }
    item.fillRule = fillRule;
    item.opacity = Math.max(
      0,
      Math.min(1, opacity * num(property(node, fill === 'none' ? 'stroke-opacity' : 'fill-opacity', '1'), 1))
    );
    item.stroke = color(stroke);
    item.strokeWidth = strokeWidth * Math.sqrt(Math.abs(matrix.a * matrix.d - matrix.b * matrix.c));
    item.name = node.getAttribute('aria-label') || node.id || item.name;
    const blend = property(node, 'mix-blend-mode', '');
    if (
      [
        'multiply',
        'screen',
        'overlay',
        'darken',
        'lighten',
        'color-dodge',
        'color-burn',
        'hard-light',
        'soft-light',
        'difference',
        'exclusion',
        'hue',
        'saturation',
        'color',
        'luminosity',
      ].includes(blend)
    )
      item.blend = blend as GlobalCompositeOperation;
    // Read only numeric filter values, never URLs or raw CSS expressions.
    const filters = property(node, 'filter', '');
    for (const [, key, value, unit] of filters.matchAll(
      /(brightness|contrast|saturate|blur|grayscale|invert)\(([\d.]+)(%|px)?\)/g
    )) {
      const n = num(value ?? null);
      if (key === 'brightness' || key === 'contrast' || key === 'saturate')
        item[key === 'saturate' ? 'saturation' : key] = n * (unit === '%' ? 1 : 100);
      else if (key === 'blur') item.blur = n;
      else if (key === 'grayscale' || key === 'invert') item[key] = n > 0;
    }
    const placed = transformLayer(item, matrix);
    if (placed && placed.width > 0 && placed.height > 0) current.layers.push(placed);
  }
  let base = new DOMMatrix();
  if (vw && vh) {
    let sx = width / vw,
      sy = height / vh;
    if (root.getAttribute('preserveAspectRatio') !== 'none') sx = sy = Math.min(sx, sy);
    base = base
      .translate((width - vw * sx) / 2, (height - vh * sy) / 2)
      .scale(sx, sy)
      .translate(-vx, -vy);
  }
  visit(root, base, {}, 0);
  if (!current.layers.length && current.background === 'none')
    throw new Error('No supported artwork found. Expand linked symbols into paths and try again.');
  return current;
}

export type Geometry = 'Add' | 'Subtract' | 'Intersect' | 'Exclude';

/** The outline as it sits on the page, with rotation and flips applied. */
function placedPath(item: Layer) {
  const turn = (item.rotation * Math.PI) / 180;
  const cos = Math.cos(turn),
    sin = Math.sin(turn);
  const nodes = mapNodes(pathNodes(item), ({ x, y }) => {
    const dx = (x - item.width / 2) * (item.flipX ? -1 : 1),
      dy = (y - item.height / 2) * (item.flipY ? -1 : 1);
    return { x: item.x + item.width / 2 + dx * cos - dy * sin, y: item.y + item.height / 2 + dx * sin + dy * cos };
  });
  // Geometry works on areas, so an open curve counts as closed, as its fill does.
  return pathData({ ...item, kind: 'path', nodes: nodes.map((n, i) => (!nodes[i + 1] || nodes[i + 1]!.move ? { ...n, close: true } : n)) });
}

export const canCombine = (l: Layer) => !l.locked && !['text', 'image', 'adjust', 'line'].includes(l.kind);

/** Geometry results end on their first point. Drop that repeat and close the curve, so outlines have no gap. */
function closeLoops(nodes: Node[]): Node[] {
  const loops: Node[][] = [];
  for (const n of nodes) n.move || !loops.length ? loops.push([n]) : loops.at(-1)!.push(n);
  return loops.flatMap((loop) => {
    const first = loop[0]!,
      last = loop.at(-1)!;
    if (loop.length < 3 || Math.hypot(first.x - last.x, first.y - last.y) > 0.01) return loop;
    const open = loop.slice(0, -1);
    open[0] = { ...first, ...(last.in && { in: last.in }) };
    open[open.length - 1] = { ...open.at(-1)!, close: true };
    return open;
  });
}

/** Joins shapes, given back to front. The result keeps the look of the backmost one. */
export async function combineShapes(items: Layer[], operation: Geometry): Promise<Layer> {
  if (items.length < 2 || !items.every(canCombine)) throw new Error('Select two or more unlocked shapes or curves.');
  const { PathBoolean, PathBooleanOperation, FillRule, pathFromPathData, pathToPathData } = await import('path-bool');
  const kind = { Add: 'Union', Subtract: 'Difference', Intersect: 'Intersection', Exclude: 'Exclusion' } as const;
  const shapes = items.map((l) => ({
    path: pathFromPathData(placedPath(l)),
    fillRule: l.fillRule === 'evenodd' ? FillRule.EvenOdd : FillRule.NonZero,
  }));
  const paths = new PathBoolean(shapes).get(PathBooleanOperation[kind[operation]]);
  const data = paths.map((path) => pathToPathData(path)).join(' ');
  const nodes = data.trim() ? closeLoops(parsePath(data)) : [];
  if (nodes.length < 2) throw new Error('These shapes leave nothing to keep. Move them so they overlap, then try again.');
  const { id, x, y, width, height, rotation, flipX, flipY, radius, sides, nodes: _nodes, fillRule, ...look } = items[0]!;
  return pathLayer(nodes, { ...look, name: operation === 'Add' ? 'Combined shape' : look.name, fillRule: 'evenodd' });
}
