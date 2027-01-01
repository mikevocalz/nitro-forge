import { uid, type Project, type Page, type Layer, type Point } from './model';
import { applyAdjustment } from './adjust';
import { checkImage } from './core.web';
import { pageLayers, textFlow, drawText } from './layout.web';
import { pathData, gradientLine } from './vector.web';

type Context = CanvasRenderingContext2D;
// A compressed PNG can expand to 128 MiB. Bound both the decoded surfaces
// and their data URLs, including images retained from earlier brush strokes.
const maxPixels = 48 * 1024 * 1024;
const maxBytes = 96 * 1024 * 1024;
const images = new Map<string, HTMLImageElement>();
const loading = new Map<string, Promise<HTMLImageElement>>();
const rendered = new WeakMap<Layer, WeakRef<HTMLImageElement>>();
let pixels = 0,
  bytes = 0;
let queue = Promise.resolve();

async function decode(url: string) {
  if (url.length > maxBytes) throw new Error('Embedded images exceed 96 MiB.');
  const [w, h] = checkImage(url);
  while (images.size && (images.size >= 128 || pixels + w * h > maxPixels || bytes + url.length > maxBytes)) {
    const [key, old] = images.entries().next().value!;
    images.delete(key);
    pixels -= old.naturalWidth * old.naturalHeight;
    bytes -= key.length;
  }
  const image = new Image();
  image.src = url;
  try {
    await image.decode();
  } catch {
    throw new Error('An embedded image could not be decoded. Check the original file and try again.');
  }
  // EXIF orientation can exchange width and height.
  const { naturalWidth: width, naturalHeight: height } = image;
  if (!((width === w && height === h) || (width === h && height === w)))
    throw new Error('An embedded image has inconsistent dimensions.');
  images.set(url, image);
  pixels += w * h;
  bytes += url.length;
  return image;
}

export function imageFor(url: string): Promise<HTMLImageElement> {
  const hit = images.get(url);
  if (hit) {
    images.delete(url);
    images.set(url, hit);
    return Promise.resolve(hit);
  }
  const pending = loading.get(url);
  if (pending) return pending;
  // Thumbnails and the main viewport share one decoder. A failed import
  // must leave the next request free to proceed.
  const ready = queue.then(() => decode(url));
  loading.set(url, ready);
  const done = () => {
    loading.delete(url);
  };
  queue = ready.then(done, done);
  return ready;
}

/** Run before replacing the document. Include hidden layers and unused masters. */
export async function verifyImages(doc: Project): Promise<void> {
  if (!Array.isArray(doc?.pages) || !Array.isArray(doc.masters) || doc.pages.length + doc.masters.length > 512)
    throw new Error('Invalid Prism pages.');
  const sources = new Set<string>();
  let total = 0,
    count = 0;
  for (const page of [...doc.pages, ...doc.masters]) {
    if (!Array.isArray(page?.layers) || (count += page.layers.length) > 12000)
      throw new Error('Invalid or oversized Prism layer list.');
    for (const layer of page.layers)
      for (const src of [layer?.src, layer?.mask]) {
        if (src === undefined) continue;
        if (typeof src !== 'string' || (layer.kind !== 'image' && (layer.kind !== 'adjust' || src === layer.src))) throw new Error('Invalid image layer.');
        total += src.length;
        if (total > maxBytes) throw new Error('Embedded images exceed 96 MiB.');
        sources.add(src);
      }
  }
  for (const src of sources) await imageFor(src);
}
export function surface(width: number, height: number) {
  const canvas = document.createElement('canvas');
  if (
    !Number.isFinite(width * height) ||
    Math.min(width, height) <= 0 ||
    Math.max(width, height) > 16384 ||
    Math.ceil(width) * Math.ceil(height) > 33554432
  )
    throw new Error('Choose a smaller size. Each image can have up to 32 megapixels.');
  canvas.width = Math.ceil(width);
  canvas.height = Math.ceil(height);
  return canvas;
}

