import { layer, page, type Layer, type Page, type Point, type Project, type Rect, type RenderPage } from './model';
import { dimensions } from './core.web';
import { isolate, surface } from './render.web';
import { Painter, composite, grainMap, type Affine, type Brush, type Ink } from './brush';
import { feathered, selection, similar } from './selection';
import type { BlendMode, Layer as PsdLayer } from 'ag-psd';

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

function validSize(width: number, height: number) {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 16384 ||
    height > 16384 ||
    width * height > 33554432
  ) {
    throw new Error('Choose an image up to 32 megapixels and 16,384 pixels per side.');
  }
}

function context(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('The browser could not allocate a paint surface.');
  return ctx;
}

/** All coordinates are in source pixels, including selections dragged backwards. */
function bounds(canvas: HTMLCanvasElement, selection?: Rect): Rect {
  if (!selection) return { x: 0, y: 0, width: canvas.width, height: canvas.height };
  const { x, y, width, height } = selection;
  const left = Math.max(0, Math.floor(Math.min(x, x + width)));
  const top = Math.max(0, Math.floor(Math.min(y, y + height)));
  const right = Math.min(canvas.width, Math.ceil(Math.max(x, x + width)));
  const bottom = Math.min(canvas.height, Math.ceil(Math.max(y, y + height)));
  return { x: left, y: top, width: Math.max(0, right - left), height: Math.max(0, bottom - top) };
}

export function cropImage(canvas: HTMLCanvasElement, selection: Rect) {
  const { x, y, width, height } = bounds(canvas, selection);
  if (!width || !height) throw new Error('Select an area inside the image.');
  const output = surface(width, height);
  context(output).drawImage(canvas, x, y, width, height, 0, 0, width, height);
  return output;
}

export async function decodeImage(blob: Blob) {
  if (blob.size > 96 * 1024 * 1024) throw new Error('Choose an image smaller than 96 MiB.');
  // Check the actual file signature and dimensions before the browser allocates
  // a bitmap. Some file pickers omit the MIME type or infer it from the suffix.
  const bytes = new Uint8Array(await blob.slice(0, 192 * 1024).arrayBuffer());
  const mime = bytes[0] === 0x89 ? 'png' : bytes[0] === 0xff ? 'jpeg' : 'webp';
  let header = '';
  for (let i = 0; i < bytes.length; i += 8192) header += String.fromCharCode(...bytes.subarray(i, i + 8192));
  const [w, h] = dimensions(mime, btoa(header));
  validSize(w, h);
  const url = URL.createObjectURL(blob);
  const image = new Image();
  try {
    image.src = url;
    try {
      await image.decode();
    } catch {
      throw new Error('The browser could not decode this image. Try PNG, JPEG or WebP.');
    }
    if (image.naturalWidth * image.naturalHeight !== w * h)
      throw new Error('Image dimensions do not match its header.');
    const canvas = surface(image.naturalWidth, image.naturalHeight);
    context(canvas).drawImage(image, 0, 0);
    return canvas;
  } finally {
    URL.revokeObjectURL(url);
  }
}

export interface StrokeOptions {
  tool: 'brush' | 'eraser' | 'clone';
  brush: Brush;
  size: number; // in this canvas's pixels
  color: string;
  opacity: number;
  mask?: Uint8Array | undefined; // the selection, at this canvas's size
  cloneSource?: Point | undefined;
  arms?: Affine[] | undefined;
  seed?: number;
}
const channels = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));

/** Accumulates coverage, then blends once against the pre-stroke pixels. This
 * keeps opacity independent of event frequency and the clone source stable. */
export function beginStroke(canvas: HTMLCanvasElement, options: StrokeOptions, point: Point, pressure = 1) {
  const { tool, cloneSource, brush } = options;
  if (tool === 'clone' && !cloneSource) throw new Error('Set a clone source first.');
  const { width, height } = canvas;
  // Kept in ordinary memory: every flush reads and writes a small rectangle.
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) throw new Error('The browser could not allocate a paint surface.');
  const ink: Ink = {
    tool,
    color: channels(options.color),
    opacity: clamp(options.opacity, 0, 1),
    prior: ctx.getImageData(0, 0, width, height).data,
    mask: options.mask,
    grain: grainMap(brush.grain, brush.grainScale),
    depth: brush.grainDepth,
    dx: Math.round(point.x - (cloneSource?.x ?? point.x)),
    dy: Math.round(point.y - (cloneSource?.y ?? point.y)),
  };
  const painter = new Painter(width, height, brush, clamp(options.size, 0.5, 4096), options.arms, options.seed, tool === 'brush' ? ink.color : undefined);
  ink.tints = painter.tints;
  painter.move(point.x, point.y, pressure);
  /** Writes what changed since the last call and returns those boxes. Call once per frame. */
  const flush = () => {
    const rects = painter.take();
    for (const rect of rects) {
      const image = ctx.createImageData(rect.width, rect.height);
      composite(image.data, rect, width, painter.coverage, ink);
      ctx.putImageData(image, rect.x, rect.y);
    }
    return rects;
  };
  return {
    path: painter.path,
    move: (p: Point, force = 1) => painter.move(p.x, p.y, force),
    replay: (path: number[]) => painter.replay(path),
    flush,
    end() {
      painter.finish();
      return flush();
    },
  };
}
export type Stroke = ReturnType<typeof beginStroke>;

