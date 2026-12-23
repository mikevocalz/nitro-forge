import type { Point, Rect } from './model';

/** The brush engine. Typed arrays only, so it also runs in tests and never waits for a canvas. */
export type Tip = 'round' | 'square' | 'chalk' | 'bristle' | 'speckle' | 'cloud';
export type Grain = 'none' | 'paper' | 'canvas' | 'noise' | 'lines';
export interface Brush {
  id: string;
  name: string;
  set: string;
  tip: Tip;
  size: number; // px
  opacity: number; // ceiling for the whole stroke
  flow: number; // laid down by each dab
  hardness: number;
  roundness: number;
  angle: number; // degrees
  follow: boolean; // turn with the stroke
  spacing: number; // of the diameter
  scatter: number; // of the diameter
  sizeJitter: number;
  angleJitter: number;
  grain: Grain;
  grainDepth: number;
  grainScale: number;
  sizeLow: number; // share of the size left at no pressure
  sizeCurve: number; // exponent on pressure
  flowLow: number;
  flowCurve: number;
  taperIn: number; // in diameters
  taperOut: number;
  hueJitter: number;
  saturationJitter: number;
  lightnessJitter: number;
  jitterLength: number; // diameters over which the color drifts; 0 picks a new one for every tip
}

/** a c e / b d f, as in a canvas transform. */
export type Affine = [a: number, b: number, c: number, d: number, e: number, f: number];
export type Symmetry = { mode: 'off' | 'vertical' | 'horizontal' | 'both' | 'radial'; count: number; x: number; y: number };

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const identity: Affine = [1, 0, 0, 1, 0, 0];
const multiply = ([a, b, c, d, e, f]: Affine, [g, h, i, j, k, l]: Affine): Affine => [
  a * g + c * h,
  b * g + d * h,
  a * i + c * j,
  b * i + d * j,
  a * k + c * l + e,
  b * k + d * l + f,
];
function invert([a, b, c, d, e, f]: Affine): Affine {
  const k = 1 / (a * d - b * c);
  return [d * k, -b * k, -c * k, a * k, (c * f - d * e) * k, (b * e - a * f) * k];
}

/** One transform per copy of the stroke. `map` takes page points to the pixels being painted. */
export function symmetryArms(s: Symmetry, map: (p: Point) => Point): Affine[] {
  if (s.mode === 'off') return [identity];
  const [o, x, y] = [map({ x: 0, y: 0 }), map({ x: 1, y: 0 }), map({ x: 0, y: 1 })];
  const place: Affine = [x.x - o.x, x.y - o.y, y.x - o.x, y.y - o.y, o.x, o.y];
  const back = invert(place);
  const across: Affine = [-1, 0, 0, 1, 2 * s.x, 0];
  const down: Affine = [1, 0, 0, -1, 0, 2 * s.y];
  const turns = Math.round(clamp(s.count, 2, 32));
  const page: Affine[] =
    s.mode === 'vertical'
      ? [identity, across]
      : s.mode === 'horizontal'
        ? [identity, down]
        : s.mode === 'both'
          ? [identity, across, down, multiply(across, down)]
          : Array.from({ length: turns }, (_, i) => {
              const t = (i * Math.PI * 2) / turns;
              const [c, n] = [Math.cos(t), Math.sin(t)];
              return [c, n, -n, c, s.x - c * s.x + n * s.y, s.y - n * s.x - c * s.y];
            });
  return page.map((m) => multiply(multiply(place, m), back));
}

export function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
/** Smooth noise that repeats every `period` cells, so a texture made from it tiles. */
function noise(period: number, seed: number) {
  const next = random(seed);
  const cell = Float32Array.from({ length: period * period }, next);
  return (x: number, y: number) => {
    const ix = Math.floor(x),
      iy = Math.floor(y);
    const fx = x - ix,
      fy = y - iy;
    const u = fx * fx * (3 - 2 * fx),
      v = fy * fy * (3 - 2 * fy);
    const at = (a: number, b: number) => cell[(((b % period) + period) % period) * period + (((a % period) + period) % period)]!;
    const top = at(ix, iy) + (at(ix + 1, iy) - at(ix, iy)) * u;
    const low = at(ix, iy + 1) + (at(ix + 1, iy + 1) - at(ix, iy + 1)) * u;
    return top + (low - top) * v;
  };
}