export function local(item: Layer, p: Point): Point {
  const r = (-item.rotation * Math.PI) / 180;
  const dx = p.x - item.x - item.width / 2,
    dy = p.y - item.y - item.height / 2;
  return {
    x: item.width / 2 + (dx * Math.cos(r) - dy * Math.sin(r)) * (item.flipX ? -1 : 1),
    y: item.height / 2 + (dy * Math.cos(r) + dx * Math.sin(r)) * (item.flipY ? -1 : 1),
  };
}

/** The way back: from a point on the layer to the page. */
export function placed(item: Layer, p: Point): Point {
  const r = (item.rotation * Math.PI) / 180;
  const dx = (p.x - item.width / 2) * (item.flipX ? -1 : 1),
    dy = (p.y - item.height / 2) * (item.flipY ? -1 : 1);
  return {
    x: item.x + item.width / 2 + dx * Math.cos(r) - dy * Math.sin(r),
    y: item.y + item.height / 2 + dx * Math.sin(r) + dy * Math.cos(r),
  };
}

export function hitTest(p: Page, at: Point, tolerance: number) {
  const ctx = surface(1, 1).getContext('2d')!;
  const hits = (l: Layer): boolean => {
    if (l.kind === 'adjust' || !l.visible || l.locked || !l.opacity) return false;
    const { x, y } = local(l, at);
    if (l.kind === 'image' || l.kind === 'text') {
      if (x < 0 || y < 0 || x >= l.width || y >= l.height) return false;
      if (l.kind === 'text') return true;
      if (!l.src) return false;
      const source = images.get(l.src) ?? rendered.get(l)?.deref();
      if (!source) {
        // A large file may have displaced this bitmap from the cache. Avoid
        // unexpectedly moving the layer below while the source reloads.
        void imageFor(l.src).catch(() => {});
        throw new Error('Loading this layer. Try selecting it again.');
      }
      // Sample the actual source pixel in layer coordinates. A transparent
      // area on a full-page paint layer should pass through to the artwork.
      const sx = Math.floor((x * source.naturalWidth) / l.width);
      const sy = Math.floor((y * source.naturalHeight) / l.height);
      ctx.clearRect(0, 0, 1, 1);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(source, sx, sy, 1, 1, 0, 0, 1, 1);
      const mask = l.mask && images.get(l.mask);
      if (mask) {
        ctx.globalCompositeOperation = 'destination-in';
        ctx.drawImage(mask, Math.floor((x * mask.naturalWidth) / l.width), Math.floor((y * mask.naturalHeight) / l.height), 1, 1, 0, 0, 1, 1);
        ctx.globalCompositeOperation = 'source-over';
      }
      return ctx.getImageData(0, 0, 1, 1).data[3]! > 0;
    }
    const path = new Path2D(pathData(l));
    ctx.lineWidth = Math.max(tolerance, l.strokeWidth);
    return (l.fill !== 'none' && ctx.isPointInPath(path, x, y, l.fillRule)) || ctx.isPointInStroke(path, x, y);
  };
  // A clipped layer can be picked only where its base shows it.
  for (const { base, clipped } of stacks(p.layers).reverse()) {
    const inside = [...clipped].reverse().find(hits);
    if (inside && hits({ ...base, locked: false })) return inside;
    if (hits(base)) return base;
  }
  return undefined;
}

/** Each unclipped layer with the clipped layers it holds, back to front. */
export function stacks(layers: Layer[]) {
  const list: { base: Layer; clipped: Layer[] }[] = [];
  for (const l of layers) {
    const below = list.at(-1);
    if (l.clip && below && below.base.kind !== 'adjust') below.clipped.push(l);
    else list.push({ base: l, clipped: [] });
  }
  return list;
}