export function sampleColor(canvas: HTMLCanvasElement, point: Point) {
  const x = clamp(Math.floor(point.x), 0, canvas.width - 1);
  const y = clamp(Math.floor(point.y), 0, canvas.height - 1);
  const pixel = context(canvas).getImageData(x, y, 1, 1).data;
  // Transparent pixels have no visible fill. Discarding their alpha would
  // silently give the next shape an opaque black fill.
  if (pixel[3] === 0) return null;
  return '#' + Array.from(pixel.subarray(0, 3), (value) => value.toString(16).padStart(2, '0')).join('');
}

/** Fills like-colored pixels, by the selection's strength where there is one. */
export function floodFill(canvas: HTMLCanvasElement, point: Point, color: string, tolerance = 24, mask?: Uint8Array, contiguous = true) {
  if (!/^#[\da-f]{6}$/i.test(color)) throw new Error('Choose a solid fill color.');
  const { width, height } = canvas;
  const ctx = context(canvas);
  const image = ctx.getImageData(0, 0, width, height);
  const pixels = image.data;
  const region = similar(pixels, width, height, Math.floor(point.x), Math.floor(point.y), clamp(tolerance, 0, 255), contiguous, mask);
  if (!region) return false;
  const [r, g, b] = channels(color) as [number, number, number];
  let changed = false;
  for (let i = 0, k = 0; i < region.length; i++, k += 4) {
    if (!region[i]) continue;
    const a = mask ? mask[i]! / 255 : 1;
    if (pixels[k] === r && pixels[k + 1] === g && pixels[k + 2] === b && pixels[k + 3] === 255) continue;
    const under = (pixels[k + 3]! / 255) * (1 - a);
    const all = a + under;
    pixels[k] = (r * a + pixels[k]! * under) / all;
    pixels[k + 1] = (g * a + pixels[k + 1]! * under) / all;
    pixels[k + 2] = (b * a + pixels[k + 2]! * under) / all;
    pixels[k + 3] = all * 255;
    changed = true;
  }
  if (changed) ctx.putImageData(image, 0, 0);
  return changed;
}

/** White where the mask is, clear where it is not: ready for `destination-in` and `destination-out`. */
export function maskCanvas(mask: Uint8Array, width: number, height: number) {
  const canvas = surface(width, height);
  const image = new ImageData(width, height);
  new Uint32Array(image.data.buffer).fill(0xffffff);
  for (let i = 0, k = 3; i < mask.length; i++, k += 4) image.data[k] = mask[i]!;
  context(canvas).putImageData(image, 0, 0);
  return canvas;
}

export type Fill = { color: string; end?: string; from?: Point; to?: Point; opacity?: number };
/** A flat color, or a gradient from one point to another, inside the mask. */
export function fillPixels(canvas: HTMLCanvasElement, fill: Fill, mask?: HTMLCanvasElement) {
  const { width, height } = canvas;
  const layer = surface(width, height);
  const on = context(layer);
  if (fill.end && fill.from && fill.to) {
    const ramp = on.createLinearGradient(fill.from.x, fill.from.y, fill.to.x, fill.to.y);
    ramp.addColorStop(0, fill.color);
    ramp.addColorStop(1, fill.end);
    on.fillStyle = ramp;
  } else on.fillStyle = fill.color;
  on.fillRect(0, 0, width, height);
  if (mask) {
    on.globalCompositeOperation = 'destination-in';
    on.drawImage(mask, 0, 0);
  }
  const ctx = context(canvas);
  ctx.save();
  ctx.globalAlpha = fill.opacity ?? 1;
  ctx.drawImage(layer, 0, 0);
  ctx.restore();
  layer.width = 0;
}
export function erasePixels(canvas: HTMLCanvasElement, mask: HTMLCanvasElement) {
  const ctx = context(canvas);
  ctx.save();
  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(mask, 0, 0);
  ctx.restore();
}

export function adjustPixels(canvas: HTMLCanvasElement, values: Partial<Layer>, selection?: Rect) {
  const { x, y, width, height } = bounds(canvas, selection);
  if (!width || !height) return;
  const ctx = context(canvas);
  const image = ctx.getImageData(x, y, width, height);
  const data = image.data;
  const brightness = (values.brightness ?? 100) / 100;
  const contrast = (values.contrast ?? 100) / 100;
  const saturation = values.grayscale ? 0 : (values.saturation ?? 100) / 100;
  for (let i = 0; i < data.length; i += 4) {
    const gray = data[i]! * 0.2126 + data[i + 1]! * 0.7152 + data[i + 2]! * 0.0722;
    for (let k = 0; k < 3; k++) {
      const channel = gray + (data[i + k]! - gray) * saturation;
      const value = (channel * brightness - 127.5) * contrast + 127.5;
      data[i + k] = values.invert ? 255 - value : value;
    }
  }
  ctx.putImageData(image, x, y);
}

const psdBlends = new Map<GlobalCompositeOperation, BlendMode>([
  ['source-over', 'normal'],
  ['multiply', 'multiply'],
  ['screen', 'screen'],
  ['overlay', 'overlay'],
  ['darken', 'darken'],
  ['lighten', 'lighten'],
  ['color-dodge', 'color dodge'],
  ['color-burn', 'color burn'],
  ['hard-light', 'hard light'],
  ['soft-light', 'soft light'],
  ['difference', 'difference'],
  ['exclusion', 'exclusion'],
  ['hue', 'hue'],
  ['saturation', 'saturation'],
  ['color', 'color'],
  ['luminosity', 'luminosity'],
  ['lighter', 'linear dodge'],
]);
const canvasBlends = new Map([...psdBlends].map(([canvas, psd]) => [psd, canvas]));

/** Preserve the file's merged appearance when its stack needs Photoshop's
 * compositor. A labeled single layer makes this visible in the Layers panel. */
export async function importPSD(file: File): Promise<Page> {
  if (file.size > 96 * 1024 * 1024) throw new Error('Choose a PSD smaller than 96 MiB.');
  const data = await file.arrayBuffer();
  const header = new DataView(data);
  if (data.byteLength < 26 || header.getUint32(0) !== 0x38425053) throw new Error('This file has no PSD header.');
  validSize(header.getUint32(18), header.getUint32(14));
  const { readPsd } = await import('ag-psd');
  const psd = readPsd(data, {
    skipThumbnail: true,
    skipLinkedFilesData: true,
    totalMemoryLimit: 256 * 1024 * 1024,
  });
  const { width, height } = psd;
  const result = page({
    name: file.name.replace(/\.ps[db]$/i, ''),
    width,
    height,
    margin: 0,
    bleed: 0,
    background: 'none',
  });
  let used = 0;
  const add = (bitmap: HTMLCanvasElement, source: PsdLayer) => {
    validSize(bitmap.width, bitmap.height);
    const src = bitmap.toDataURL('image/png');
    if (!src.startsWith('data:image/png;')) throw new Error('The browser could not decode this PSD layer.');
    used += src.length;
    if (used > 96 * 1024 * 1024) throw new Error('This PSD exceeds the 96 MiB embedded image limit.');
    result.layers.push(
      layer('image', {
        name: source.name || 'Image',
        x: source.left ?? 0,
        y: source.top ?? 0,
        width: bitmap.width,
        height: bitmap.height,
        src,
        visible: !source.hidden,
        locked: !!source.protected?.all,
        blend: canvasBlends.get(source.blendMode ?? 'normal') ?? 'source-over',
        opacity: (source.opacity ?? 1) * (source.fillOpacity ?? 1),
      })
    );
  };
  const stack = psd.children ?? [];
  if (stack.length > 12000) throw new Error('This document has too many layers.');
  const simple = stack.every(
    (item) =>
      item.canvas &&
      !item.children &&
      !item.mask &&
      !item.realMask &&
      !item.vectorMask &&
      !item.effects &&
      !item.adjustment &&
      !item.clipping &&
      canvasBlends.has(item.blendMode ?? 'normal')
  );
  if (stack.length && simple) {
    // ag-psd 34 writes index zero as the bottom layer and reads in that same order.
    for (const item of stack) add(item.canvas!, item);
  } else if (psd.canvas) {
    add(psd.canvas, { name: 'PSD composite' });
  } else
    throw new Error('This PSD needs a saved compatibility composite. Export it again with compatibility enabled.');
  return result;
}

/** Retain just the painted extent between renders instead of allocating a
 * page-sized backing store for every icon and text frame. */
function trimmed(canvas: HTMLCanvasElement): PsdLayer {
  const { width, height } = canvas;
  const pixels = context(canvas).getImageData(0, 0, width, height).data;
  let left = width,
    top = height,
    right = -1,
    bottom = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width * 4 + 3;
    let x = 0;
    while (x < width && !pixels[row + x * 4]) x++;
    if (x === width) continue;
    if (x < left) left = x;
    if (y < top) top = y;
    x = width - 1;
    while (x > right && !pixels[row + x * 4]) x--;
    if (x > right) right = x;
    bottom = y;
  }
  if (right < left) return { canvas: surface(1, 1) };
  if (left === 0 && top === 0 && right === width - 1 && bottom === height - 1) return { canvas };
  const cut = cropImage(canvas, { x: left, y: top, width: right - left + 1, height: bottom - top + 1 });
  canvas.width = 0;
  return { canvas: cut, left, top };
}