const tipSize = 128;
type Mip = { size: number; data: Uint8Array };
const tips = new Map<Tip, Mip[]>();
/** Drawn from noise once, then halved for smaller brushes so fine tips do not shimmer. */
export function tipMaps(tip: Tip): Mip[] {
  const held = tips.get(tip);
  if (held) return held;
  const n = tipSize;
  const data = new Uint8Array(n * n);
  const next = random(tip.length * 977 + tip.charCodeAt(0));
  const coarse = noise(16, 31),
    fine = noise(64, 57);
  const dots =
    tip === 'bristle' || tip === 'speckle'
      ? Array.from({ length: tip === 'bristle' ? 74 : 38 }, () => {
          const turn = next() * Math.PI * 2,
            r = Math.sqrt(next()) * 0.9;
          return [Math.cos(turn) * r, Math.sin(turn) * r, tip === 'bristle' ? 0.035 + next() * 0.06 : 0.02 + next() ** 3 * 0.11, 0.45 + next() * 0.55];
        })
      : [];
  for (let i = 0, y = 0; y < n; y++)
    for (let x = 0; x < n; x++, i++) {
      const u = ((x + 0.5) / n) * 2 - 1,
        v = ((y + 0.5) / n) * 2 - 1;
      const d = Math.hypot(u, v);
      let a = 0;
      if (tip === 'chalk') {
        const edge = 0.74 + coarse((u + 1) * 6, (v + 1) * 6) * 0.24;
        const body = clamp((edge - d) * 14, 0, 1);
        a = body * clamp(fine((u + 1) * 20, (v + 1) * 20) * 1.9 + coarse((u + 1) * 5, (v + 1) * 5) * 0.9 - 0.75, 0, 1);
      } else if (tip === 'cloud') {
        const puff = coarse((u + 1) * 2.5, (v + 1) * 2.5) * 0.65 + fine((u + 1) * 7, (v + 1) * 7) * 0.35;
        a = clamp(1 - d, 0, 1) ** 0.8 * clamp(puff * 2.4 - 0.65, 0, 1);
      } else for (const [px, py, r, k] of dots) a = Math.max(a, clamp((r! - Math.hypot(u - px!, v - py!)) * n * 0.35, 0, 1) * k!);
      data[i] = a * 255;
    }
  const mips = [{ size: n, data }];
  for (let size = n / 2; size >= 4; size /= 2) {
    const from = mips.at(-1)!.data;
    const small = new Uint8Array(size * size);
    for (let y = 0; y < size; y++)
      for (let x = 0; x < size; x++) {
        const at = y * 2 * size * 2 + x * 2;
        small[y * size + x] = (from[at]! + from[at + 1]! + from[at + size * 2]! + from[at + size * 2 + 1]! + 2) >> 2;
      }
    mips.push({ size, data: small });
  }
  tips.set(tip, mips);
  return mips;
}

