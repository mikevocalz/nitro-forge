import { layer, page, type Layer, type Page, type Point, type Project, type Rect, type RenderPage } from './model';
import { dimensions } from './core.web';
import { isolate, surface } from './render.web';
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

export interface BrushOptions {
  tool: 'brush' | 'eraser' | 'clone';
  color: string;
  size: number;
  opacity: number;
  hardness?: number;
  selection?: Rect | undefined;
  cloneSource?: Point | undefined;
}

/** Accumulate coverage, then blend once against the pre-stroke pixels. This
 * keeps opacity independent of event frequency and the clone source stable. */
export function beginStroke(canvas: HTMLCanvasElement, options: BrushOptions, point: Point, pressure = 1) {
  const { tool, cloneSource } = options;
  if (tool === 'clone' && !cloneSource) throw new Error('Set a clone source first.');
  const clip = bounds(canvas, options.selection);
  const diameter = clamp(options.size, 1, 4096);
  const hard = clamp(options.hardness ?? 1, 0, 1);
  const opacity = clamp(options.opacity, 0, 1);
  const dst = context(canvas);
  const prior = surface(canvas.width, canvas.height);
  context(prior).drawImage(canvas, 0, 0);
  const coverage = surface(canvas.width, canvas.height);
  const paint = context(coverage);
  // Clone color must never be baked back into the coverage mask. Sampling a
  // translucent source twice would otherwise multiply its alpha on each move.
  const transfer = tool === 'clone' ? surface(1, 1) : undefined;
  const dx = Math.round(point.x - (cloneSource?.x ?? point.x));
  const dy = Math.round(point.y - (cloneSource?.y ?? point.y));
  let previous = point;
  let strength = clamp(pressure, 0, 1);
  let ended = false;

  function move(next: Point, pressure = 1) {
    if (ended || !Number.isFinite(next.x) || !Number.isFinite(next.y)) return;
    const force = clamp(pressure, 0, 1);
    const pad = Math.ceil(diameter / 2) + 1;
    const x = Math.max(clip.x, Math.floor(Math.min(previous.x, next.x)) - pad);
    const y = Math.max(clip.y, Math.floor(Math.min(previous.y, next.y)) - pad);
    const w = Math.min(clip.x + clip.width, Math.ceil(Math.max(previous.x, next.x)) + pad) - x;
    const h = Math.min(clip.y + clip.height, Math.ceil(Math.max(previous.y, next.y)) + pad) - y;
    if (w > 0 && h > 0) {
      const vx = next.x - previous.x,
        vy = next.y - previous.y;
      const spacing = Math.max(0.5, diameter * 0.15 * Math.min(strength, force));
      const steps = clamp(Math.ceil(Math.hypot(vx, vy) / spacing), 1, 65536);
      for (let i = 1; i <= steps; i++) {
        const ratio = i / steps;
        const px = previous.x + vx * ratio,
          py = previous.y + vy * ratio;
        const radius = Math.max(0.5, (diameter * (strength + (force - strength) * ratio)) / 2);
        if (hard < 1) {
          const fade = paint.createRadialGradient(px, py, radius * hard, px, py, radius);
          fade.addColorStop(0, options.color);
          fade.addColorStop(1, /^#[\da-f]{6}$/i.test(options.color) ? options.color + '00' : 'transparent');
          paint.fillStyle = fade;
        } else paint.fillStyle = options.color;
        paint.beginPath();
        paint.arc(px, py, radius, 0, Math.PI * 2);
        paint.fill();
      }
      if (transfer) {
        if (w > transfer.width || h > transfer.height) {
          transfer.width = w;
          transfer.height = h;
        }
        const staging = context(transfer);
        staging.globalCompositeOperation = 'copy';
        staging.drawImage(coverage, x, y, w, h, 0, 0, w, h);
        staging.globalCompositeOperation = 'source-in';
        staging.drawImage(prior, dx - x, dy - y);
      }
      dst.save();
      dst.clearRect(x, y, w, h);
      dst.drawImage(prior, x, y, w, h, x, y, w, h);
      dst.globalCompositeOperation = tool === 'eraser' ? 'destination-out' : 'source-over';
      dst.globalAlpha = opacity;
      if (transfer) dst.drawImage(transfer, 0, 0, w, h, x, y, w, h);
      else dst.drawImage(coverage, x, y, w, h, x, y, w, h);
      dst.restore();
    }
    previous = next;
    strength = force;
  }
  move(point, pressure);
  return {
    move,
    end() {
      ended = true;
      prior.width = coverage.width = 0;
      if (transfer) transfer.width = 0;
    },
  };
}

export function sampleColor(canvas: HTMLCanvasElement, point: Point) {
  const x = clamp(Math.floor(point.x), 0, canvas.width - 1);
  const y = clamp(Math.floor(point.y), 0, canvas.height - 1);
  const pixel = context(canvas).getImageData(x, y, 1, 1).data;
  // Transparent pixels have no visible fill. Discarding their alpha would
  // silently give the next shape an opaque black fill.
  if (pixel[3] === 0) return null;
  return '#' + Array.from(pixel.subarray(0, 3), (value) => value.toString(16).padStart(2, '0')).join('');
}

/** A four-connected scanline fill. Mark a span when discovered, so even
 * colors within tolerance of the seed cannot cause the search to loop. */
export function floodFill(
  canvas: HTMLCanvasElement,
  point: Point,
  color: string,
  tolerance = 24,
  selection?: Rect
) {
  if (!/^#[\da-f]{6}$/i.test(color)) throw new Error('Choose a solid fill color.');
  const { x, y, width, height } = bounds(canvas, selection);
  const sx = Math.floor(point.x) - x,
    sy = Math.floor(point.y) - y;
  if (sx < 0 || sy < 0 || sx >= width || sy >= height) return false;
  const ctx = context(canvas);
  const image = ctx.getImageData(x, y, width, height);
  const pixels = image.data;
  const start = sy * width + sx;
  const seed = pixels.slice(start * 4, start * 4 + 4);
  const fill = [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16)).concat(255);
  const seen = new Uint8Array(width * height);
  const stack = [start];
  const distance = clamp(tolerance, 0, 255);
  let changed = false;
  function matches(index: number) {
    if (seen[index]) return false;
    for (let k = 0; k < 4; k++) if (Math.abs(pixels[index * 4 + k]! - seed[k]!) > distance) return false;
    return true;
  }
  while (stack.length) {
    const at = stack.pop()!;
    if (!matches(at)) continue;
    const left = at - (at % width),
      right = left + width;
    let pos = at,
      above = false,
      below = false;
    while (pos > left && matches(pos - 1)) pos--;
    for (; pos < right && matches(pos); pos++) {
      seen[pos] = 1;
      for (let c = 0; c < 4; c++) {
        const offset = pos * 4 + c;
        if (pixels[offset] !== fill[c]) changed = true;
        pixels[offset] = fill[c]!;
      }
      const up = pos >= width && matches(pos - width);
      const down = pos + width < seen.length && matches(pos + width);
      if (up && !above) stack.push(pos - width);
      if (down && !below) stack.push(pos + width);
      above = up;
      below = down;
    }
  }
  if (changed) ctx.putImageData(image, x, y);
  return changed;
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