export function transform(ctx: Context, item: Layer) {
  ctx.translate(item.x + item.width / 2, item.y + item.height / 2);
  ctx.rotate((item.rotation * Math.PI) / 180);
  ctx.scale(item.flipX ? -1 : 1, item.flipY ? -1 : 1);
  ctx.translate(-item.width / 2, -item.height / 2);
}
/** The layer's mask where the layer sits, on a surface the size of the canvas being drawn. */
export async function maskOn(l: Layer, blank: () => HTMLCanvasElement, place: DOMMatrix) {
  if (!l.mask) return undefined;
  const image = await imageFor(l.mask);
  const canvas = blank();
  const on = canvas.getContext('2d')!;
  on.setTransform(place);
  transform(on, l);
  on.drawImage(image, 0, 0, l.width, l.height);
  return canvas;
}
export function paint(ctx: Context, l: Layer, frames: ReturnType<typeof textFlow>, source?: CanvasImageSource) {
  ctx.save();
  transform(ctx, l);
  ctx.globalAlpha = l.opacity;
  ctx.globalCompositeOperation = l.blend;
  const fx = [];
  if (l.brightness !== undefined && l.brightness !== 100) fx.push('brightness(' + l.brightness + '%)');
  if (l.contrast !== undefined && l.contrast !== 100) fx.push('contrast(' + l.contrast + '%)');
  if (l.saturation !== undefined && l.saturation !== 100) fx.push('saturate(' + l.saturation + '%)');
  if (l.grayscale) fx.push('grayscale(1)');
  if (l.invert) fx.push('invert(1)');
  if (l.blur) fx.push('blur(' + l.blur * Math.hypot(ctx.getTransform().a, ctx.getTransform().b) + 'px)');
  if (fx.length) ctx.filter = fx.join(' ');
  if (l.gradient && l.fill !== 'none') {
    const [a, b] = gradientLine(l);
    const ramp = ctx.createLinearGradient(a.x, a.y, b.x, b.y);
    ramp.addColorStop(0, l.fill);
    ramp.addColorStop(1, l.gradient.end);
    ctx.fillStyle = ramp;
  } else ctx.fillStyle = l.fill === 'none' ? 'transparent' : l.fill;
  if (l.kind === 'image') {
    if (source) ctx.drawImage(source, 0, 0, l.width, l.height);
  } else if (l.kind === 'text') {
    const frame = frames.get(l.id);
    if (frame) drawText(ctx, l, frame);
  } else {
    const path = new Path2D(pathData(l));
    if (l.fill !== 'none') ctx.fill(path, l.fillRule);
    if (l.strokeWidth && l.stroke !== 'none') {
      ctx.lineWidth = l.strokeWidth;
      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';
      ctx.strokeStyle = l.stroke;
      ctx.stroke(path);
    }
  }
  ctx.restore();
}

/** Draws only the shadow of `source`, by drawing it out of view and offsetting the shadow back. */
function castShadow(ctx: Context, source: HTMLCanvasElement, color: string, opacity: number, x: number, y: number, blur: number) {
  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.shadowColor = color;
  ctx.shadowBlur = blur;
  ctx.shadowOffsetX = source.width * 2 + x;
  ctx.shadowOffsetY = y;
  ctx.drawImage(source, -source.width * 2, 0);
  ctx.restore();
}
function silhouette(source: HTMLCanvasElement, color: string, radius: number, blank: () => HTMLCanvasElement) {
  const canvas = blank();
  const ctx = canvas.getContext('2d')!;
  // Enough copies around the circle that the gap between them stays under half a pixel.
  const copies = Math.min(96, Math.max(12, Math.ceil(Math.PI * Math.sqrt(radius))));
  for (let i = 0; i < copies; i++) {
    const turn = (i / copies) * Math.PI * 2;
    ctx.drawImage(source, Math.cos(turn) * radius, Math.sin(turn) * radius);
  }
  for (let r = radius - 1; r > 0; r -= Math.max(1, radius / 6))
    for (let i = 0; i < 12; i++) ctx.drawImage(source, Math.cos((i * Math.PI) / 6) * r, Math.sin((i * Math.PI) / 6) * r);
  ctx.globalCompositeOperation = 'source-in';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas;
}