export type GrainMap = { size: number; data: Uint8Array };
const grains = new Map<string, GrainMap>();
/** How deep the surface is at each pixel, 0 for a peak. Tiles in both directions. */
export function grainMap(grain: Grain | 'wash', scale: number): GrainMap | undefined {
  if (grain === 'none') return undefined;
  const size = Math.round(256 * clamp(scale, 0.25, 4));
  const key = grain + size;
  const held = grains.get(key);
  if (held) return held;
  const data = new Uint8Array(size * size);
  const [a, b, c, d] = [noise(128, 11), noise(64, 23), noise(16, 47), noise(8, 71)];
  const each = 256 / size;
  for (let i = 0, y = 0; y < size; y++)
    for (let x = 0; x < size; x++, i++) {
      let u = x * each,
        v = y * each;
      if (grain === 'paper' || grain === 'noise') {
        // Bent by a slower noise, or the cells of the fast one line up into squares.
        const [m, n] = [b(v / 4 + 9, u / 4), b(u / 4 + 31, v / 4 + 5)];
        u += (m - 0.5) * 9;
        v += (n - 0.5) * 9;
      }
      let h: number;
      if (grain === 'paper') h = (a(u / 2, v / 2) * 0.55 + b(u / 4, v / 4) * 0.45 - 0.5) * 2.3 + 0.5;
      else if (grain === 'wash') {
        const bend = (d(v / 32, u / 32) - 0.5) * 40;
        h = (c((u + bend) / 16, (v - bend) / 16) * 0.55 + d((u - bend) / 32, (v + bend) / 32) * 0.45 - 0.5) * 2 + 0.5;
      }
      else if (grain === 'noise') h = (a(u / 2 + 7, v / 2 + 3) - 0.5) * 3.2 + 0.5;
      else if (grain === 'canvas') {
        const over = (Math.floor(u / 4) + Math.floor(v / 4)) % 2;
        const thread = Math.sin(((over ? u : v) / 4) * Math.PI) ** 2;
        h = 1 - thread * (0.72 + 0.5 * b(u / 4, v / 4));
      } else h = clamp(Math.sin(((u + v) / 8) * Math.PI) * 1.4 + 0.5 + (c(u / 16, v / 16) - 0.5) * 0.7, 0, 1);
      data[i] = clamp(h, 0, 1) * 255;
    }
  const map = { size, data };
  if (grains.size > 24) grains.clear();
  grains.set(key, map);
  return map;
}

