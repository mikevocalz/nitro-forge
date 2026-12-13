import type { Project, Page, Layer, Point } from './model';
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
    for (const layer of page.layers) {
      if (layer?.src === undefined) continue;
      if (typeof layer.src !== 'string' || layer.kind !== 'image') throw new Error('Invalid image layer.');
      total += layer.src.length;
      if (total > maxBytes) throw new Error('Embedded images exceed 96 MiB.');
      sources.add(layer.src);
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

export function hitTest(p: Page, at: Point, tolerance: number) {
  const ctx = surface(1, 1).getContext('2d')!;
  return [...p.layers].reverse().find((l) => {
    if (!l.visible || l.locked || !l.opacity) return false;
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
      return ctx.getImageData(0, 0, 1, 1).data[3]! > 0;
    }
    const path = new Path2D(pathData(l));
    ctx.lineWidth = Math.max(tolerance, l.strokeWidth);
    return (l.fill !== 'none' && ctx.isPointInPath(path, x, y, l.fillRule)) || ctx.isPointInStroke(path, x, y);
  });
}

function transform(ctx: Context, item: Layer) {
  ctx.translate(item.x + item.width / 2, item.y + item.height / 2);
  ctx.rotate((item.rotation * Math.PI) / 180);
  ctx.scale(item.flipX ? -1 : 1, item.flipY ? -1 : 1);
  ctx.translate(-item.width / 2, -item.height / 2);
}
function paint(ctx: Context, l: Layer, frames: ReturnType<typeof textFlow>, source?: CanvasImageSource) {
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
  const layers = pageLayers(doc, page).filter((l) => l.visible && l.opacity > 0);
  for (const l of layers) {
    if (l.src && live?.id !== l.id) {
      const source = await imageFor(l.src);
      if (cancelled?.()) {
        canvas.width = 0;
        throw new DOMException('Preview superseded.', 'AbortError');
      }
      if (typeof WeakRef !== 'undefined') rendered.set(l, new WeakRef(source));
      paint(ctx, l, frames, source);
    } else paint(ctx, l, frames, live?.id === l.id ? live.canvas : undefined);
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
