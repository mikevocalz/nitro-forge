import { describe, expect, it } from 'vitest';
import { combine, drawSelection, everything, feathered, inverted, pack, resized, selection, similar, smoothed, unpack } from './selection';

const [w, h] = [60, 40];
const rect = (x: number, y: number, width: number, height: number, value = 255) => {
  const data = new Uint8Array(w * h);
  for (let j = y; j < y + height; j++) data.fill(value, j * w + x, j * w + x + width);
  return selection(w, h, data)!;
};
const count = (s?: { data: Uint8Array }) => (s ? s.data.reduce((n, v) => n + v, 0) / 255 : 0);

describe('selection masks', () => {
  it('finds the box, and calls an empty mask nothing', () => {
    expect(rect(5, 6, 10, 4).box).toEqual({ x: 5, y: 6, width: 10, height: 4 });
    expect(selection(w, h, new Uint8Array(w * h))).toBeUndefined();
  });
  it('adds, subtracts and intersects', () => {
    const [a, b] = [rect(0, 0, 20, 10), rect(10, 0, 20, 10)];
    expect(count(combine(a, b, 'add'))).toBe(300);
    expect(count(combine(a, b, 'subtract'))).toBe(100);
    expect(count(combine(a, b, 'intersect'))).toBe(100);
    expect(combine(a, b, 'new')).toBe(b);
    expect(combine(a, a, 'subtract')).toBeUndefined();
    expect(combine(undefined, b, 'add')).toBe(b);
    expect(combine(undefined, b, 'subtract')).toBeUndefined();
    expect(a.data[0]).toBe(255);
  });
  it('inverts, and an inverted full page is empty', () => {
    expect(count(inverted(rect(0, 0, 20, 10)))).toBe(w * h - 200);
    expect(inverted(everything(w, h))).toBeUndefined();
  });
  it('grows and shrinks by the asked distance with round corners', () => {
    const s = rect(20, 15, 12, 10);
    const more = resized(s, 5)!;
    expect(more.box).toEqual({ x: 15, y: 10, width: 22, height: 20 });
    expect(more.data[10 * w + 15]).toBe(0);
    expect(count(more)).toBeGreaterThan(400);
    const less = resized(s, -3)!;
    expect(less.box).toEqual({ x: 23, y: 18, width: 6, height: 4 });
    expect(resized(s, -6)).toBeUndefined();
    // Shrinking a full page leaves it full: the page edge is not a selection edge.
    expect(count(resized(everything(w, h), -4))).toBe(w * h);
  });
  it('feathers to a ramp centred on the edge, and keeps a full page full', () => {
    const soft = feathered(rect(0, 0, 30, h), 6)!;
    const row = Array.from(soft.data.subarray(20 * w, 21 * w));
    expect(row[2]).toBe(255);
    expect(row[57]).toBe(0);
    expect(Math.abs((row[29]! + row[30]!) / 2 - 127.5)).toBeLessThan(2);
    expect(row.every((v, i) => !i || v <= row[i - 1]!)).toBe(true);
    expect(count(feathered(everything(w, h), 8))).toBe(w * h);
  });
  it('picks similar pixels, next to each other or anywhere', () => {
    const pixels = new Uint8ClampedArray(w * h * 4).fill(255);
    const dot = (x: number, y: number, v: number) => pixels.set([v, 20, 20, 255], (y * w + x) * 4);
    for (let y = 5; y < 10; y++) for (let x = 5; x < 10; x++) dot(x, y, 200);
    for (let y = 20; y < 24; y++) for (let x = 30; x < 34; x++) dot(x, y, 190);
    const sum = (d?: Uint8Array) => d!.reduce((n, v) => n + (v ? 1 : 0), 0);
    expect(sum(similar(pixels, w, h, 6, 6, 12))).toBe(25);
    expect(sum(similar(pixels, w, h, 6, 6, 12, false))).toBe(41);
    expect(sum(similar(pixels, w, h, 6, 6, 4, false))).toBe(25);
    expect(sum(similar(pixels, w, h, 6, 6, 12, false, rect(0, 0, 8, h).data))).toBe(15);
    expect(similar(pixels, w, h, 6, 6, 12, true, rect(20, 0, 8, h).data)).toBeUndefined();
    expect(similar(pixels, w, h, 99, 6, 12)).toBeUndefined();
    const edge = smoothed(similar(pixels, w, h, 6, 6, 12)!, w, h);
    expect(edge[7 * w + 7]).toBe(255);
    expect(edge[7 * w + 4]).toBeGreaterThan(20);
    expect(edge[7 * w + 4]).toBeLessThan(120);
  });
  it('packs for undo without loss', () => {
    const soft = feathered(rect(10, 10, 20, 12), 5)!;
    expect(unpack(pack(soft))).toEqual(soft);
    expect(pack(everything(w, h)).runs.length).toBe(2);
  });
  it('draws an outline, a tint and a mask for any zoom', () => {
    const s = rect(10, 10, 20, 10);
    const view = { x: 0, y: 0, scale: 2, width: w * 2, height: h * 2 };
    const out = new Uint8ClampedArray(view.width * view.height * 4);
    const edge = drawSelection(s, view, 'outline', out)!;
    expect(edge.length).toBeGreaterThan(110);
    expect(edge.length).toBeLessThan(130);
    drawSelection(s, view, 'mask', out);
    const at = (x: number, y: number) => Array.from(out.subarray((y * view.width + x) * 4, (y * view.width + x) * 4 + 4));
    expect(at(30, 30)).toEqual([255, 255, 255, 255]);
    expect(at(2, 2)).toEqual([0, 0, 0, 255]);
  });
});