/** Moves a color around the wheel and up or down in saturation and lightness, each from -1 to 1. */
export function shifted([r, g, b]: readonly number[], hue: number, saturation: number, lightness: number): [number, number, number] {
  const [x, y, z] = [r! / 255, g! / 255, b! / 255];
  const max = Math.max(x, y, z),
    min = Math.min(x, y, z);
  const d = max - min;
  let l = (max + min) / 2;
  let s = d ? d / (1 - Math.abs(2 * l - 1)) : 0;
  let h = !d ? 0 : max === x ? (y - z) / d : max === y ? 2 + (z - x) / d : 4 + (x - y) / d;
  h = (((h + hue * 3) % 6) + 6) % 6;
  s = clamp(s + saturation, 0, 1);
  l = clamp(l + lightness / 2, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const m = l - c / 2,
    k = c * (1 - Math.abs((h % 2) - 1));
  const out = [[c, k, 0], [k, c, 0], [0, c, k], [0, k, c], [k, 0, c], [c, 0, k]][Math.floor(h) % 6]!;
  return out.map((v) => Math.round((v + m) * 255)) as [number, number, number];
}

type Box = { left: number; top: number; right: number; bottom: number };
const emptyBox = (): Box => ({ left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity });
function grow(b: Box, left: number, top: number, right: number, bottom: number) {
  if (left < b.left) b.left = left;
  if (top < b.top) b.top = top;
  if (right > b.right) b.right = right;
  if (bottom > b.bottom) b.bottom = bottom;
}

/** Everything the stroke has covered so far, 0 to 65535 per pixel. Eight bits would stall a light airbrush. */
export class Painter {
  readonly coverage: Uint16Array;
  /** The color of each pixel's paint, r g b, when the brush varies it. */
  readonly tints: Uint8ClampedArray | undefined;
  private tip: readonly number[] = [0, 0, 0];
  private drift: (x: number, y: number) => number;
  /** The drawn path after smoothing, as x, y, pressure triples. */
  readonly path: number[] = [];
  private arms: { m: Affine; back: Affine; dirty: Box; extent: Box }[];
  private next = 0; // distance to the next dab
  private along = 0;
  private total = Infinity;
  private samples: number[] = [];
  private roll: () => number;
  constructor(
    readonly width: number,
    readonly height: number,
    readonly brush: Brush,
    readonly size: number,
    arms: Affine[] = [identity],
    private seed = 1,
    private color?: readonly number[]
  ) {
    this.coverage = new Uint16Array(width * height);
    this.arms = arms.map((m) => ({ m, back: invert(m), dirty: emptyBox(), extent: emptyBox() }));
    this.roll = random(seed);
    this.drift = noise(64, seed);
    if (color && (brush.hueJitter || brush.saturationJitter || brush.lightnessJitter)) this.tints = new Uint8ClampedArray(width * height * 3);
  }
  /** Curves through the midpoints, so a fast stroke shows no corners between samples. */
  move(x: number, y: number, pressure: number) {
    if (!Number.isFinite(x + y + pressure)) return;
    const s = this.samples;
    const n = s.length;
    if (n && s[n - 3] === x && s[n - 2] === y) return;
    s.push(x, y, clamp(pressure, 0, 1));
    if (!n) return this.line(x, y, s[2]!);
    const [px, py, pp] = [s[n - 3]!, s[n - 2]!, s[n - 1]!];
    const [mx, my, mp] = [(px + x) / 2, (py + y) / 2, (pp + s[n + 2]!) / 2];
    if (n === 3) return this.line(mx, my, mp);
    const [ax, ay, ap] = this.path.slice(-3) as [number, number, number];
    const steps = clamp(Math.ceil(Math.hypot(mx - ax, my - ay) / 4), 1, 24);
    for (let i = 1; i <= steps; i++) {
      const t = i / steps,
        k = 1 - t;
      this.line(k * k * ax + 2 * k * t * px + t * t * mx, k * k * ay + 2 * k * t * py + t * t * my, k * k * ap + 2 * k * t * pp + t * t * mp);
    }
  }
  finish() {
    const s = this.samples;
    if (s.length > 3) this.line(...(s.slice(-3) as [number, number, number]));
    if (this.along < 1) {
      // A tap is one full dab, with no direction and no taper.
      const [x, y, p] = this.path as [number, number, number];
      if (x === undefined) return;
      this.clear();
      this.path.push(x, y, p);
      this.stamp(x, y, p, 0, false);
    } else if (this.brush.taperOut) this.replay(this.path.slice());
    this.samples = [];
  }
  /** Draws another path in place of this one, with the same brush, copies and random dabs. */
  replay(path: number[]) {
    this.clear();
    let total = 0;
    for (let i = 3; i < path.length; i += 3) total += Math.hypot(path[i]! - path[i - 3]!, path[i + 1]! - path[i - 2]!);
    this.total = total;
    for (let i = 0; i < path.length; i += 3) this.line(path[i]!, path[i + 1]!, path[i + 2]!);
    this.total = Infinity;
  }
  private clear() {
    for (const arm of this.arms) {
      const { left, top, right, bottom } = arm.extent;
      for (let y = top; y < bottom; y++) this.coverage.fill(0, y * this.width + left, y * this.width + right);
      if (right > left) grow(arm.dirty, left, top, right, bottom);
    }
    this.path.length = 0;
    this.next = this.along = 0;
    this.roll = random(this.seed);
  }
  private line(x: number, y: number, p: number) {
    const path = this.path;
    const n = path.length;
    path.push(x, y, p);
    if (!n) {
      if (!this.brush.follow) this.next = this.stamp(x, y, p, 0);
      return;
    }
    const [ax, ay, ap] = [path[n - 3]!, path[n - 2]!, path[n - 1]!];
    const length = Math.hypot(x - ax, y - ay);
    if (!length) return;
    const turn = this.brush.follow ? Math.atan2(y - ay, x - ax) : 0;
    let at = this.next;
    while (at <= length) {
      const t = at / length;
      const here = this.along;
      this.along += at;
      at += this.stamp(ax + (x - ax) * t, ay + (y - ay) * t, ap + (p - ap) * t, turn);
      this.along = here;
    }
    this.next = at - length;
    this.along += length;
  }
  /** Places one dab in every arm and returns the distance to the next. */
  private stamp(x: number, y: number, pressure: number, turn: number, taper = true) {
    const b = this.brush,
      roll = this.roll;
    let size = this.size * (b.sizeLow + (1 - b.sizeLow) * pressure ** b.sizeCurve);
    if (taper) {
      const ease = (distance: number, over: number) => (over && distance < over * this.size ? Math.sin((Math.max(0.02, distance / (over * this.size)) * Math.PI) / 2) : 1);
      size *= ease(this.along, b.taperIn) * (this.total < Infinity ? ease(this.total - this.along, b.taperOut) : 1);
    }
    const step = Math.max(0.5, size * b.spacing);
    let flow = b.flow * (b.flowLow + (1 - b.flowLow) * pressure ** b.flowCurve);
    if (b.scatter) {
      const away = b.scatter * this.size;
      x += (roll() - 0.5) * 2 * away;
      y += (roll() - 0.5) * 2 * away;
    }
    if (b.sizeJitter) size *= 1 - b.sizeJitter * roll();
    const angle = turn + (b.angle * Math.PI) / 180 + (b.angleJitter ? (roll() - 0.5) * 2 * Math.PI * b.angleJitter : 0);
    if (this.tints) {
      const s = b.jitterLength && this.along / (b.jitterLength * this.size);
      const vary = (row: number) => (b.jitterLength ? clamp((this.drift(s, row * 9 + 0.5) - 0.5) * 3, -1, 1) : roll() * 2 - 1);
      this.tip = shifted(this.color!, vary(0) * b.hueJitter, vary(1) * b.saturationJitter, vary(2) * b.lightnessJitter);
    }
    let r = size / 2;
    if (r < 0.5) {
      // Thinner than a pixel: keep the pixel and lighten it.
      flow *= (r / 0.5) ** 2;
      r = 0.5;
    }
    for (const arm of this.arms) {
      const m = arm.m;
      this.dab(arm, m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5], r, angle, flow);
    }
    return step;
  }
  private dab(arm: { back: Affine; dirty: Box; extent: Box }, cx: number, cy: number, r: number, angle: number, flow: number) {
    const { coverage, width, tints } = this;
    const { tip, hardness, roundness } = this.brush;
    const plain = tip === 'round' && roundness === 1;
    const reach = (tip === 'round' ? r : r * Math.SQRT2) + 1;
    const left = Math.max(0, Math.floor(cx - reach)),
      top = Math.max(0, Math.floor(cy - reach)),
      right = Math.min(width, Math.ceil(cx + reach)),
      bottom = Math.min(this.height, Math.ceil(cy + reach));
    if (left >= right || top >= bottom || flow <= 0) return;
    grow(arm.dirty, left, top, right, bottom);
    grow(arm.extent, left, top, right, bottom);
    // Full strength up to `inner`, nothing past `outer`. At least a pixel apart, so every edge is smooth.
    const thin = plain ? 1 : roundness;
    const outer = 1 + 0.5 / (r * thin);
    const inner = Math.max(0, Math.min(hardness, outer - 1 / (r * thin)));
    const fade = 1 / (outer - inner);
    const inner2 = inner * inner,
      outer2 = outer * outer;
    if (plain) {
      const k = 1 / (r * r);
      for (let y = top; y < bottom; y++) {
        const dy = y + 0.5 - cy;
        const room = outer2 / k - dy * dy;
        if (room <= 0) continue;
        const half = Math.sqrt(room);
        const from = Math.max(left, Math.floor(cx - half)),
          to = Math.min(right, Math.ceil(cx + half));
        for (let x = from, i = y * width + from; x < to; x++, i++) {
          const dx = x + 0.5 - cx;
          const d2 = (dx * dx + dy * dy) * k;
          if (d2 >= outer2) continue;
          let a = flow;
          if (d2 > inner2) {
            const t = (outer - Math.sqrt(d2)) * fade;
            a *= t * t * (3 - 2 * t);
          }
          const c = coverage[i]!;
          coverage[i] = c + (65535 - c) * a + 0.5;
          if (tints) this.tint(i, a);
        }
      }
      return;
    }
    // Walk the tip backwards: from a pixel, through the arm, to a point on the tip.
    const [g, h, i2, j] = arm.back;
    const cos = Math.cos(angle) / r,
      sin = Math.sin(angle) / r;
    const ux = cos * g + sin * h,
      uy = cos * i2 + sin * j;
    const vx = (cos * h - sin * g) / roundness,
      vy = (cos * j - sin * i2) / roundness;
    const maps = tip === 'round' || tip === 'square' ? undefined : tipMaps(tip);
    const map = maps?.[clamp(Math.floor(Math.log2(tipSize / (2 * r))), 0, maps.length - 1)];
    const n = map?.size ?? 0,
      texels = map?.data;
    const square = tip === 'square';
    for (let y = top; y < bottom; y++) {
      const dy = y + 0.5 - cy;
      let u = (left + 0.5 - cx) * ux + dy * uy,
        v = (left + 0.5 - cx) * vx + dy * vy;
      for (let x = left, i = y * width + left; x < right; x++, i++, u += ux, v += vx) {
        let a: number;
        if (texels) {
          const tx = (u + 1) * 0.5 * n - 0.5,
            ty = (v + 1) * 0.5 * n - 0.5;
          if (tx < 0 || ty < 0 || tx >= n - 1 || ty >= n - 1) continue;
          const xi = tx | 0,
            yi = ty | 0;
          const fx = tx - xi,
            fy = ty - yi;
          const o = yi * n + xi;
          a =
            ((texels[o]! * (1 - fx) + texels[o + 1]! * fx) * (1 - fy) + (texels[o + n]! * (1 - fx) + texels[o + n + 1]! * fx) * fy) *
            0.00392156862745098;
          if (!a) continue;
        } else if (square) {
          const d = Math.max(Math.abs(u), Math.abs(v));
          if (d >= outer) continue;
          a = d <= inner ? 1 : (outer - d) * fade;
        } else {
          const d2 = u * u + v * v;
          if (d2 >= outer2) continue;
          a = 1;
          if (d2 > inner2) {
            const t = (outer - Math.sqrt(d2)) * fade;
            a = t * t * (3 - 2 * t);
          }
        }
        const c = coverage[i]!;
        coverage[i] = c + (65535 - c) * a * flow + 0.5;
        if (tints) this.tint(i, a * flow);
      }
    }
  }
  /** Lays this tip's color over what is there, by its share of the paint now on the pixel. */
  private tint(i: number, a: number) {
    const share = Math.min(1, (a * 65535) / this.coverage[i]!);
    const at = i * 3;
    for (let k = 0; k < 3; k++) this.tints![at + k] = this.tints![at + k]! + (this.tip[k]! - this.tints![at + k]!) * share;
  }
  /** The pixels changed since the last call, one box per copy of the stroke. */
  take(): Rect[] {
    const out: Rect[] = [];
    for (const arm of this.arms) {
      const { left, top, right, bottom } = arm.dirty;
      if (right > left) out.push({ x: left, y: top, width: right - left, height: bottom - top });
      arm.dirty = emptyBox();
    }
    return out;
  }
}

