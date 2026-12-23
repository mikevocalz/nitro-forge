import { uid, type Project, type Page, type Layer } from './model.ts';

export interface TextLine {
  text: string;
  x: number;
  y: number; // local alphabetic baseline
  width: number;
}

export interface TextFrame {
  lines: TextLine[];
  overflow: string;
}

export interface PreflightIssue {
  pageId: string;
  layerId?: string;
  message: string;
}

/** A copy owns its layers and internal threads. Never redirect an existing story. */
export function duplicatePage(page: Page): Page {
  const copy = structuredClone(page);
  copy.id = uid();
  copy.name += ' copy';
  const ids = new Map(copy.layers.map((l) => [l.id, uid()]));
  for (const l of copy.layers) {
    l.id = ids.get(l.id)!;
    const next = l.linkedFrameId && ids.get(l.linkedFrameId);
    if (next) l.linkedFrameId = next;
    else delete l.linkedFrameId;
  }
  return copy;
}

export function asMaster(page: Page): Page {
  const copy = duplicatePage(page);
  copy.name = 'Master · ' + page.name;
  delete copy.masterId;
  return copy;
}

function numbered(l: Layer, number: number, count: number): Layer {
  if (l.kind !== 'text' || !l.text?.includes('{{')) return l;
  return { ...l, text: l.text.replaceAll('{{page}}', String(number)).replaceAll('{{pages}}', String(count)) };
}

/** A master is a live underlay. Substitutions never mutate the source text. */
export function pageLayers(project: Project, page: Page): Layer[] {
  const master = project.masters.find((m) => m.id === page.masterId);
  const number = Math.max(1, project.pages.findIndex((p) => p.id === page.id) + 1);
  // The lowest page layer has nothing of its own to clip to, so it must not clip to the master.
  const own = page.layers[0]?.clip ? [{ ...page.layers[0], clip: false }, ...page.layers.slice(1)] : page.layers;
  return [...(master?.layers ?? []), ...own].map((l) => numbered(l, number, project.pages.length));
}

function frames(pages: Page[]) {
  return pages.flatMap((p) => p.layers.filter((l) => l.kind === 'text'));
}

/** A story may cross document pages. Masters repeat independently on each page. */
export function canLink(project: Project, layer: Layer, target: Layer): boolean {
  if (layer.kind !== 'text' || target.kind !== 'text') return false;
  const master = project.masters.find((p) => p.layers.some((l) => l.id === layer.id));
  const stories = frames(master ? [master] : project.pages);
  const index = new Map(stories.map((l) => [l.id, l]));
  if (!index.has(layer.id) || !index.has(target.id)) return false;
  if (stories.some((l) => l.id !== layer.id && l.linkedFrameId === target.id)) return false;
  const seen = new Set([layer.id]);
  let next: Layer | undefined = target;
  while (next) {
    if (seen.has(next.id)) return false;
    seen.add(next.id);
    next = next.linkedFrameId ? index.get(next.linkedFrameId) : undefined;
  }
  return true;
}

let measureCanvas: CanvasRenderingContext2D | undefined;
function measureContext() {
  if (measureCanvas) return measureCanvas;
  const ctx = document.createElement('canvas').getContext('2d');
  if (!ctx) throw new Error('Text layout requires a canvas.');
  measureCanvas = ctx;
  return ctx;
}

function typography(ctx: CanvasRenderingContext2D, l: Layer) {
  const size = Math.max(1, l.fontSize ?? 24);
  ctx.font = (l.italic ? 'italic ' : '') + (l.fontWeight ?? 400) + ' ' + size + 'px ' + (l.fontFamily || 'Arial');
  ctx.letterSpacing = (l.letterSpacing ?? 0) + 'px';
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  return size;
}

const graphemes = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

/** Prefer soft word breaks, then split a long word only between complete graphemes.
 * Measure the full run to retain the font's kerning and ligatures. */
