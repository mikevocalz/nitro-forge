import type { Rect } from './model';

/** A page-sized alpha mask, 0 outside to 255 inside. Never changed once made: every edit returns a new one. */
export interface Selection {
  readonly width: number;
  readonly height: number;
  readonly data: Uint8Array;
  readonly box: Rect; // the smallest box around everything selected
}
export type SelectMode = 'new' | 'add' | 'subtract' | 'intersect';

/** Undefined when nothing is selected, so "no selection" has one meaning everywhere. */
export function selection(width: number, height: number, data: Uint8Array): Selection | undefined {
  let left = width,
    right = -1,
    top = -1,
    bottom = -1;
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let x = 0;
    while (x < width && !data[row + x]) x++;
    if (x === width) continue;
    if (top < 0) top = y;
    bottom = y;
    if (x < left) left = x;
    x = width - 1;
    while (x > right && !data[row + x]) x--;
    if (x > right) right = x;
  }
  return top < 0 ? undefined : { width, height, data, box: { x: left, y: top, width: right - left + 1, height: bottom - top + 1 } };
}
export const everything = (width: number, height: number) => selection(width, height, new Uint8Array(width * height).fill(255))!;

export function combine(before: Selection | undefined, shape: Selection | undefined, mode: SelectMode): Selection | undefined {
  if (mode === 'new' || !before) return mode === 'subtract' || mode === 'intersect' ? undefined : shape;
  if (!shape) return mode === 'intersect' ? undefined : before;
  const a = before.data,
    b = shape.data;
  const out = a.slice();
  if (mode === 'add') for (let i = 0; i < out.length; i++) out[i] = Math.max(a[i]!, b[i]!);
  else if (mode === 'subtract') for (let i = 0; i < out.length; i++) out[i] = Math.min(a[i]!, 255 - b[i]!);
  else for (let i = 0; i < out.length; i++) out[i] = Math.min(a[i]!, b[i]!);
  return selection(before.width, before.height, out);
}

export function inverted(s: Selection) {
  const data = new Uint8Array(s.data.length);
  for (let i = 0; i < data.length; i++) data[i] = 255 - s.data[i]!;
  return selection(s.width, s.height, data);
}

function padded(s: Selection, by: number): Rect {
  const x = Math.max(0, s.box.x - by),
    y = Math.max(0, s.box.y - by);
  return { x, y, width: Math.min(s.width, s.box.x + s.box.width + by) - x, height: Math.min(s.height, s.box.y + s.box.height + by) - y };
}

/** Squared distance to the nearest zero, one line at a time (Felzenszwalb and Huttenlocher). */
function distances(f: Float32Array, n: number, d: Float32Array, v: Int32Array, z: Float32Array) {
  let k = 0;
  v[0] = 0;
  z[0] = -Infinity;
  z[1] = Infinity;
  for (let q = 1; q < n; q++) {
    let s: number;
    do {
      const r = v[k]!;
      s = (f[q]! + q * q - (f[r]! + r * r)) / (2 * q - 2 * r);
    } while (s <= z[k]! && --k > -1);
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = Infinity;
  }
  for (let q = 0, i = 0; q < n; q++) {
    while (z[i + 1]! < q) i++;
    const r = v[i]!;
    d[q] = (q - r) * (q - r) + f[r]!;
  }
}

