import { describe, expect, it } from 'vitest';
import { Painter, composite, shifted, grainMap, stabiliser, symmetryArms, tipMaps, tipOutline, type Brush } from './brush';
import { builtIn, defaultBrush, readBrush, readBrushes, sets, writeBrushes } from './brushes';
import { fitShape } from './shape-fit';
import { builtInPresets, currentSteps, presetLayers, readPreset } from './looks';
import { adjustments } from './adjust';

const hard: Brush = { ...defaultBrush, hardness: 1 };
const [w, h] = [120, 80];
const total = (p: Painter) => p.coverage.reduce((n, v) => n + v, 0) / 65535;
function stroke(brush: Brush, size: number, points: number[][], arms?: Parameters<typeof symmetryArms>, seed?: number) {
  const p = new Painter(w, h, brush, size, arms && symmetryArms(...arms), seed);
  for (const [x, y, force = 1] of points) p.move(x!, y!, force);
  p.finish();
  return p;
}
const same = (p: { x: number; y: number }) => p;

describe('brush engine', () => {
  it('covers a disc of the right area with a smooth edge', () => {
    const p = stroke(hard, 20, [[60, 40]]);
    expect(Math.abs(total(p) - Math.PI * 100)).toBeLessThan(4);
    expect(p.coverage[40 * w + 60]).toBe(65535);
    expect(p.coverage.some((v) => v > 0 && v < 65535)).toBe(true);
  });
  it('draws an even band and reports only what it changed', () => {
    const p = stroke(hard, 10, [[20, 40], [60, 40], [100, 40]]);
    expect(Math.abs(total(p) - (800 + Math.PI * 25))).toBeLessThan(12);
    const [box] = p.take();
    expect(box!.x).toBeGreaterThanOrEqual(13);
    expect(box!.height).toBeLessThanOrEqual(14);
    expect(p.take()).toEqual([]);
  });
  it('lets pressure change size and flow along its own curve', () => {
    const light = stroke({ ...hard, sizeLow: 0.5 }, 20, [[60, 40, 0]]);
    expect(Math.abs(total(light) - Math.PI * 25)).toBeLessThan(3);
    const faint = stroke({ ...hard, sizeLow: 1, flowLow: 0.2 }, 20, [[60, 40, 0]]);
    expect(faint.coverage[40 * w + 60]! / 65535).toBeCloseTo(0.2, 2);
  });
  it('tapers both ends once the stroke is finished', () => {
    const p = stroke({ ...hard, taperIn: 2, taperOut: 2 }, 12, [[20, 40], [60, 40], [100, 40]]);
    const thick = (x: number) => Array.from({ length: h }, (_, y) => p.coverage[y * w + x]!).reduce((a, b) => a + b, 0) / 65535;
    expect(thick(60)).toBeGreaterThan(11);
    expect(thick(23)).toBeLessThan(6);
    expect(thick(97)).toBeLessThan(6);
  });
  it('repeats exactly for the same seed, and differs for another', () => {
    const wild = { ...hard, scatter: 1, sizeJitter: 0.5, angleJitter: 1, spacing: 0.4 };
    const line = [[20, 40], [100, 40]];
    expect(stroke(wild, 10, line, undefined, 4).coverage).toEqual(stroke(wild, 10, line, undefined, 4).coverage);
    expect(stroke(wild, 10, line, undefined, 4).coverage).not.toEqual(stroke(wild, 10, line, undefined, 5).coverage);
  });
  it('mirrors and turns every dab about the axis', () => {
    const centre = { x: 60, y: 40 };
    const both = stroke(hard, 8, [[30, 20], [40, 25]], [{ mode: 'both', count: 6, ...centre }, same]);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = both.coverage[y * w + x]!;
        if (Math.abs(v - both.coverage[y * w + (w - 1 - x)]!) > 2 || Math.abs(v - both.coverage[(h - 1 - y) * w + x]!) > 2)
          throw new Error(`not mirrored at ${x}, ${y}`);
      }
    const wheel = stroke(hard, 8, [[60, 20]], [{ mode: 'radial', count: 5, ...centre }, same]);
    expect(Math.abs(total(wheel) - 5 * Math.PI * 16)).toBeLessThan(5);
    expect(wheel.take()).toHaveLength(5);
    // The page axis holds inside a layer that has moved and doubled its pixels.
    const moved = stroke(hard, 8, [[20, 30]], [{ mode: 'vertical', count: 2, x: 40, y: 0 }, (p) => ({ x: (p.x - 10) * 2, y: p.y * 2 })]);
    expect(moved.coverage[30 * w + 99]).toBe(65535);
  });
  it('replaces the drawn path and leaves nothing of the old one', () => {
    const p = stroke(hard, 6, [[20, 20], [50, 60], [90, 15]]);
    p.take();
    p.replay([10, 70, 1, 110, 70, 1]);
    expect(p.coverage[20 * w + 20]).toBe(0);
    expect(p.coverage[70 * w + 60]).toBe(65535);
    expect(p.take()[0]!.height).toBeGreaterThan(50);
  });
  it('blends once: opacity caps the stroke, a mask limits it, an eraser clears', () => {
    const p = stroke(hard, 20, [[40, 40], [80, 40], [40, 40]]);
    const prior = new Uint8ClampedArray(w * h * 4).fill(255);
    const mask = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) mask.fill(255, y * w, y * w + 60);
    const out = new Uint8ClampedArray(w * h * 4);
    const page = { x: 0, y: 0, width: w, height: h };
    composite(out, page, w, p.coverage, { tool: 'brush', color: [0, 0, 0], opacity: 0.5, prior, mask });
    expect(out[(40 * w + 50) * 4]).toBe(128);
    expect(out[(40 * w + 70) * 4]).toBe(255);
    composite(out, page, w, p.coverage, { tool: 'eraser', color: [0, 0, 0], opacity: 1, prior, mask });
    expect(out[(40 * w + 50) * 4 + 3]).toBe(0);
    expect(out[(40 * w + 70) * 4 + 3]).toBe(255);
  });
  it('varies color for each tip, or slowly along the stroke', () => {
    const color = [200, 60, 40];
    const paint = (jitterLength: number) => {
      const p = new Painter(w, h, { ...hard, spacing: 1, hueJitter: 0.5, lightnessJitter: 0.3, jitterLength }, 8, undefined, 3, color);
      for (const x of [10, 60, 110]) p.move(x, 40, 1);
      p.finish();
      return Array.from({ length: 12 }, (_, i) => Array.from(p.tints!.subarray((40 * w + 10 + i * 8) * 3, (40 * w + 10 + i * 8) * 3 + 3)));
    };
    const step = (tips: number[][]) => tips.slice(1).reduce((sum, t, i) => sum + Math.hypot(...t.map((v, k) => v - tips[i]![k]!)), 0) / 11;
    const [each, slow] = [paint(0), paint(12)];
    expect(step(each)).toBeGreaterThan(50);
    expect(step(slow)).toBeLessThan(step(each) / 2);
    expect(new Set(slow.map(String)).size).toBeGreaterThan(6);
    expect(new Painter(w, h, hard, 8, undefined, 1, color).tints).toBeUndefined();
    expect(shifted(color, 0, 0, 0)).toEqual(color);
  });
  it('lags with smoothing, then runs on to where the pointer lifted', () => {
    const steady = stabiliser(0.8);
    let shake = 0;
    for (let i = 0; i <= 150; i++) {
      const [, y] = steady.push(i * 4, i % 2 ? 6 : -6, 1, i * 8);
      if (i > 90) shake = Math.max(shake, Math.abs(y));
    }
    expect(shake).toBeLessThan(1.5);
    expect(steady.finish().at(-1)).toEqual([600, -6, 1]);
    const none = stabiliser(0);
    none.push(0, 0, 1, 0);
    expect(none.push(9, 4, 1, 8)).toEqual([9, 4, 1]);
    expect(none.finish()).toEqual([]);
  });
});