/** PSD carries separate, independently movable raster layers. Keep the
 * original Prism project for editable nodes, typography and page links. */
export async function exportPSD(project: Project, current: Page, render: RenderPage): Promise<Uint8Array> {
  const width = Math.ceil(current.width),
    height = Math.ceil(current.height);
  validSize(width, height);
  const { writePsdUint8Array } = await import('ag-psd');
  const children: PsdLayer[] = [];
  const composite = await render(project, current);
  let pixels = width * height;
  if (current.background !== 'none') {
    const background = surface(width, height);
    const ctx = context(background);
    ctx.fillStyle = current.background;
    ctx.fillRect(0, 0, width, height);
    children.push({ name: 'Background', canvas: background });
    pixels += width * height;
  }
  const master = project.masters.find((m) => m.id === current.masterId);
  for (const item of [...(master?.layers ?? []), ...current.layers]) {
    const blendMode = psdBlends.get(item.blend);
    if (!blendMode) throw new Error('Choose a PSD-compatible blend mode on ' + item.name + '.');
    const single = isolate(current, { ...item, visible: true, opacity: 1, blend: 'source-over' });
    const raster = trimmed(await render(project, single));
    pixels += raster.canvas!.width * raster.canvas!.height;
    if (pixels > 64 * 1024 * 1024)
      throw new Error('This layered PSD exceeds the pixel budget. Reduce the page size or export PNG.');
    children.push({
      ...raster,
      name: item.name,
      hidden: !item.visible,
      opacity: item.opacity,
      blendMode,
      protected: { all: item.locked },
    });
  }
  return writePsdUint8Array({ width, height, canvas: composite, children }, { noBackground: true });
}