export interface Ink {
  tool: 'brush' | 'eraser' | 'clone';
  color: readonly number[]; // r, g, b
  opacity: number;
  prior: Uint8ClampedArray; // the whole layer before the stroke
  mask?: Uint8Array | undefined; // the selection, in layer pixels
  grain?: GrainMap | undefined;
  depth?: number;
  dx?: number; // clone: from destination to source
  dy?: number;
  tints?: Uint8ClampedArray | undefined; // a color for each pixel, in place of `color`
}
/** Blends the coverage once over the pixels from before the stroke, so opacity never builds up. */
export function composite(out: Uint8ClampedArray, rect: Rect, width: number, coverage: Uint16Array, ink: Ink) {
  const { prior, mask, opacity, tool, grain, tints } = ink;
  const [r, g, b] = ink.color as [number, number, number];
  const height = coverage.length / width;
  const depth = (ink.depth ?? 0) / 255;
  const { dx = 0, dy = 0 } = ink;
  const size = grain?.size ?? 1,
    peaks = grain?.data;
  for (let y = 0, o = 0; y < rect.height; y++) {
    const row = rect.y + y;
    let i = row * width + rect.x;
    const line = (row % size) * size;
    out.set(prior.subarray(i * 4, (i + rect.width) * 4), o);
    for (let x = rect.x; x < rect.x + rect.width; x++, i++, o += 4) {
      const c = coverage[i]!;
      if (!c) continue;
      let a = c * 1.5259021896696422e-5;
      if (peaks) {
        const t = depth * peaks[line + (x % size)]!;
        if (a <= t) continue;
        a = ((a - t) / (1 - t)) * (1 - 0.45 * t);
      }
      a *= opacity;
      if (mask) a *= mask[i]! * 0.00392156862745098;
      if (!a) continue;
      let [sr, sg, sb] = tints ? [tints[i * 3]!, tints[i * 3 + 1]!, tints[i * 3 + 2]!] : [r, g, b];
      if (tool === 'clone') {
        const sx = x - dx,
          sy = row - dy;
        if (sx < 0 || sy < 0 || sx >= width || sy >= height) continue;
        const s = (sy * width + sx) * 4;
        a *= prior[s + 3]! * 0.00392156862745098;
        if (!a) continue;
        sr = prior[s]!;
        sg = prior[s + 1]!;
        sb = prior[s + 2]!;
      }
      const under = out[o + 3]! * 0.00392156862745098 * (1 - a);
      if (tool === 'eraser') {
        out[o + 3] = under * 255;
        continue;
      }
      const all = a + under;
      out[o] = (sr * a + out[o]! * under) / all;
      out[o + 1] = (sg * a + out[o + 1]! * under) / all;
      out[o + 2] = (sb * a + out[o + 2]! * under) / all;
      out[o + 3] = all * 255;
    }
  }
}

