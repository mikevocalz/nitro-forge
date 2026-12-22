import { layer, page, project, type Layer, type Node, type Project } from './model';

const ink = '#100e1a',
  ivory = '#faf4e9',
  violet = '#592dfc',
  flame = '#ff553c';
const sheet = { width: 1400, height: 1100, margin: 60, bleed: 12 };

function type(
  name: string,
  text: string,
  x: number,
  y: number,
  width: number,
  fontSize: number,
  options: Partial<Layer> = {}
) {
  return layer('text', {
    name,
    text,
    x,
    y,
    width,
    height: Math.ceil(fontSize * 1.18),
    fill: ink,
    fontFamily: 'Arial',
    fontWeight: 700,
    fontSize,
    letterSpacing: -0.035 * fontSize,
    ...options,
  });
}

function rule(y: number, color = ink) {
  return layer('rect', { name: 'Rule', x: 60, y, width: 1280, height: 2, fill: color });
}

// Each ray is a separate subpath, so the emblem can be reshaped with the node tool.
function mark(x: number, y: number, size: number, fill: string) {
  const nodes: Node[] = [];
  for (let i = 0; i < 18; i++) {
    const angle = (Math.PI * i) / 9;
    const pt = (radius: number, offset: number) => ({
      x: (0.5 + Math.sin(angle + offset) * radius) * size,
      y: (0.5 - Math.cos(angle + offset) * radius) * size,
    });
    nodes.push({ ...pt(0.15, 0), move: true }, pt(0.5, -0.08), pt(0.5, 0.08), { ...pt(0.15, 0.18), close: true });
  }
  return layer('path', { name: 'Chroma emblem', x, y, width: size, height: size, fill, nodes });
}

function heading() {
  const label = 'CHROMA';
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.font = '700 310px Arial';
  ctx.letterSpacing = '-15px';
  const width = ctx.measureText(label).width;
  const fontSize = Math.min(305, Math.floor((310 * 1288) / width));
  return type('Festival title', label, 0, 1100 - fontSize - 4, 1384, fontSize, {
    height: fontSize + 4,
    textAlign: 'center',
    letterSpacing: (-15 * fontSize) / 310,
    fill: ivory,
  });
}

export function example(): Project {
  const cover = page({
    ...sheet,
    name: 'Cover',
    background: ink,
    layers: [
      layer('rect', {
        name: 'Indigo ground',
        x: -12,
        y: -12,
        width: 1424,
        height: 1124,
        fill: '#100e18',
        gradient: { end: '#291055', angle: -42 },
        locked: true,
      }),
      layer('ellipse', {
        name: 'Orbit',
        x: 42,
        y: 303,
        width: 1316,
        height: 342,
        rotation: -17,
        fill: 'none',
        stroke: '#d6baed',
        strokeWidth: 2,
        opacity: 0.78,
      }),
      layer('image', {
        name: 'Spectral knot',
        fill: 'none',
        x: 100,
        y: 132,
        width: 1200,
        height: 650,
        src: sculpture(),
      }),
      layer('ellipse', { name: 'Satellite', x: 1123, y: 206, width: 30, height: 30, fill: ivory }),
      mark(60, 45, 66, ivory),
      type('Festival', 'Festival of Light & Sound', 148, 63, 390, 29, { fill: ivory }),
      type('Dates', '08–10 OCT 2027', 551, 63, 315, 29, { textAlign: 'center', fill: ivory }),
      type('Location', 'Brooklyn, NY', 1050, 63, 290, 29, { textAlign: 'right', fill: ivory }),
      heading(),
    ],
  });

  const master = page({
    ...sheet,
    name: 'A · Festival guide',
    background: ivory,
    layers: [
      mark(60, 45, 54, ink),
      type('Running title', 'CHROMA', 133, 59, 220, 27),
      type('Edition', 'Festival guide', 585, 59, 230, 27, { textAlign: 'center' }),
      type('Folio', '{{page}}  /  {{pages}}', 1170, 59, 170, 27, { textAlign: 'right' }),
      rule(128),
    ],
  });
  const inside = { ...sheet, background: ivory, masterId: master.id };
  const essay = page({
    ...inside,
    name: 'Opening essay',
    layers: [
      type('Headline', 'Seeing sound', 52, 178, 1290, 164, { letterSpacing: -9 }),
      ...Array.from({ length: 10 }, (_, i) =>
        layer('ellipse', {
          name: 'Resonance ' + (i + 1),
          x: 60 + 34 * i,
          y: 402 + 22 * i,
          width: 624 - 44 * i,
          height: 624 - 44 * i,
          fill: i === 9 ? ink : i % 2 ? flame : violet,
        })
      ),
      type('Section', '01    /    FIELD NOTES', 760, 426, 540, 22, { fill: violet, letterSpacing: 1 }),
      type('Pull quote', 'What does a low note look like?', 757, 502, 564, 66, { lineHeight: 1.01, height: 190 }),
      type(
        'Essay',
        'Step inside the first room and stand still. Each beat sends a ring of light across the floor. As the bass drops, the rings grow wider and take longer to fade.\n\nWalk toward the speakers. Where two rings meet, a third color appears.',
        760,
        694,
        562,
        29,
        { height: 374, fontWeight: 400, lineHeight: 1.25, letterSpacing: -0.4 }
      ),
    ],
  });

  const program = page({
    ...inside,
    name: 'Program',
    layers: [
      type('Headline', 'Three nights', 52, 178, 1290, 164, { letterSpacing: -9 }),
      ...['Light loops', 'Color fields', 'Afterimages'].flatMap((name, i) => {
        const y = 402 + 210 * i;
        return [
          rule(y),
          type('Date', ['FRI   08', 'SAT   09', 'SUN   10'][i]!, 60, y + 82, 202, 33),
          mark(320, y + 47, 114, [violet, flame, ink][i]!),
          type('Performance', name, 494, y + 58, 580, 82),
          type('Doors', ['7 PM', '8 PM', '6 PM'][i]!, 1110, y + 82, 230, 33, { textAlign: 'right' }),
        ];
      }),
      rule(1032),
    ],
  });
  return { ...project('Chroma · Festival guide', [cover, essay, program]), masters: [master] };
}