function lineEnd(
  ctx: CanvasRenderingContext2D,
  paragraph: Intl.Segments,
  text: string,
  start: number,
  end: number,
  width: number
) {
  let lo = start;
  let hi = Math.min(start + 32, end);
  while (ctx.measureText(text.slice(start, hi)).width <= width) {
    if (hi === end) return hi;
    lo = hi;
    hi = Math.min(start + 2 * (hi - start), end);
  }
  while (lo + 1 < hi) {
    const mid = Math.floor((lo + hi) / 2);
    if (ctx.measureText(text.slice(start, mid)).width <= width) lo = mid;
    else hi = mid;
  }
  const fit = paragraph.containing(lo)?.index ?? lo;
  if (/\s/u.test(text[fit] ?? '')) return fit;
  const prefix = text.slice(start, fit);
  const lastBreak = Math.max(prefix.lastIndexOf(' '), prefix.lastIndexOf('\t'), prefix.lastIndexOf('-'));
  return lastBreak > 0 ? start + lastBreak + 1 : fit;
}

function columnGeometry(layer: Layer) {
  const columns = Math.min(64, Math.max(1, Math.trunc(layer.columns ?? 1)));
  const gap = Math.max(0, layer.gutter ?? 16);
  return { columns, gap, width: (layer.width - gap * (columns - 1)) / columns };
}

function compose(ctx: CanvasRenderingContext2D, layer: Layer, text: string): TextFrame {
  const lines: TextLine[] = [];
  const size = typography(ctx, layer);
  const advance = Math.max(1, size * (layer.lineHeight ?? 1.2));
  const metrics = ctx.measureText('Mg');
  const ascent = metrics.actualBoundingBoxAscent || size * 0.8;
  const descent = metrics.actualBoundingBoxDescent || size * 0.2;
  const baseline = ascent + Math.max(0, (size - ascent - descent) / 2);
  const { columns, gap, width } = columnGeometry(layer);
  if (width <= 0) return { lines, overflow: text };
  const paragraph = graphemes.segment(text);
  let cursor = 0;
  let end = text.indexOf('\n');
  if (end === -1) end = text.length;
  for (let c = 0; c < columns && cursor < text.length; c++) {
    for (let y = baseline; y + descent <= layer.height && cursor < text.length; y += advance) {
      const stop = lineEnd(ctx, paragraph, text, cursor, end, width);
      if (stop <= cursor && cursor !== end) return { lines, overflow: text.slice(cursor) };
      const line = text.slice(cursor, stop).trimEnd();
      const lineWidth = ctx.measureText(line).width;
      const space = width - lineWidth;
      const offset = layer.textAlign === 'right' ? space : layer.textAlign === 'center' ? space / 2 : 0;
      lines.push({ text: line, x: c * (width + gap) + offset, y, width: lineWidth });
      cursor = stop;
      while (cursor < end && (text[cursor] === ' ' || text[cursor] === '\t')) cursor++;
      if (cursor === end && cursor < text.length) {
        cursor++;
        end = text.indexOf('\n', cursor);
        if (end === -1) end = text.length;
      }
    }
  }
  return { lines, overflow: text.slice(cursor) };
}

/** Visit thread heads first, regardless of page or layer order. Broken imported
 * threads still display their copy. Each frame is visited at most once. */
function composeStories(ctx: CanvasRenderingContext2D, layers: Layer[], output: Map<string, TextFrame>) {
  const index = new Map(layers.map((l) => [l.id, l]));
  const targets = new Set(layers.map((l) => l.linkedFrameId));
  for (const first of [...layers.filter((l) => !targets.has(l.id)), ...layers]) {
    let l: Layer | undefined = first;
    let carry = '';
    while (l && !output.has(l.id)) {
      const text = [carry, l.text].filter(Boolean).join('\n').replace(/\r\n?/g, '\n');
      const frame = compose(ctx, l, text);
      output.set(l.id, frame);
      l = l.linkedFrameId ? index.get(l.linkedFrameId) : undefined;
      if (l && !output.has(l.id)) {
        carry = frame.overflow;
        frame.overflow = '';
      }
    }
  }
}

function pageStories(project: Project) {
  return project.pages.flatMap((p, i) => frames([p]).map((l) => numbered(l, i + 1, project.pages.length)));
}