export type ShapeFill = 'solid' | 'wash' | 'outline' | 'texture';
/**
 * Fills a drawn shape. Solid is flat; wash thins and pools like watercolor; outline runs the brush
 * around the edge; texture works the brush back and forth inside it.
 */
export function fillShape(canvas: HTMLCanvasElement, style: ShapeFill, points: Point[], shape: Uint8Array, options: Omit<StrokeOptions, 'tool' | 'arms'>) {
  const { width, height } = canvas;
  const { mask, color, opacity, size } = options;
  const inside = mask ? shape.map((v, i) => Math.min(v, mask[i]!)) : shape;
  const box = selection(width, height, shape)?.box;
  if (!box) return false;
  if (style === 'solid' || style === 'wash') {
    let cover = inside;
    if (style === 'wash') {
      const soft = feathered({ width, height, data: shape, box }, clamp(Math.min(box.width, box.height) * 0.09, 2, 60))?.data;
      const pools = grainMap('wash', Math.min(4, Math.max(1, Math.max(box.width, box.height) / 256)))!;
      cover = inside.map((v, i) => {
        if (!v) return 0;
        const pool = pools.data[(Math.floor(i / width) % pools.size) * pools.size + ((i % width) % pools.size)]! / 255;
        return Math.min(v, (soft?.[i] ?? v) * 1.15) * (0.4 + 0.6 * pool);
      });
    }
    const painted = maskCanvas(cover, width, height);
    fillPixels(canvas, { color, opacity }, painted);
    painted.width = 0;
    return true;
  }
  const outline = style === 'outline';
  const at = outline ? points[0]! : { x: box.x, y: box.y };
  const stroke = beginStroke(canvas, { ...options, tool: 'brush', mask: outline ? mask : inside }, at);
  if (outline) stroke.replay([...points, at].flatMap((p) => [p.x, p.y, 1]));
  else {
    const path: number[] = [];
    const row = Math.max(1, size * 0.45);
    for (let y = box.y - size / 4, back = false; y <= box.y + box.height + size / 4; y += row, back = !back) {
      const ends = [box.x - size / 2, box.x + box.width + size / 2];
      for (const x of back ? ends.reverse() : ends) path.push(x, y, 1);
    }
    stroke.replay(path);
  }
  stroke.flush();
  return true;
}
/** Paints one color through a mask. */
export function fillMask(canvas: HTMLCanvasElement, region: Uint8Array, color: string, opacity: number, mask?: Uint8Array) {
  const painted = maskCanvas(mask ? region.map((v, i) => (v * mask[i]!) / 255) : region, canvas.width, canvas.height);
  fillPixels(canvas, { color, opacity }, painted);
  painted.width = 0;
}
