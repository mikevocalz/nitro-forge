import { describe, expect, it } from 'vitest';
import { lineArt, magicFill } from './magic-fill';

const [w, h] = [120, 80];
function drawing(gap = 0) {
  const pixels = new Uint8ClampedArray(w * h * 4);
  const dot = (x: number, y: number) => pixels.set([20, 20, 20, 255], (y * w + x) * 4);
  for (let t = 0; t < 3; t++) {
    for (let x = 10; x <= 100; x++) for (const y of [10, 60]) if (!(y === 10 && x >= 30 && x < 30 + gap)) dot(x, y + t);
    for (let y = 10; y < 63; y++) for (const x of [10, 55, 98]) dot(x + t, y);
  }
  return lineArt(pixels);
}
function stroke(x0: number, x1: number, y: number, r = 6) {
  const coverage = new Uint16Array(w * h);
  const middle: number[] = [];
  for (let x = x0; x <= x1; x++) {
    middle.push(y * w + x);
    for (let j = y - r; j <= y + r; j++) coverage[j * w + x] = 65535;
  }
  return [coverage, middle] as const;
}
const at = (mask: Uint8Array, x: number, y: number) => mask[y * w + x];

describe('magic fill', () => {
  it('fills the area the stroke runs through, corner to corner, and no other', () => {
    const { mask, filled, open } = magicFill(drawing(), w, h, ...stroke(20, 40, 30), 0, 0);
    expect([filled, open]).toEqual([1, 0]);
    for (const [x, y] of [[13, 13], [54, 59], [30, 40]] as const) expect(at(mask, x, y)).toBe(255);
    for (const [x, y] of [[57, 30], [70, 30], [5, 5], [12, 12]] as const) expect(at(mask, x, y)).toBe(0);
  });
  it('fills several areas in one pass, and runs under the line when asked', () => {
    const { mask, filled } = magicFill(drawing(), w, h, ...stroke(20, 80, 30), 0, 1);
    expect(filled).toBe(2);
    expect(at(mask, 80, 50)).toBe(255);
    expect(at(mask, 55, 30)).toBe(255);
    expect(at(mask, 56, 30)).toBe(0);
  });
  it('closes a small gap and says so when it cannot', () => {
    const leak = magicFill(drawing(6), w, h, ...stroke(20, 40, 30), 0, 0);
    expect([leak.filled, leak.open]).toEqual([0, 1]);
    const { mask, filled } = magicFill(drawing(6), w, h, ...stroke(20, 40, 30), 9, 0);
    expect(filled).toBe(1);
    expect(at(mask, 13, 59)).toBe(255);
    expect(at(mask, 33, 3)).toBe(0);
  });
  it('fills the open background only when a fair part of it is painted', () => {
    const line = drawing();
    expect(magicFill(line, w, h, ...stroke(2, 40, 70, 4), 0, 0).open).toBe(1);
    const all = new Uint16Array(w * h).fill(65535);
    expect(magicFill(line, w, h, all, [], 0, 0).filled).toBe(3);
  });
  it('reads colored lines on a clear layer by their cover, and dark ones on paper', () => {
    const clear = new Uint8ClampedArray(40);
    clear.set([255, 200, 0, 255], 4);
    expect(lineArt(clear)[1]).toBe(255);
    const paper = new Uint8ClampedArray(40).fill(255);
    paper.set([0, 0, 0, 255], 4);
    expect([lineArt(paper)[0], lineArt(paper)[1]]).toEqual([0, 255]);
  });
});