/** Follows the pointer with a delay that grows with `amount`, then runs on to where it was lifted. */
export function stabiliser(amount: number) {
  const lag = clamp(amount, 0, 1) ** 1.6 * 150; // ms
  let first: number[] | undefined;
  let one: number[] = [],
    two: number[] = [],
    target: number[] = [],
    time = 0;
  const pull = (k: number) => {
    one = one.map((v, i) => v + (target[i]! - v) * k);
    two = two.map((v, i) => v + (one[i]! - v) * k);
    return two as [number, number, number];
  };
  return {
    push(x: number, y: number, pressure: number, at: number): [number, number, number] {
      target = [x, y, pressure];
      if (!first || !lag) {
        first = one = two = target;
        time = at;
        return [x, y, pressure];
      }
      // Pointer rates differ. A long pause must not make the line jump.
      const elapsed = clamp(at - time, 1, 32);
      time = at;
      return pull(1 - Math.exp(-elapsed / lag));
    },
    finish(): [number, number, number][] {
      const tail: [number, number, number][] = [];
      if (!lag || !first) return tail;
      for (let i = 0; i < 40 && Math.hypot(two[0]! - target[0]!, two[1]! - target[1]!) > 0.75; i++) tail.push(pull(0.42));
      tail.push(target as [number, number, number]);
      return tail;
    },
  };
}

/** The tip's outline in its own space, -1 to 1, for the hover preview. */
export function tipOutline(b: Pick<Brush, 'tip'>): string {
  if (b.tip === 'round') return 'M-1 0A1 1 0 1 0 1 0A1 1 0 1 0 -1 0Z';
  if (b.tip === 'square') return 'M-1 -1H1V1H-1Z';
  const map = tipMaps(b.tip)[2]!;
  const n = map.size;
  const on = (x: number, y: number) => x >= 0 && y >= 0 && x < n && y < n && map.data[y * n + x]! > 60;
  const at = (v: number) => +((v / n) * 2 - 1).toFixed(3);
  let d = '';
  for (let y = 0; y <= n; y++)
    for (let x = 0; x <= n; x++) {
      if (on(x, y) !== on(x, y - 1)) d += `M${at(x)} ${at(y)}H${at(x + 1)}`;
      if (on(x, y) !== on(x - 1, y)) d += `M${at(x)} ${at(y)}V${at(y + 1)}`;
    }
  return d;
}