describe('brush library', () => {
  it('has distinct brushes in named sets, all inside their limits', () => {
    expect(sets).toEqual(['Basic', 'Ink', 'Pencil', 'Paint', 'Air', 'Texture']);
    expect(new Set(builtIn.map((b) => b.id)).size).toBe(builtIn.length);
    const marks = builtIn.map((b) => {
      expect({ ...readBrush(b, b.id)!, set: b.set }).toEqual(b);
      const p = stroke(b, Math.min(b.size, 30), [[15, 50, 0.3], [40, 25, 0.8], [75, 55, 1], [105, 30, 0.4]]);
      expect(total(p)).toBeGreaterThan(5);
      return p.coverage.join();
    });
    expect(new Set(marks).size).toBe(builtIn.length);
  });
  it('writes a file and reads it back, and refuses anything else', () => {
    let n = 0;
    const back = readBrushes(writeBrushes(builtIn), () => 'b' + n++);
    expect(back.map((b) => ({ ...b, id: '', set: '' }))).toEqual(builtIn.map((b) => ({ ...b, id: '', set: '' })));
    expect(() => readBrushes('{"brushes":[]}', String)).toThrow();
    expect(() => readBrushes('nope', String)).toThrow();
    const odd = readBrush({ name: ' x ', size: 1e9, flow: NaN, tip: 'constructor', grain: 4 }, 'a')!;
    expect(odd).toMatchObject({ name: 'x', size: 2048, flow: 1, tip: 'round', grain: 'none' });
  });
  it('makes tileable grain and an outline for every tip', () => {
    for (const grain of ['paper', 'canvas', 'noise', 'lines'] as const) {
      const g = grainMap(grain, 1)!;
      expect(Math.max(...g.data) - Math.min(...g.data)).toBeGreaterThan(150);
    }
    for (const tip of ['chalk', 'bristle', 'speckle', 'cloud'] as const) {
      expect(tipMaps(tip).map((m) => m.size)).toEqual([128, 64, 32, 16, 8, 4]);
      expect(tipOutline({ tip }).length).toBeGreaterThan(100);
    }
  });
});