export function textFlow(
  project: Project,
  page: Page,
  context?: CanvasRenderingContext2D
): Map<string, TextFrame> {
  const result = new Map<string, TextFrame>();
  const current = pageLayers(project, page).filter((l) => l.kind === 'text');
  if (current.length === 0) return result;

  // Follow only stories touching this page. Dragging artwork on a cover should
  // never cause an entire magazine to be typeset again.
  const index = new Map(pageStories(project).map((l) => [l.id, l]));
  const previous = new Map<string, Layer>();
  for (const l of index.values()) if (l.linkedFrameId) previous.set(l.linkedFrameId, l);
  for (const l of current) index.set(l.id, l);
  const connected = new Map<string, Layer>();
  const queue = [...current];
  while (queue.length) {
    const l = queue.pop()!;
    if (connected.has(l.id)) continue;
    connected.set(l.id, l);
    const before = previous.get(l.id);
    const after = l.linkedFrameId && index.get(l.linkedFrameId);
    if (before) queue.push(before);
    if (after) queue.push(after);
  }

  const ctx = context ?? measureContext();
  ctx.save();
  try {
    composeStories(ctx, [...connected.values()], result);
    return result;
  } finally {
    ctx.restore();
  }
}

/** The renderer supplies layer transforms, paint, opacity and blend mode. */
export function drawText(ctx: CanvasRenderingContext2D, layer: Layer, frame: TextFrame) {
  ctx.save();
  try {
    const size = typography(ctx, layer);
    if (layer.stroke !== 'none') {
      ctx.strokeStyle = layer.stroke;
      ctx.lineWidth = layer.strokeWidth;
      ctx.lineJoin = 'round';
    }
    ctx.beginPath();
    ctx.rect(0, 0, layer.width, layer.height);
    ctx.clip();
    for (const { text, x, y, width } of frame.lines) {
      if (layer.fill !== 'none') ctx.fillText(text, x, y);
      if (layer.stroke !== 'none' && layer.strokeWidth > 0) ctx.strokeText(text, x, y);
      if (layer.underline && layer.fill !== 'none')
        ctx.fillRect(x, y + size * 0.1, width, Math.max(1, size * 0.055));
    }
  } finally {
    ctx.restore();
  }
}

function outsidePage(l: Layer, p: Page) {
  const rad = (l.rotation * Math.PI) / 180;
  const cos = Math.abs(Math.cos(rad)),
    sin = Math.abs(Math.sin(rad));
  const stroke = l.stroke === 'none' ? 0 : l.strokeWidth;
  const rx = (cos * l.width + sin * l.height + stroke) / 2;
  const ry = (sin * l.width + cos * l.height + stroke) / 2;
  const cx = l.x + l.width / 2,
    cy = l.y + l.height / 2;
  return cx + rx < -p.bleed || cy + ry < -p.bleed || cx - rx > p.width + p.bleed || cy - ry > p.height + p.bleed;
}

export function preflight(project: Project, ctx = measureContext()): PreflightIssue[] {
  const issues: PreflightIssue[] = [];
  const stories = new Map<string, TextFrame>();
  ctx.save();
  try {
    composeStories(ctx, pageStories(project), stories);
    for (const p of project.pages) {
      const pageIssue = (message: string) => issues.push({ pageId: p.id, message });
      if (p.margin < 0 || p.margin * 2 >= Math.min(p.width, p.height))
        pageIssue('Margins leave no usable page area.');
      if (p.bleed < 0) pageIssue('Bleed cannot be negative.');
      const master = project.masters.find((m) => m.id === p.masterId);
      if (p.masterId && !master) pageIssue('Assigned master is missing.');
      if (master && (master.width !== p.width || master.height !== p.height))
        pageIssue('Master and page sizes differ.');
      const layers = pageLayers(project, p);
      const local = new Map<string, TextFrame>();
      composeStories(
        ctx,
        layers.filter((l) => l.kind === 'text' && !stories.has(l.id)),
        local
      );
      for (const l of layers) {
        if (!l.visible) continue;
        const issue = (message: string) =>
          issues.push({ pageId: p.id, layerId: l.id, message: l.name + ' · ' + message });
        if (outsidePage(l, p)) issue('Outside page and bleed.');
        if (l.kind === 'image' && !l.src) issue('Missing image.');
        if (l.kind !== 'text') continue;
        if (columnGeometry(l).width <= 0) issue('Reduce the gutter or use fewer columns.');
        if (l.linkedFrameId && !(stories.has(l.id) ? stories : local).has(l.linkedFrameId))
          issue('Broken text link.');
        const overflow = (stories.get(l.id) ?? local.get(l.id))?.overflow;
        if (overflow) issue('Overset text. Enlarge the frame or link another frame.');
      }
    }
  } finally {
    ctx.restore();
  }
  return issues;
}