/** Moves the edge outward by `by` pixels, or inward when it is negative. The page border never eats in. */
export function resized(s: Selection, by: number): Selection | undefined {
  const reach = Math.abs(by);
  if (!reach) return s;
  const { x: ox, y: oy, width: w, height: h } = padded(s, Math.ceil(reach) + 1);
  const field = new Float32Array(w * h);
  const far = 1e12;
  const grows = by > 0;
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const a = s.data[(y + oy) * s.width + x + ox]! / 255;
      const near = grows ? a : 1 - a;
      // A half-covered pixel sits half a pixel away from the edge it belongs to.
      field[i] = near >= 0.5 ? (1 - near) ** 2 : near > 0 ? (1 - near) ** 2 : far;
    }
  const n = Math.max(w, h);
  const line = new Float32Array(n),
    out = new Float32Array(n),
    v = new Int32Array(n),
    z = new Float32Array(n + 1);
  for (let x = 0; x < w; x++) {
    for (let y = 0; y < h; y++) line[y] = field[y * w + x]!;
    distances(line, h, out, v, z);
    for (let y = 0; y < h; y++) field[y * w + x] = out[y]!;
  }
  for (let y = 0; y < h; y++) {
    line.set(field.subarray(y * w, (y + 1) * w));
    distances(line, w, out, v, z);
    field.set(out.subarray(0, w), y * w);
  }
  const data = grows ? new Uint8Array(s.data.length) : s.data.slice();
  for (let y = 0, i = 0; y < h; y++)
    for (let x = 0; x < w; x++, i++) {
      const cover = Math.min(1, Math.max(0, reach + 1 - Math.sqrt(field[i]!)));
      const at = (y + oy) * s.width + x + ox;
      data[at] = grows ? Math.max(s.data[at]!, Math.round(cover * 255)) : Math.min(s.data[at]!, Math.round((1 - cover) * 255));
    }
  return selection(s.width, s.height, data);
}

/** Three box blurs, close to a Gaussian. Past the page the edge pixel repeats, so a full page stays full. */
export function feathered(s: Selection, radius: number): Selection | undefined {
  if (radius <= 0) return s;
  const { x: ox, y: oy, width: w, height: h } = padded(s, Math.ceil(radius * 2) + 2);
  let from = new Float32Array(w * h),
    to = new Float32Array(w * h);
  for (let y = 0; y < h; y++) {
    const at = (y + oy) * s.width + ox;
    for (let x = 0; x < w; x++) from[y * w + x] = s.data[at + x]!;
  }
  const r = Math.max(1, Math.round((Math.sqrt(4 * (radius / 1.6) ** 2 + 1) - 1) / 2));
  const blur = (count: number, length: number, step: number, next: number) => {
    const k = 1 / (2 * r + 1);
    for (let i = 0; i < count; i++) {
      const start = i * next;
      const last = start + (length - 1) * step;
      let sum = from[start]! * (r + 1);
      for (let j = 1; j <= r; j++) sum += from[Math.min(last, start + j * step)]!;
      for (let j = 0, at = start; j < length; j++, at += step) {
        to[at] = sum * k;
        sum += (j + r + 1 < length ? from[at + (r + 1) * step]! : from[last]!) - (j - r >= 0 ? from[at - r * step]! : from[start]!);
      }
    }
    [from, to] = [to, from];
  };
  for (let i = 0; i < 3; i++) {
    blur(h, w, 1, w);
    blur(w, h, w, 1);
  }
  const data = new Uint8Array(s.data.length);
  for (let y = 0; y < h; y++) {
    const at = (y + oy) * s.width + ox;
    for (let x = 0; x < w; x++) data[at + x] = from[y * w + x]! + 0.5;
  }
  return selection(s.width, s.height, data);
}

/**
 * Pixels like the one at `x`, `y`: each channel within `tolerance`. Contiguous walks out from the
 * start in four directions; otherwise the whole picture is searched. `inside` keeps it to a selection.
 */
export function similar(
  pixels: Uint8ClampedArray,
  width: number,
  height: number,
  x: number,
  y: number,
  tolerance: number,
  contiguous = true,
  inside?: Uint8Array
): Uint8Array | undefined {
  if (x < 0 || y < 0 || x >= width || y >= height) return undefined;
  const start = y * width + x;
  if (inside && !inside[start]) return undefined;
  const [r, g, b, a] = pixels.subarray(start * 4, start * 4 + 4) as unknown as [number, number, number, number];
  const out = new Uint8Array(width * height);
  const near = (i: number) => {
    const k = i * 4;
    return (
      Math.abs(pixels[k + 3]! - a) <= tolerance &&
      // Clear pixels have no color to compare.
      ((!a && !pixels[k + 3]) ||
        (Math.abs(pixels[k]! - r) <= tolerance && Math.abs(pixels[k + 1]! - g) <= tolerance && Math.abs(pixels[k + 2]! - b) <= tolerance)) &&
      (!inside || inside[i]! > 0)
    );
  };
  if (!contiguous) {
    for (let i = 0; i < out.length; i++) if (near(i)) out[i] = 255;
    return out;
  }
  const open = (i: number) => !out[i] && near(i);
  const stack = [start];
  while (stack.length) {
    let at = stack.pop()!;
    if (!open(at)) continue;
    const left = at - (at % width),
      right = left + width;
    while (at > left && open(at - 1)) at--;
    let above = false,
      below = false;
    for (; at < right && open(at); at++) {
      out[at] = 255;
      const up = at >= width && open(at - width);
      const down = at + width < out.length && open(at + width);
      if (up && !above) stack.push(at - width);
      if (down && !below) stack.push(at + width);
      above = up;
      below = down;
    }
  }
  return out;
}