describe('shape correction', () => {
  const wobble = (i: number) => Math.sin(i * 1.7) * 1.6;
  const along = (corners: number[][], closed = true) => {
    const list = closed ? [...corners, corners[0]!] : corners;
    return list.slice(1).flatMap(([x, y], i) => Array.from({ length: 25 }, (_, k) => {
      const [a, b] = list[i]!;
      return { x: a! + ((x! - a!) * k) / 25 + wobble(k + i), y: b! + ((y! - b!) * k) / 25 + wobble(k * 2 + i) };
    }));
  };
  const oval = (a: number, b: number, tilt: number, turn = 6.2) => Array.from({ length: 70 }, (_, i) => {
    const t = (i / 69) * turn;
    const [x, y] = [Math.cos(t) * a + wobble(i), Math.sin(t) * b + wobble(i * 2)];
    return { x: 200 + x * Math.cos(tilt) - y * Math.sin(tilt), y: 200 + x * Math.sin(tilt) + y * Math.cos(tilt) };
  });
  it.each([
    ['Line', along([[10, 10], [200, 90]], false)],
    ['Circle', oval(80, 82, 0)],
    ['Ellipse', oval(110, 50, 0.6)],
    ['Rectangle', along([[20, 20], [220, 22], [219, 120], [22, 118]])],
    ['Square', along([[20, 20], [121, 22], [119, 120], [22, 118]])],
    ['Rectangle', along([[100, 0], [260, 90], [210, 175], [50, 85]])],
    ['Triangle', along([[100, 10], [190, 160], [15, 150]])],
  ])('reads a rough %s', (kind, points) => {
    const fit = fitShape(points);
    expect(fit?.kind).toBe(kind);
    if (kind !== 'Line') expect(fit!.points[0]).toEqual(fit!.points.at(-1));
  });
  it('leaves an ordinary stroke alone', () => {
    expect(fitShape(Array.from({ length: 60 }, (_, i) => ({ x: i * 5, y: Math.sin(i / 6) * 60 })))).toBeUndefined();
    expect(fitShape([{ x: 0, y: 0 }, { x: 3, y: 1 }])).toBeUndefined();
    // A heart-like loop with a deep notch is none of the four.
    expect(fitShape(along([[100, 60], [160, 10], [200, 60], [100, 190], [0, 60], [40, 10]]))).toBeUndefined();
  });
});

describe('adjustment presets', () => {
  it('uses only real settings, and saves back what it added', () => {
    for (const p of builtInPresets) {
      expect(readPreset(p)?.steps).toHaveLength(p.steps.length);
      for (const s of p.steps) for (const key of Object.keys(s.values ?? {})) expect(adjustments[s.type].settings.some((k) => k.key === key), p.name + ' ' + key).toBe(true);
      const layers = presetLayers(p, { width: 10, height: 10 });
      const again = presetLayers({ ...p, steps: currentSteps(layers) }, { width: 10, height: 10 });
      expect(again.map((l) => ({ ...l, id: '' }))).toEqual(layers.map((l) => ({ ...l, id: '' })));
    }
    expect(readPreset({ id: 'a', name: 'b', steps: [{ type: 'toString' }] })).toBeUndefined();
  });
});