/** Native-size exports and interactive previews share the same renderer. */
export const renderPage = async (
  doc: Project,
  page: Page,
  bleed = false,
  scale = 1,
  live?: { id: string; canvas: HTMLCanvasElement },
  cancelled?: () => boolean
) => {
  if (cancelled) {
    // Wait for outstanding decodes before allocating another full-size
    // viewport. Superseded pointer previews can exit without a canvas.
    await queue;
    if (cancelled()) throw new DOMException('Preview superseded.', 'AbortError');
  }
  const extra = bleed ? page.bleed : 0;
  const canvas = surface((page.width + extra * 2) * scale, (page.height + extra * 2) * scale);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The browser could not allocate the page. Try a smaller size.');
  if (page.background !== 'none') {
    ctx.fillStyle = page.background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  ctx.scale(scale, scale);
  ctx.translate(extra, extra);
  const frames = textFlow(doc, [...doc.pages, ...doc.masters].find((p) => p.id === page.id) ?? page);
  const place = ctx.getTransform();
  const blank = () => surface(canvas.width, canvas.height);
  const draw = async (at: Context, l: Layer) => {
    let source: CanvasImageSource | undefined = live?.id === l.id ? live.canvas : undefined;
    if (l.src && !source) {
      const image = await imageFor(l.src);
      if (cancelled?.()) {
        canvas.width = 0;
        throw new DOMException('Preview superseded.', 'AbortError');
      }
      if (typeof WeakRef !== 'undefined') rendered.set(l, new WeakRef(image));
      source = image;
    }
    const mask = await maskOn(l, blank, place);
    if (!mask) return paint(at, l, frames, source);
    const piece = blank();
    const on = piece.getContext('2d')!;
    on.setTransform(place);
    paint(on, { ...l, opacity: 1, blend: 'source-over' }, frames, source);
    on.resetTransform();
    on.globalCompositeOperation = 'destination-in';
    on.drawImage(mask, 0, 0);
    at.save();
    at.resetTransform();
    at.globalAlpha = l.opacity;
    at.globalCompositeOperation = l.blend;
    at.drawImage(piece, 0, 0);
    at.restore();
    piece.width = mask.width = 0;
  };
  const adjustOn = async (target: HTMLCanvasElement, l: Layer) => {
    const mask = await maskOn(l, blank, place);
    applyAdjustment(target, l, scale, blank, mask);
    if (mask) mask.width = 0;
  };
  const shown = (l: Layer) => l.visible && l.opacity > 0;
  const effective = (l: Layer) => l.effects && (l.effects.shadow || l.effects.glow || l.effects.outline);
  for (const { base, clipped } of stacks(pageLayers(doc, page))) {
    if (!shown(base)) continue;
    if (base.kind === 'adjust') {
      await adjustOn(canvas, base);
      continue;
    }
    const inside = clipped.filter(shown);
    if (!inside.length && !effective(base)) {
      await draw(ctx, base);
      continue;
    }
    // Build the group on its own surface, then place it once with the base's opacity and blend mode.
    let group = blank();
    let at = group.getContext('2d')!;
    at.setTransform(place);
    await draw(at, { ...base, opacity: 1, blend: 'source-over' });
    for (const l of inside) {
      if (l.kind === 'adjust') {
        await adjustOn(group, l);
        continue;
      }
      const piece = blank();
      const on = piece.getContext('2d')!;
      on.setTransform(place);
      await draw(on, { ...l, opacity: 1, blend: 'source-over' });
      on.resetTransform();
      on.globalCompositeOperation = 'destination-in';
      on.drawImage(group, 0, 0);
      at.save();
      at.resetTransform();
      at.globalAlpha = l.opacity;
      at.globalCompositeOperation = l.blend === 'source-over' ? 'source-atop' : l.blend;
      at.drawImage(piece, 0, 0);
      at.restore();
      piece.width = 0;
    }
    const { shadow, glow, outline } = base.effects ?? {};
    if (shadow || glow || outline) {
      const art = group;
      group = blank();
      at = group.getContext('2d')!;
      let body = art;
      if (outline?.width) {
        const edge = silhouette(art, outline.color, outline.width * scale, blank);
        body = blank();
        const on = body.getContext('2d')!;
        on.globalAlpha = outline.opacity;
        on.drawImage(edge, 0, 0);
        on.globalAlpha = 1;
        on.drawImage(art, 0, 0);
        edge.width = 0;
      }
      // Canvas blurs by half the shadow size, so doubling matches the blur filter.
      if (shadow) castShadow(at, body, shadow.color, shadow.opacity, shadow.x * scale, shadow.y * scale, shadow.blur * scale * 2);
      if (glow) castShadow(at, body, glow.color, glow.opacity, 0, 0, glow.blur * scale * 2);
      at.drawImage(body, 0, 0);
      art.width = body.width = 0;
    }
    ctx.save();
    ctx.resetTransform();
    ctx.globalAlpha = base.opacity;
    ctx.globalCompositeOperation = base.blend;
    ctx.drawImage(group, 0, 0);
    ctx.restore();
    group.width = 0;
  }
  return canvas;
};

export function isolate(page: Page, item: Layer): Page {
  const { masterId, ...rest } = page;
  return { ...rest, background: 'none', layers: [item] };
}
export async function renderLayer(doc: Project, page: Page, item: Layer) {
  return renderPage(doc, isolate(page, { ...item, opacity: 1, blend: 'source-over', visible: true }));
}

const composed = (l: Layer) => l.kind === 'adjust' || !!l.clip || !!l.mask || Object.values(l.effects ?? {}).some(Boolean);
export const needsFlattening = (doc: Project, p: Page) => pageLayers(doc, p).some((l) => l.visible && composed(l));

/**
 * PDF, SVG and PSD have no matching adjustment, clip or effect here. Replace only the
 * layers that use one with a picture of the result, and leave the rest editable.
 */
export async function flattenComposed(doc: Project, current: Page): Promise<Page> {
  if (!needsFlattening(doc, current)) return current;
  const all = stacks(pageLayers(doc, current));
  const { masterId, ...base } = current;
  const { bleed, width, height } = current;
  const picture = async (layers: Layer[], background: string, name: string, props: Partial<Layer> = {}) => {
    const canvas = await renderPage(doc, { ...base, layers, background }, true);
    const src = canvas.toDataURL('image/png');
    canvas.width = 0;
    return {
      ...layers[0]!,
      ...props,
      id: uid(),
      name,
      kind: 'image' as const,
      src,
      x: -bleed,
      y: -bleed,
      width: Math.ceil(width + 2 * bleed),
      height: Math.ceil(height + 2 * bleed),
      rotation: 0,
      visible: true,
      flipX: false,
      flipY: false,
    };
  };
  const strip = ({ adjust, clip, effects, mask, nodes, gradient, text, linkedFrameId, brightness, contrast, saturation, blur, grayscale, invert, ...rest }: Layer): Layer => rest;
  // An adjustment changes everything beneath it, so all of that becomes one picture.
  const top = all.reduce((found, { base: l }, i) => (l.kind === 'adjust' && l.visible && l.opacity > 0 ? i + 1 : found), 0);
  const layers: Layer[] = [];
  if (top) {
    const beneath = all.slice(0, top).flatMap((s) => [s.base, ...s.clipped]);
    layers.push(strip(await picture(beneath, current.background, 'Adjusted artwork', { opacity: 1, blend: 'source-over', locked: false })));
  }
  for (const { base: l, clipped } of all.slice(top)) {
    if (l.kind === 'adjust') continue;
    if (!l.visible || !(composed(l) || clipped.some((c) => c.visible && c.opacity))) {
      const kept = [l, ...clipped].filter((c) => c.kind !== 'adjust');
      layers.push(...kept.map((c) => ({ ...c, clip: false, visible: c.visible && l.visible })));
      continue;
    }
    const whole = [{ ...l, opacity: 1, blend: 'source-over' as const }, ...clipped];
    layers.push(strip(await picture(whole, 'none', l.name, { opacity: l.opacity, blend: l.blend })));
  }
  return { ...base, layers, background: current.background };
}
