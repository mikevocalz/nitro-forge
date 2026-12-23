import { test } from 'vitest';
import assert from 'node:assert/strict';
import { adjustColors, adjustments, toneCurve, type AdjustType } from './adjust.ts';
import { layer, page, project } from './model.ts';
import { pageLayers } from './layout.web.ts';
import { combineShapes, pathData } from './vector.web.ts';

const pixel = (type: AdjustType, values: Record<string, number>, rgb: number[], ends?: [string, string]) => {
  const data = Uint8ClampedArray.from([...rgb, 255]);
  adjustColors(data, { type, values }, ends);
  return [...data.subarray(0, 3)];
};

test('a new adjustment starts neutral unless its whole purpose is the change', () => {
  const always = ['blackWhite', 'gradientMap', 'posterize', 'threshold', 'invert', 'blur', 'sharpen', 'vignette'];
  for (const type of Object.keys(adjustments) as AdjustType[]) {
    if (always.includes(type)) continue;
    for (const rgb of [[0, 0, 0], [12, 130, 240], [200, 90, 33], [255, 255, 255]])
      pixel(type, {}, rgb).forEach((n, i) => assert.ok(Math.abs(n - rgb[i]!) <= 1, `${type} ${rgb} became ${n}`));
  }
});

test('each adjustment changes color the way its name says', () => {
  assert.deepEqual(pixel('invert', {}, [10, 100, 250]), [245, 155, 5]);
  assert.deepEqual(pixel('levels', { black: 50, white: 200 }, [50, 125, 200]), [0, 128, 255]);
  assert.deepEqual(pixel('threshold', { level: 128 }, [200, 200, 200]), [255, 255, 255]);
  assert.deepEqual(pixel('posterize', { levels: 2 }, [90, 140, 250]), [0, 255, 255]);
  assert.deepEqual(pixel('hsl', { hue: 120 }, [255, 0, 0]), [0, 255, 0]);
  assert.deepEqual(pixel('hsl', { saturation: -100 }, [255, 0, 0]), [128, 128, 128]);
  assert.deepEqual(pixel('gradientMap', {}, [255, 255, 255], ['#000000', '#ff8800']), [255, 136, 0]);
  const warm = pixel('whiteBalance', { warmth: 60 }, [128, 128, 128]);
  assert.ok(warm[0]! > 128 && warm[2]! < 128);
  const [muted, strong] = [[140, 120, 120], [250, 10, 10]].map((c) => pixel('vibrance', { vibrance: 100 }, c)[0]! / c[0]!);
  assert.ok(muted! > strong!, 'vibrance favors muted colors');
});

test('settings outside their range are clamped, and hidden pixels are left alone', () => {
  assert.deepEqual(pixel('posterize', { levels: 900 }, [0, 128, 255]).length, 3);
  assert.deepEqual(pixel('levels', { gamma: 0 }, [255, 0, 255]), [255, 0, 255]);
  const clear = Uint8ClampedArray.from([9, 9, 9, 0]);
  adjustColors(clear, { type: 'invert', values: {} });
  assert.deepEqual([...clear], [9, 9, 9, 0]);
});

test('the tone curve passes through its stops without overshooting', () => {
  const curve = toneCurve([0, 10, 200, 240, 255]);
  assert.equal(curve(127.5), 200);
  for (let x = 1; x < 256; x++) assert.ok(curve(x) >= curve(x - 1) - 1e-9 && curve(x) <= 255 + 1e-9);
});

const square = (x: number, props = {}) => layer('rect', { x, y: 0, width: 100, height: 100, ...props });
const area = (l: { nodes?: { x: number; y: number; move?: boolean }[] }) => {
  const rings: { x: number; y: number }[][] = [];
  for (const n of l.nodes!) n.move || !rings.length ? rings.push([n]) : rings.at(-1)!.push(n);
  return rings.reduce((sum, r) => sum + Math.abs(r.reduce((a, p, i) => a + p.x * r[(i + 1) % r.length]!.y - r[(i + 1) % r.length]!.x * p.y, 0) / 2), 0);
};

test('geometry joins, cuts, overlaps and excludes, keeping the back shape’s look', async () => {
  const items = [square(0, { fill: '#112233', name: 'Back' }), square(50, { fill: '#ff0000' })];
  const sizes = { Add: [150, 15000], Subtract: [50, 5000], Intersect: [50, 5000], Exclude: [150, 10000] } as const;
  for (const [operation, [width, expected]] of Object.entries(sizes)) {
    const result = await combineShapes(items, operation as keyof typeof sizes);
    assert.equal(Math.round(result.width), width, operation);
    assert.equal(Math.round(area(result)), expected, operation);
    assert.equal(result.fill, '#112233');
    assert.equal(result.kind, 'path');
    assert.match(pathData(result), /Z/i);
  }
});

test('curved results keep their curves', async () => {
  const disc = layer('ellipse', { x: 0, y: 0, width: 100, height: 100 });
  const half = await combineShapes([disc, square(50)], 'Subtract');
  assert.equal(Math.round(half.width), 50);
  assert.ok(half.nodes!.some((n) => n.in || n.out));
  assert.match(pathData(half), /C[^Z]+Z/i);
});

test('geometry uses rotated positions, and refuses text or an empty result', async () => {
  const turned = await combineShapes([square(0, { rotation: 45 }), square(0, { rotation: 45 })], 'Add');
  assert.equal(Math.round(turned.width), 141);
  await assert.rejects(combineShapes([square(0), square(500)], 'Intersect'), /nothing to keep/);
  await assert.rejects(combineShapes([square(0), layer('text')], 'Add'), /unlocked shapes/);
  await assert.rejects(combineShapes([square(0), square(9, { locked: true })], 'Add'), /unlocked shapes/);
});

test('the lowest layer on a page never clips to its master', () => {
  const master = page({ id: 'm', layers: [square(0)] });
  const sheet = page({ masterId: 'm', layers: [square(0, { clip: true }), square(0, { clip: true })] });
  const layers = pageLayers({ ...project('t', [sheet]), masters: [master] }, sheet);
  assert.deepEqual(layers.map((l) => !!l.clip), [false, false, true]);
});