// Generate a light sculpture once, then keep it as a normal, embedded image
// layer. Opening an existing project never needs the generator or a network.
const { sin, cos, min, max } = Math;
type Vertex = { x: number; y: number; z: number; r: number; g: number; b: number; phase: number };

function surface(u: number, v: number) {
  const radius = 335 + 62 * sin(3 * u + 0.5) + 17 * sin(5 * u);
  const thickness = 137 + 45 * cos(3 * u + 0.1);
  const ring = radius + thickness * cos(v);
  const rise = 123 * sin(2 * u - 0.5) + thickness * sin(v);
  const x = ring * cos(u),
    y = ring * sin(u) * 0.66 - rise * 0.75;
  return { x: 563 + 1.12 * x - 0.1 * y, y: 342 + 0.676 * y - 0.072 * x, z: ring * sin(u) * 0.75 + rise * 0.66 };
}

function vertex(u: number, v: number): Vertex {
  const p = surface(u, v),
    a = surface(u + 0.001, v),
    b = surface(u, v + 0.001);
  // Surface normal from adjacent tangents. Light the rim separately.
  const dx = a.x - p.x,
    dy = a.y - p.y,
    dz = a.z - p.z;
  const ex = b.x - p.x,
    ey = b.y - p.y,
    ez = b.z - p.z;
  const nx = dy * ez - dz * ey,
    ny = dz * ex - dx * ez,
    nz = dx * ey - dy * ex;
  const length = Math.hypot(nx, ny, nz);
  const rim = 1 - Math.abs(nz) / length;
  const light = (-nx * 0.28 - ny * 0.78 + nz * 0.53) / length;
  const depth = 0.32 + 0.68 * min(1, max(0, (p.z + 360) / 520));
  const glow = 0.5 + 0.5 * sin(u + v * 2 + 0.52);
  const glint = Math.exp(-125 * (light - 0.85) ** 2) + 0.5 * rim ** 5;
  const red = max(0, light) ** 0.6 * (1.3 - 0.56 * glow);
  const blue = 0.095 + glow * 0.69;
  return {
    ...p,
    phase: u * 236,
    r: 16 + depth * (red * 300 + glint * 118 + rim ** 2 * 122 + glow * 72),
    g: 4 + depth * (red ** 2 * 77 + glint * 125 + rim ** 3 * 52 + glow * 9),
    b: 24 + depth * (red * 26 + glint * 78 + rim ** 1.4 * 211 + blue ** 1.6 * 335),
  };
}

let cachedKnot: string | undefined;
function sculpture() {
  if (cachedKnot) return cachedKnot;
  const canvas = document.createElement('canvas');
  const width = (canvas.width = 1200),
    height = (canvas.height = 650);
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
  const frame = ctx.createImageData(width, height);
  const pixels = frame.data;
  const depth = new Float32Array(width * height).fill(-Infinity);
  const tau = Math.PI * 2;
  // One repeat of the ribbed finish, interpolated along the ring.
  const sheen = Float32Array.from({ length: 512 }, (_, i) => {
    const t = (tau * i) / 512;
    return 0.82 + 0.145 * sin(t) + 0.12 * max(0, cos(t)) ** 7;
  });

  function triangle(a: Vertex, b: Vertex, c: Vertex) {
    const dx = b.x - a.x,
      dy = b.y - a.y,
      ex = c.x - a.x,
      ey = c.y - a.y;
    const area = dx * ey - dy * ex;
    if (area <= 0) return;
    const left = max(0, Math.ceil(min(a.x, b.x, c.x))),
      right = min(width - 1, max(a.x, b.x, c.x));
    const top = max(0, Math.ceil(min(a.y, b.y, c.y))),
      bottom = min(height - 1, max(a.y, b.y, c.y));
    for (let y = top; y <= bottom; y++) {
      for (let x = left; x <= right; x++) {
        const u = ((x - a.x) * ey - (y - a.y) * ex) / area;
        const v = (dx * (y - a.y) - dy * (x - a.x)) / area;
        const w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const index = y * width + x;
        const z = a.z * w + b.z * u + c.z * v;
        if (z < depth[index]!) continue;
        depth[index] = z;
        const phase = a.phase * w + b.phase * u + c.phase * v;
        const light = sheen[Math.round((phase * sheen.length) / tau) % sheen.length]!;
        pixels[4 * index] = (a.r * w + b.r * u + c.r * v) * light;
        pixels[4 * index + 1] = (a.g * w + b.g * u + c.g * v) * light;
        pixels[4 * index + 2] = (a.b * w + b.b * u + c.b * v) * light;
        pixels[4 * index + 3] = 255;
      }
    }
  }

  let previous: Vertex[] = [];
  for (let i = 0; i <= 146; i++) {
    const row = Array.from({ length: 61 }, (_, j) => vertex((tau * i) / 146, (tau * j) / 60));
    if (i > 0)
      for (let j = 1; j < row.length; j++) {
        triangle(row[j - 1]!, row[j]!, previous[j]!);
        triangle(row[j - 1]!, previous[j]!, previous[j - 1]!);
      }
    previous = row;
  }
  ctx.putImageData(frame, 0, 0);
  cachedKnot = canvas.toDataURL('image/webp', 0.96);
  return cachedKnot;
}
