import type { Point } from './model';

export type Fit = { kind: 'Line' | 'Circle' | 'Ellipse' | 'Rectangle' | 'Square' | 'Triangle'; points: Point[] };

const away = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
function toSegment(p: Point, a: Point, b: Point) {
  const [vx, vy] = [b.x - a.x, b.y - a.y];
  const t = Math.min(1, Math.max(0, ((p.x - a.x) * vx + (p.y - a.y) * vy) / (vx * vx + vy * vy || 1)));
  return Math.hypot(p.x - a.x - vx * t, p.y - a.y - vy * t);
}
const toOutline = (p: Point, corners: Point[]) => Math.min(...corners.map((c, i) => toSegment(p, c, corners[(i + 1) % corners.length]!)));

/** Even steps along the path, whatever the speed it was drawn at. */
export function resample(points: Point[], count: number): Point[] {
  const length = points.slice(1).reduce((sum, p, i) => sum + away(p, points[i]!), 0);
  const gap = length / (count - 1);
  const out = [points[0]!];
  let carried = 0;
  for (let i = 1; i < points.length && gap > 0; i++) {
    const [a, b] = [points[i - 1]!, points[i]!];
    const d = away(a, b);
    let at = gap - carried;
    for (; at <= d && out.length < count; at += gap) out.push({ x: a.x + ((b.x - a.x) * at) / d, y: a.y + ((b.y - a.y) * at) / d });
    carried = d - (at - gap);
  }
  while (out.length < count) out.push(points.at(-1)!);
  return out;
}
const worst = (points: Point[], f: (p: Point) => number) => {
  // The mean says how close the whole line is; the 95th percentile catches one wrong side.
  const d = points.map(f).sort((a, b) => a - b);
  return (d.reduce((a, b) => a + b, 0) / d.length + d[Math.floor(d.length * 0.95)]! * 0.5) / 1.5;
};
/** Three hull points with the largest area, moved until they fit the drawn sides best. */
function triangle(points: Point[]) {
  let best: Point[] = [],
    most = 0;
  for (let i = 0; i < points.length; i += 2)
    for (let j = i + 2; j < points.length; j += 2)
      for (let k = j + 2; k < points.length; k += 2) {
        const [a, b, c] = [points[i]!, points[j]!, points[k]!];
        const area = Math.abs((b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y));
        if (area > most) [most, best] = [area, [a, b, c]];
      }
  return best;
}
/** Runs a polygon or curve from the point nearest to where the hand started. */
function from(start: Point, outline: Point[]) {
  let at = 0;
  outline.forEach((p, i) => {
    if (away(p, start) < away(outline[at]!, start)) at = i;
  });
  const ring = [...outline.slice(at), ...outline.slice(0, at)];
  return [...ring, ring[0]!];
}

