/// <reference lib="dom" />
import type { Layer } from './model';

/** One setting: its label, range and neutral value. The renderer clamps to the range. */
export type Setting = { key: string; label: string; min: number; max: number; step: number; start: number };
export type AdjustType =
  | 'exposure'
  | 'levels'
  | 'curves'
  | 'whiteBalance'
  | 'hsl'
  | 'vibrance'
  | 'colorBalance'
  | 'blackWhite'
  | 'gradientMap'
  | 'posterize'
  | 'threshold'
  | 'invert'
  | 'blur'
  | 'sharpen'
  | 'vignette';
export type Adjustment = { type: AdjustType; values: Record<string, number> };

const set = (key: string, label: string, min: number, max: number, start = 0, step = 1): Setting => ({
  key,
  label,
  min,
  max,
  start,
  step,
});
/** Heights of the tone curve at five even stops, from black to white. */
export const curveStops = [0, 63.75, 127.5, 191.25, 255];
export const adjustments: Record<AdjustType, { label: string; settings: Setting[] }> = {
  levels: {
    label: 'Levels',
    settings: [
      set('black', 'Black point', 0, 254),
      set('white', 'White point', 1, 255, 255),
      set('gamma', 'Gamma', 0.1, 5, 1, 0.01),
      set('outBlack', 'Output black', 0, 255),
      set('outWhite', 'Output white', 0, 255, 255),
    ],
  },
  curves: {
    label: 'Curves',
    settings: ['Black', 'Shadows', 'Midtones', 'Highlights', 'White'].map((label, i) =>
      set('p' + i, label, 0, 255, curveStops[i])
    ),
  },
  exposure: {
    label: 'Exposure',
    settings: [set('stops', 'Exposure', -5, 5, 0, 0.05), set('contrast', 'Contrast', -100, 100), set('brightness', 'Brightness', -100, 100)],
  },
  whiteBalance: { label: 'White balance', settings: [set('warmth', 'Warmth', -100, 100), set('tint', 'Tint', -100, 100)] },
  hsl: {
    label: 'HSL',
    settings: [set('hue', 'Hue', -180, 180), set('saturation', 'Saturation', -100, 100), set('lightness', 'Lightness', -100, 100)],
  },
  vibrance: { label: 'Vibrance', settings: [set('vibrance', 'Vibrance', -100, 100), set('saturation', 'Saturation', -100, 100)] },
  colorBalance: {
    label: 'Color balance',
    settings: ['Shadows', 'Midtones', 'Highlights'].flatMap((range, i) =>
      ['cyan – red', 'magenta – green', 'yellow – blue'].map((pair, k) => set('rgb'[k]! + i, range + ' ' + pair, -100, 100))
    ),
  },
  blackWhite: {
    label: 'Black & white',
    settings: [set('red', 'Reds', -200, 300, 30), set('green', 'Greens', -200, 300, 59), set('blue', 'Blues', -200, 300, 11)],
  },
  gradientMap: { label: 'Gradient map', settings: [] },
  posterize: { label: 'Posterize', settings: [set('levels', 'Levels', 2, 32, 5)] },
  threshold: { label: 'Threshold', settings: [set('level', 'Level', 1, 255, 128)] },
  invert: { label: 'Invert', settings: [] },
  blur: { label: 'Gaussian blur', settings: [set('radius', 'Radius', 0, 100, 8, 0.5)] },
  sharpen: { label: 'Sharpen', settings: [set('amount', 'Amount', 0, 300, 80), set('radius', 'Radius', 0.5, 20, 2, 0.5)] },
  vignette: { label: 'Vignette', settings: [set('amount', 'Amount', -100, 100, -45), set('size', 'Size', 0, 100, 40)] },
};
/** These read neighbouring pixels, so they need the canvas and its scale. */
export const spatial = (type: AdjustType) => type === 'blur' || type === 'sharpen' || type === 'vignette';

export const setting = (a: Adjustment, s: Setting) => Math.min(s.max, Math.max(s.min, a.values[s.key] ?? s.start));
function read(a: Adjustment) {
  return Object.fromEntries(adjustments[a.type].settings.map((s) => [s.key, setting(a, s)])) as Record<string, number>;
}

