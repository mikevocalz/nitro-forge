import { test } from 'vitest';
import assert from 'node:assert/strict';
import { layer, page, project, type Layer, type Point } from './model.ts';
import {
  exportSvg,
  gradientLine,
  normalizePath,
  parsePath,
  pathData,
  pathLayer,
  pathNodes,
  resizeLayer,
} from './vector.web.ts';

test('relative, repeated and compound SVG commands retain subpaths and closures', () => {
  const nodes = parsePath('m10,20 30-10h10v2z m3,5 l1.5e1-2z');
  assert.equal(nodes.length, 6);
  assert.deepEqual(nodes[1], { x: 40, y: 10 });
  assert.deepEqual(nodes[3], { x: 50, y: 12, close: true });
  assert.deepEqual(nodes[4], { x: 13, y: 25, move: true });
  assert.deepEqual(nodes[5], { x: 28, y: 23, close: true });
});

test('cubic extrema, smooth handles and resized curves use the visible bounds', () => {
  const nodes = parsePath('M0,0 C0,100 100,100 100,0 S200,-100 200,0');
  const curve = pathLayer(nodes, { name: 'Wave' });
  assert.deepEqual(nodes[1]?.out, { x: 100, y: -100 });
  assert.equal(curve.x, 0);
  assert.equal(curve.y, -75);
  assert.equal(curve.width, 200);
  assert.equal(curve.height, 150);
  const wide = resizeLayer(curve, 400, 75);
  assert.deepEqual(wide.nodes?.[1]?.in, { x: 200, y: 87.5 });
  assert.deepEqual(curve.nodes?.[1]?.in, { x: 100, y: 175 });
  assert.equal(wide.name, 'Wave');
});

test('quadratic and smooth quadratic handles normalize to equivalent cubics', () => {
  const nodes = parsePath('M0 0q30,60 60,0t60,0');
  assert.deepEqual(nodes[0]!.out, { x: 20, y: 40 });
  assert.deepEqual(nodes[1]!.in, { x: 40, y: 40 });
  assert.deepEqual(nodes[1]!.out, { x: 80, y: -40 });
  assert.deepEqual(nodes[2]!.in, { x: 100, y: -40 });
});

test('endpoint arcs normalize to editable handles even with packed flags and a corrected radius', () => {
  const nodes = parsePath('M0 0A1 1 0 01100 0');
  assert.equal(nodes.length, 3);
  const { y, width, height } = pathLayer(nodes);
  assert.ok(Math.abs(y + 50) < 1e-6);
  assert.ok(Math.abs(height - 50) < 1e-6);
  assert.equal(width, 100);
  assert.equal(nodes[2]!.x, 100);
  assert.ok(nodes[2]!.in);
});

test('primitives yield local, editable outlines and a shared gradient axis', () => {
  assert.equal(pathNodes(layer('star', { sides: 7 })).length, 14);
  const circle = layer('ellipse', { x: 30, y: 10, width: 80, height: 80 });
  assert.equal((pathData(circle).match(/C/g) || []).length, 4);
  assert.deepEqual(gradientLine(circle), [
    { x: 0, y: 40 },
    { x: 80, y: 40 },
  ]);
  assert.equal(pathNodes(layer('rect', { radius: 9 })).length, 8);
  assert.equal(pathData(layer('line', { width: 40, height: 50 })), 'M0 0L40 50');
});

test('bad input cannot stall the parser or export external image references', () => {
  for (const d of ['L0,0', 'M0,', 'M1 1Z2', 'M0 0 A1 1 0 2 0 3 3', 'M0 0 Q1e999 0 2 3']) {
    assert.throws(() => parsePath(d), /Invalid SVG/);
  }
  const art = page({ layers: [layer('image', { src: 'https://example.com/image.png' })] });
  assert.throws(() => exportSvg(project('External', [art]), art), /embedded data/);
});

test('standalone SVG preserves gradients, transforms and master layers while escaping labels', () => {
  const master = page({ layers: [layer('rect', { name: 'Printed frame' })] });
  const wave = pathLayer(parsePath('M10 10 H20 V30 Z'), {
    name: 'A" & <B>',
    gradient: { end: '#ff9900', angle: 30 },
    rotation: 22,
  });
  const art = page({ masterId: master.id, layers: [wave, layer('star', { name: 'Hidden', visible: false })] });
  const svg = exportSvg({ ...project('Cover', [art]), masters: [master] }, art);
  assert.match(svg, /A&quot; &amp; &lt;B&gt;/);
  assert.match(svg, /<linearGradient /);
  assert.match(svg, /rotate\(22\)/);
  assert.match(svg, /Printed frame/);
  assert.doesNotMatch(svg, /Hidden/);
});

test('the closing handle stays attached to the first editable point', () => {
  const shape = layer('ellipse');
  const nodes = parsePath(pathData(shape));
  assert.equal(nodes.length, 4);
  assert.equal(nodes[3]?.close, true);
  assert.deepEqual(nodes[0]?.in, pathNodes(shape)[0]?.in);
});

test('editing rotated and flipped paths refits bounds without moving points or handles', () => {
  const pagePosition = (l: Layer, p: Point) => {
    const x = (p.x - l.width / 2) * (l.flipX ? -1 : 1);
    const y = (p.y - l.height / 2) * (l.flipY ? -1 : 1);
    const a = (l.rotation * Math.PI) / 180;
    return {
      x: l.x + l.width / 2 + x * Math.cos(a) - y * Math.sin(a),
      y: l.y + l.height / 2 + x * Math.sin(a) + y * Math.cos(a),
    };
  };
  for (const rotation of [0, 90, -37])
    for (const flipX of [true, false])
      for (const flipY of [true, false]) {
        const old = layer('path', {
          x: 100,
          y: 250,
          width: 30,
          height: 50,
          rotation,
          flipX,
          flipY,
          nodes: parsePath('M-20 60 C-20 160 90 160 90 60'),
        });
        const next = normalizePath(old);
        assert.equal(next.width, 110);
        assert.equal(next.height, 75);
        assert.equal(next.id, old.id);
        for (const [i, node] of old.nodes!.entries()) {
          const moved = next.nodes![i]!;
          const check = (before: Point, after: Point) => {
            const p = pagePosition(old, before),
              q = pagePosition(next, after);
            assert.ok(Math.hypot(q.x - p.x, q.y - p.y) < 1e-8);
          };
          check(node, moved);
          if (node.in) check(node.in, moved.in!);
          if (node.out) check(node.out, moved.out!);
        }
      }
});

test('blank paint layers do not block SVG export of adjacent artwork', () => {
  const art = page({ layers: [layer('image'), layer('rect', { name: 'Artwork' }), layer('image', { src: '' })] });
  const svg = exportSvg(project('Blank paint', [art]), art);
  assert.doesNotMatch(svg, /<image/);
  assert.match(svg, /aria-label="Artwork"/);
});