/** The clean shape a hand-drawn stroke was aiming for, or nothing when it is just a stroke. */
export function fitShape(drawn: Point[]): Fit | undefined {
  if (drawn.length < 2) return undefined;
  const p = resample(drawn, 72);
  const [first, last] = [p[0]!, p.at(-1)!];
  const length = drawn.slice(1).reduce((sum, q, i) => sum + away(q, drawn[i]!), 0);
  const chord = away(first, last);
  if (length < 16) return undefined;
  if (chord / length > 0.9 && worst(p, (q) => toSegment(q, first, last)) / chord < 0.035) return { kind: 'Line', points: [first, last] };
  const [left, right] = [Math.min(...p.map((q) => q.x)), Math.max(...p.map((q) => q.x))];
  const [top, bottom] = [Math.min(...p.map((q) => q.y)), Math.max(...p.map((q) => q.y))];
  const size = Math.hypot(right - left, bottom - top);
  if (chord > size * 0.28) return undefined;

  // Tightest box over every angle: its sides are the rectangle, its axes the ellipse.
  let box = { angle: 0, cx: 0, cy: 0, w: Infinity, h: Infinity };
  for (let degrees = 0; degrees < 90; degrees++) {
    const angle = (degrees * Math.PI) / 180;
    const [c, s] = [Math.cos(angle), Math.sin(angle)];
    let [a, b, e, f] = [Infinity, -Infinity, Infinity, -Infinity];
    for (const q of p) {
      const u = q.x * c + q.y * s,
        v = q.y * c - q.x * s;
      a = Math.min(a, u);
      b = Math.max(b, u);
      e = Math.min(e, v);
      f = Math.max(f, v);
    }
    // Prefer an upright box unless a turned one is clearly tighter.
    if ((b - a) * (f - e) < box.w * box.h * (box.w === Infinity || box.angle ? 1 : 0.97))
      box = { angle, cx: ((a + b) / 2) * c - ((e + f) / 2) * s, cy: ((a + b) / 2) * s + ((e + f) / 2) * c, w: b - a, h: f - e };
  }
  if (Math.min(box.w, box.h) < size * 0.08) return undefined;
  if (box.angle < 0.11 || box.angle > Math.PI / 2 - 0.11) {
    if (box.angle > 0.11) [box.w, box.h] = [box.h, box.w];
    box.angle = 0;
  }
  const [c, s] = [Math.cos(box.angle), Math.sin(box.angle)];
  const place = (u: number, v: number) => ({ x: box.cx + u * c - v * s, y: box.cy + u * s + v * c });
  const corners = [place(-box.w / 2, -box.h / 2), place(box.w / 2, -box.h / 2), place(box.w / 2, box.h / 2), place(-box.w / 2, box.h / 2)];

  // An ellipse's own axes come from how its points spread, which a box cannot tell for a slanted one.
  const mid = { x: 0, y: 0 };
  for (const q of p) {
    mid.x += q.x / p.length;
    mid.y += q.y / p.length;
  }
  let [xx, xy, yy] = [0, 0, 0];
  for (const q of p) {
    xx += (q.x - mid.x) ** 2;
    xy += (q.x - mid.x) * (q.y - mid.y);
    yy += (q.y - mid.y) ** 2;
  }
  const tilt = Math.atan2(2 * xy, xx - yy) / 2;
  const [tc, ts] = [Math.cos(tilt), Math.sin(tilt)];
  const spread = (f: (q: Point) => number) => {
    const values = p.map(f);
    return { mid: (Math.min(...values) + Math.max(...values)) / 2, half: (Math.max(...values) - Math.min(...values)) / 2 };
  };
  const long = spread((q) => q.x * tc + q.y * ts),
    short = spread((q) => q.y * tc - q.x * ts);
  let [a, b] = [long.half, short.half];
  let turn = tilt;
  let round = false;
  const centre = { x: long.mid * tc - short.mid * ts, y: long.mid * ts + short.mid * tc };
  if (b / a > 0.86) {
    // Averages, so one bump in the drawing does not pull the circle to its side.
    a = b = p.reduce((sum, q) => sum + away(q, mid), 0) / p.length;
    turn = 0;
    round = true;
    Object.assign(centre, mid);
  } else if (Math.abs(Math.sin(2 * tilt)) < 0.2) turn = Math.round(tilt / (Math.PI / 2)) * (Math.PI / 2);
  const [ec, es] = [Math.cos(turn), Math.sin(turn)];
  const ring = Array.from({ length: 120 }, (_, i) => {
    const t = (i / 120) * Math.PI * 2;
    return { x: centre.x + Math.cos(t) * a * ec - Math.sin(t) * b * es, y: centre.y + Math.cos(t) * a * es + Math.sin(t) * b * ec };
  });

  const three = triangle(p);
  const scores: [number, Fit['kind'], Point[]][] = [
    [worst(p, (q) => toOutline(q, ring)), round ? 'Circle' : 'Ellipse', ring],
    [worst(p, (q) => toOutline(q, corners)), 'Rectangle', corners],
  ];
  if (three.length) scores.push([worst(p, (q) => toOutline(q, three)), 'Triangle', three]);
  const [score, kind, outline] = scores.sort((m, n) => m[0] - n[0])[0]!;
  if (score / size > 0.035) return undefined;
  if (kind === 'Rectangle' && Math.min(box.w, box.h) / Math.max(box.w, box.h) > 0.9) {
    const half = (box.w + box.h) / 4;
    return { kind: 'Square', points: from(first, [place(-half, -half), place(half, -half), place(half, half), place(-half, half)]) };
  }
  return { kind, points: from(first, outline) };
}