/** Monotone cubic through the five stops, so the curve never overshoots between them. */
export function toneCurve(heights: number[]) {
  const gap = curveStops[1]!;
  const slope = heights.slice(1).map((h, i) => (h - heights[i]!) / gap);
  const tangent = heights.map((_, i) => {
    const a = slope[i - 1],
      b = slope[i];
    if (a === undefined) return b!;
    if (b === undefined) return a;
    return a * b <= 0 ? 0 : (2 * a * b) / (a + b);
  });
  return (x: number) => {
    const i = Math.min(3, Math.floor(x / gap));
    const t = (x - curveStops[i]!) / gap;
    return (
      (2 * t ** 3 - 3 * t ** 2 + 1) * heights[i]! +
      (t ** 3 - 2 * t ** 2 + t) * gap * tangent[i]! +
      (3 * t ** 2 - 2 * t ** 3) * heights[i + 1]! +
      (t ** 3 - t ** 2) * gap * tangent[i + 1]!
    );
  };
}

const table = (f: (value: number) => number) => Uint8ClampedArray.from({ length: 256 }, (_, i) => f(i));
const luma = (r: number, g: number, b: number) => r * 0.2126 + g * 0.7152 + b * 0.0722;
const hexChannels = (color: string) => [1, 3, 5].map((i) => parseInt(color.slice(i, i + 2), 16));

/** Changes the pixels in place. Alpha is untouched. `ends` are the two gradient map colors. */
export function adjustColors(data: Uint8ClampedArray, a: Adjustment, ends: [string, string] = ['#000000', '#ffffff']) {
  const v = read(a);
  const each = (f: (i: number, r: number, g: number, b: number) => void) => {
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) f(i, data[i]!, data[i + 1]!, data[i + 2]!);
  };
  const lookup = (r: Uint8ClampedArray, g = r, b = r) =>
    each((i, x, y, z) => {
      data[i] = r[x]!;
      data[i + 1] = g[y]!;
      data[i + 2] = b[z]!;
    });
  const paint = (i: number, r: number, g: number, b: number) => {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
  };
  switch (a.type) {
    case 'levels': {
      const span = Math.max(1, v.white! - v.black!);
      return lookup(
        table((x) => {
          const t = Math.min(1, Math.max(0, (x - v.black!) / span)) ** (1 / v.gamma!);
          return v.outBlack! + t * (v.outWhite! - v.outBlack!);
        })
      );
    }
    case 'curves':
      return lookup(table(toneCurve([v.p0!, v.p1!, v.p2!, v.p3!, v.p4!])));
    case 'exposure': {
      const gain = 2 ** v.stops!;
      const contrast = v.contrast! < 0 ? 1 + v.contrast! / 100 : 1 + (v.contrast! / 100) * 2;
      // Exposure is light, so it is applied in linear space.
      return lookup(
        table((x) => {
          const lit = 255 * Math.min(1, (x / 255) ** 2.2 * gain) ** (1 / 2.2);
          return (lit - 127.5) * contrast + 127.5 + v.brightness! * 1.275;
        })
      );
    }
    case 'whiteBalance': {
      const warm = v.warmth! / 100,
        tint = v.tint! / 100;
      return lookup(
        table((x) => x * (1 + warm * 0.28 + tint * 0.08)),
        table((x) => x * (1 - tint * 0.2)),
        table((x) => x * (1 - warm * 0.32 + tint * 0.08))
      );
    }
    case 'colorBalance': {
      const weights = [(t: number) => (1 - t) ** 2, (t: number) => 4 * t * (1 - t) * 0.75, (t: number) => t ** 2];
      const channel = (name: string) =>
        table((x) => x + weights.reduce((sum, w, k) => sum + w(x / 255) * v[name + k]! * 0.8, 0));
      return lookup(channel('r'), channel('g'), channel('b'));
    }
    case 'posterize':
      return lookup(table((x) => (Math.round((x / 255) * (v.levels! - 1)) / (v.levels! - 1)) * 255));
    case 'invert':
      return lookup(table((x) => 255 - x));
    case 'threshold':
      return each((i, r, g, b) => {
        const on = luma(r, g, b) >= v.level! ? 255 : 0;
        paint(i, on, on, on);
      });
    case 'blackWhite':
      return each((i, r, g, b) => {
        const gray = (r * v.red! + g * v.green! + b * v.blue!) / 100;
        paint(i, gray, gray, gray);
      });
    case 'gradientMap': {
      const [from, to] = ends.map(hexChannels);
      const ramp = [0, 1, 2].map((k) => table((x) => from![k]! + ((to![k]! - from![k]!) * x) / 255));
      return each((i, r, g, b) => {
        const at = Math.round(luma(r, g, b));
        paint(i, ramp[0]![at]!, ramp[1]![at]!, ramp[2]![at]!);
      });
    }
    case 'vibrance':
      return each((i, r, g, b) => {
        const gray = luma(r, g, b);
        const color = (Math.max(r, g, b) - Math.min(r, g, b)) / 255;
        // Vibrance moves muted colors most and leaves strong ones alone.
        const k = 1 + v.saturation! / 100 + (v.vibrance! / 100) * (1 - color);
        paint(i, gray + (r - gray) * k, gray + (g - gray) * k, gray + (b - gray) * k);
      });
    case 'hsl': {
      const turn = v.hue! / 60,
        s = v.saturation! / 100,
        l = v.lightness! / 100;
      return each((i, r, g, b) => {
        const max = Math.max(r, g, b),
          min = Math.min(r, g, b);
        const chroma = max - min;
        let h = !chroma ? 0 : max === r ? (g - b) / chroma : max === g ? 2 + (b - r) / chroma : 4 + (r - g) / chroma;
        h = (((h + turn) % 6) + 6) % 6;
        const mid = (max + min) / 2;
        const room = 255 - Math.abs(2 * mid - 255);
        const c = Math.min(room, s <= 0 ? chroma * (1 + s) : chroma + (room - chroma) * s * (chroma / Math.max(1, room)) * 2);
        const x = c * (1 - Math.abs((h % 2) - 1)),
          m = mid - c / 2;
        const rgb = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.floor(h) % 6]!;
        const out = rgb.map((n) => (l < 0 ? (n + m) * (1 + l) : n + m + (255 - n - m) * l));
        paint(i, out[0]!, out[1]!, out[2]!);
      });
    }
  }
}