/** Gives a hard-edged mask a one-pixel ramp. Pixels away from an edge keep their value. */
export function smoothed(data: Uint8Array, width: number, height: number) {
  const out = data.slice();
  for (let y = 0; y < height; y++) {
    const up = y ? -width : 0,
      down = y < height - 1 ? width : 0;
    for (let x = 0, i = y * width; x < width; x++, i++) {
      const l = x ? -1 : 0,
        r = x < width - 1 ? 1 : 0;
      const sides = data[i + l]! + data[i + r]! + data[i + up]! + data[i + down]!;
      const own = data[i]!;
      if (sides === own * 4) continue;
      const corners = data[i + up + l]! + data[i + up + r]! + data[i + down + l]! + data[i + down + r]!;
      out[i] = (own * 4 + sides * 2 + corners + 8) >> 4;
    }
  }
  return out;
}

/** Undo keeps many selections, and most are flat. Runs of equal bytes take three to five bytes each. */
export function pack(s: Selection) {
  const runs: number[] = [];
  const { data } = s;
  for (let i = 0; i < data.length; ) {
    const v = data[i]!;
    let j = i + 1;
    while (j < data.length && data[j] === v) j++;
    runs.push(v, j - i);
    i = j;
  }
  return { width: s.width, height: s.height, runs: Uint32Array.from(runs) };
}
export function unpack(p: ReturnType<typeof pack>) {
  const data = new Uint8Array(p.width * p.height);
  for (let i = 0, at = 0; i < p.runs.length; i += 2) data.fill(p.runs[i]!, at, (at += p.runs[i + 1]!));
  return selection(p.width, p.height, data);
}

export type View = { x: number; y: number; scale: number; width: number; height: number };
export type Look = 'outline' | 'red' | 'mask';
/** Paints the selection for a window onto the page. Outline returns its edge pixels, to be animated. */
export function drawSelection(s: Selection, view: View, look: Look, out: Uint8ClampedArray): Int32Array | undefined {
  const { width, height } = view;
  const columns = Int32Array.from({ length: width + 1 }, (_, x) => {
    const at = Math.floor((x - 0.5 - view.x) / view.scale);
    return at >= 0 && at < s.width ? at : -1;
  });
  // One column to the left and one row above, so an edge is found by looking back once.
  const row = (y: number) => {
    const at = Math.floor((y + 0.5 - view.y) / view.scale);
    return at >= 0 && at < s.height ? at * s.width : -1;
  };
  if (look === 'outline') {
    const edge: number[] = [];
    let above = new Uint8Array(width + 1),
      now = new Uint8Array(width + 1);
    for (let y = -1; y < height; y++) {
      const base = row(y);
      if (base < 0) now.fill(0);
      else for (let x = 0; x <= width; x++) now[x] = columns[x]! >= 0 && s.data[base + columns[x]!]! >= 128 ? 1 : 0;
      if (y >= 0) for (let x = 0; x < width; x++) if (now[x + 1] !== now[x] || now[x + 1] !== above[x + 1]) edge.push(y * width + x);
      [above, now] = [now, above];
    }
    return Int32Array.from(edge);
  }
  for (let y = 0, o = 0; y < height; y++) {
    const base = row(y);
    for (let x = 0; x < width; x++, o += 4) {
      const at = columns[x + 1]!;
      if (base < 0 || at < 0) continue;
      const a = s.data[base + at]!;
      if (look === 'mask') {
        out[o] = out[o + 1] = out[o + 2] = a;
        out[o + 3] = 255;
      } else {
        out[o] = 235;
        out[o + 1] = 32;
        out[o + 2] = 48;
        out[o + 3] = (255 - a) * 0.55;
      }
    }
  }
  return undefined;
}
