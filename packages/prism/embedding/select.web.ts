import type { Layer, Page, Point, Project } from './model';
import { maskCanvas } from './pixel.web';
import { imageFor, local, renderLayer, renderPage, surface, transform } from './render.web';
import { everything, selection, similar, smoothed, type Selection } from './selection';

export const pageSize = (p: Page) => [Math.ceil(p.width), Math.ceil(p.height)] as const;

function alphaOf(canvas: HTMLCanvasElement) {
  const { width, height } = canvas;
  const { data } = canvas.getContext('2d')!.getImageData(0, 0, width, height);
  const alpha = new Uint8Array(width * height);
  for (let i = 0, k = 3; i < alpha.length; i++, k += 4) alpha[i] = data[k]!;
  return alpha;
}
/** Canvas fills are antialiased, so the mask is too. */
export function traced(p: Page, trace: (ctx: CanvasRenderingContext2D) => void) {
  const [width, height] = pageSize(p);
  const canvas = surface(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  ctx.beginPath();
  trace(ctx);
  ctx.fill();
  const out = selection(width, height, alphaOf(canvas));
  canvas.width = 0;
  return out;
}
export const allOf = (p: Page) => everything(...pageSize(p));

const drawn = new WeakMap<Selection, HTMLCanvasElement>();
export function selectionCanvas(s: Selection) {
  const held = drawn.get(s);
  if (held) return held;
  const canvas = maskCanvas(s.data, s.width, s.height);
  drawn.set(s, canvas);
  return canvas;
}

/** The page's selection as a layer sees it, through the layer's own position, turn, flip and pixel size. */
export function onLayer(s: Selection, item: Layer, width: number, height: number) {
  const canvas = surface(width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const [o, x, y] = [
    { x: 0, y: 0 },
    { x: 1, y: 0 },
    { x: 0, y: 1 },
  ].map((p) => local(item, p)) as [Point, Point, Point];
  const [sx, sy] = [width / item.width, height / item.height];
  ctx.setTransform((x.x - o.x) * sx, (x.y - o.y) * sy, (y.x - o.x) * sx, (y.y - o.y) * sy, o.x * sx, o.y * sy);
  ctx.drawImage(selectionCanvas(s), 0, 0);
  return canvas;
}
export function layerMask(s: Selection, item: Layer, width: number, height: number) {
  if (item.x === 0 && item.y === 0 && !item.rotation && !item.flipX && !item.flipY && item.width === width && item.height === height && s.width === width && s.height === height)
    return s.data;
  const canvas = onLayer(s, item, width, height);
  const out = alphaOf(canvas);
  canvas.width = 0;
  return out;
}

/** An adjustment also covers the bleed, so a selection that touches the page edge runs on past it. */
export function adjustMask(s: Selection, p: Page): Pick<Layer, 'x' | 'y' | 'width' | 'height' | 'mask'> {
  const b = Math.ceil(p.bleed);
  const [w, h] = [s.width + 2 * b, s.height + 2 * b];
  const out = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const from = Math.min(s.height - 1, Math.max(0, y - b)) * s.width;
    const row = y * w;
    out.set(s.data.subarray(from, from + s.width), row + b);
    out.fill(s.data[from]!, row, row + b);
    out.fill(s.data[from + s.width - 1]!, row + b + s.width, row + w);
  }
  const canvas = maskCanvas(out, w, h);
  const mask = canvas.toDataURL();
  canvas.width = 0;
  return { x: -b, y: -b, width: w, height: h, mask };
}
export async function fromMask(item: Layer, p: Page) {
  const image = await imageFor(item.mask!);
  return traced(p, (ctx) => {
    transform(ctx, item);
    ctx.drawImage(image, 0, 0, item.width, item.height);
  });
}

let sampled: { doc: Project; page: string; item: string | undefined; data: ImageData } | undefined;
/** Repeated clicks with the wand read the same picture until the artwork changes. */
export async function pick(doc: Project, p: Page, item: Layer | undefined, at: Point, tolerance: number, contiguous: boolean) {
  const [width, height] = pageSize(p);
  if (sampled?.doc !== doc || sampled.page !== p.id || sampled.item !== item?.id) {
    const canvas = item ? await renderLayer(doc, p, item) : await renderPage(doc, p);
    sampled = { doc, page: p.id, item: item?.id, data: canvas.getContext('2d')!.getImageData(0, 0, width, height) };
    canvas.width = 0;
  }
  const found = similar(sampled.data.data, width, height, Math.floor(at.x), Math.floor(at.y), tolerance, contiguous);
  return found && selection(width, height, smoothed(found, width, height));
}