/**
 * Runs an adjustment over everything already on the canvas, using the layer's opacity and blend mode.
 * `mask` has the canvas's size; its alpha says how much of the adjustment each pixel takes.
 */
export function applyAdjustment(canvas: HTMLCanvasElement, l: Layer, scale: number, copy: () => HTMLCanvasElement, mask?: HTMLCanvasElement) {
  const a = l.adjust;
  if (!a || !l.opacity) return;
  const ctx = canvas.getContext('2d')!;
  const { width, height } = canvas;
  const before = ctx.getImageData(0, 0, width, height);
  const work = copy();
  const at = work.getContext('2d')!;
  const v = read(a);
  if (a.type === 'blur' || a.type === 'sharpen') {
    at.save();
    at.globalCompositeOperation = 'copy';
    at.filter = `blur(${v.radius! * scale}px)`;
    at.drawImage(canvas, 0, 0);
    at.restore();
  } else {
    at.globalCompositeOperation = 'copy';
    at.drawImage(canvas, 0, 0);
    at.globalCompositeOperation = 'source-over';
  }
  let after = at.getImageData(0, 0, width, height);
  const src = before.data;
  if (a.type === 'sharpen') {
    const k = v.amount! / 100;
    for (let i = 0; i < src.length; i += 4)
      for (let c = 0; c < 3; c++) after.data[i + c] = src[i + c]! + (src[i + c]! - after.data[i + c]!) * k;
  } else if (a.type === 'vignette') {
    const inner = v.size! / 100;
    for (let i = 0, y = 0; y < height; y++)
      for (let x = 0; x < width; x++, i += 4) {
        const d = Math.hypot((x / width) * 2 - 1, (y / height) * 2 - 1) / Math.SQRT2;
        const t = Math.min(1, Math.max(0, (d - inner * 0.7) / (1.02 - inner * 0.7)));
        const k = (t * t * (3 - 2 * t) * v.amount!) / 100;
        for (let c = 0; c < 3; c++) after.data[i + c] = k < 0 ? src[i + c]! * (1 + k) : src[i + c]! + (255 - src[i + c]!) * k;
      }
  } else if (a.type !== 'blur') adjustColors(after.data, a, [l.fill, l.gradient?.end ?? '#ffffff']);

  if (l.blend !== 'source-over') {
    at.putImageData(after, 0, 0);
    const mixed = copy();
    const mix = mixed.getContext('2d')!;
    mix.drawImage(canvas, 0, 0);
    mix.globalCompositeOperation = l.blend;
    mix.drawImage(work, 0, 0);
    after = mix.getImageData(0, 0, width, height);
    mixed.width = 0;
  }
  // Only a blur may spread past the edges of the artwork.
  const channels = a.type === 'blur' ? 4 : 3;
  const o = l.opacity;
  const cover = mask?.getContext('2d')!.getImageData(0, 0, width, height).data;
  for (let i = 0; i < src.length; i += 4) {
    const k = cover ? (o * cover[i + 3]!) / 255 : o;
    if (k) for (let c = 0; c < channels; c++) src[i + c] = src[i + c]! + (after.data[i + c]! - src[i + c]!) * k;
  }
  ctx.putImageData(before, 0, 0);
  work.width = 0;
}
