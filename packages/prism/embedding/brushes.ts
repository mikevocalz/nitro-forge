import type { Brush, Grain, Tip } from './brush';

export const tipNames: Record<Tip, string> = { round: 'Round', square: 'Square', chalk: 'Chalk', bristle: 'Bristle', speckle: 'Speckle', cloud: 'Cloud' };
export const grainNames: Record<Grain, string> = { none: 'None', paper: 'Paper', canvas: 'Canvas', noise: 'Noise', lines: 'Lines' };

const plain: Omit<Brush, 'id' | 'name' | 'set'> = {
  tip: 'round',
  size: 42,
  opacity: 1,
  flow: 1,
  hardness: 0.82,
  roundness: 1,
  angle: 0,
  follow: false,
  spacing: 0.1,
  scatter: 0,
  sizeJitter: 0,
  angleJitter: 0,
  grain: 'none',
  grainDepth: 0,
  grainScale: 1,
  sizeLow: 0,
  sizeCurve: 1,
  flowLow: 1,
  flowCurve: 1,
  taperIn: 0,
  taperOut: 0,
  hueJitter: 0,
  saturationJitter: 0,
  lightnessJitter: 0,
  jitterLength: 0,
};
const make = (set: string, name: string, props: Partial<Brush>): Brush => ({
  ...plain,
  id: (set + '-' + name).toLowerCase().replace(/[^a-z]+/g, '-'),
  set,
  name,
  ...props,
});

export const builtIn: Brush[] = [
  make('Basic', 'Round', {}),
  make('Basic', 'Hard round', { hardness: 1, size: 28 }),
  make('Basic', 'Soft round', { hardness: 0, size: 90, flow: 0.5, sizeLow: 0.6, flowLow: 0.1 }),
  make('Ink', 'Studio pen', { hardness: 1, size: 16, sizeLow: 0.12, sizeCurve: 1.5, spacing: 0.05, taperIn: 4, taperOut: 5 }),
  make('Ink', 'Fineliner', { hardness: 1, size: 7, sizeLow: 0.85, spacing: 0.08 }),
  make('Ink', 'Broad nib', { tip: 'square', hardness: 0.95, size: 34, roundness: 0.16, angle: -40, spacing: 0.03, sizeLow: 0.7 }),
  make('Ink', 'Brush pen', { hardness: 0.96, size: 46, sizeLow: 0.05, sizeCurve: 2.2, spacing: 0.04, taperIn: 1.5, taperOut: 7 }),
  make('Ink', 'Dry ink', { hardness: 1, size: 30, sizeLow: 0.2, sizeCurve: 1.4, spacing: 0.05, grain: 'paper', grainDepth: 0.75, grainScale: 0.8, flow: 0.8, taperIn: 1, taperOut: 3 }),
  make('Pencil', 'Sketch pencil', { tip: 'chalk', size: 9, flow: 0.5, spacing: 0.14, angleJitter: 1, grain: 'paper', grainDepth: 0.85, sizeLow: 0.55, flowLow: 0.12, flowCurve: 1.3, taperIn: 1, taperOut: 2 }),
  make('Pencil', 'Side of the lead', { tip: 'chalk', size: 58, flow: 0.14, spacing: 0.08, roundness: 0.42, angle: 35, angleJitter: 0.06, grain: 'paper', grainDepth: 0.9, sizeLow: 0.8, flowLow: 0.1 }),
  make('Pencil', 'Charcoal', { tip: 'chalk', size: 44, flow: 0.42, spacing: 0.1, angleJitter: 1, grain: 'paper', grainDepth: 0.78, grainScale: 1.8, sizeLow: 0.5, flowLow: 0.25 }),
  make('Pencil', 'Wax crayon', { hardness: 0.9, size: 26, flow: 0.55, spacing: 0.1, sizeJitter: 0.12, grain: 'canvas', grainDepth: 0.7, sizeLow: 0.75, flowLow: 0.3 }),
  make('Paint', 'Flat bristle', { tip: 'bristle', size: 64, follow: true, roundness: 0.9, spacing: 0.035, flow: 0.34, sizeLow: 0.65, flowLow: 0.4, taperOut: 1.2 }),
  make('Paint', 'Dry bristle', { tip: 'bristle', size: 84, follow: true, spacing: 0.05, flow: 0.24, grain: 'canvas', grainDepth: 0.8, grainScale: 1.5, sizeLow: 0.8, flowLow: 0.2 }),
  make('Paint', 'Gouache', { hardness: 0.88, size: 52, roundness: 0.72, angle: 20, spacing: 0.06, flow: 0.85, grain: 'noise', grainDepth: 0.22, grainScale: 3, sizeLow: 0.4 }),
  make('Paint', 'Wash', { hardness: 0.55, size: 120, opacity: 0.45, flow: 0.3, spacing: 0.07, grain: 'paper', grainDepth: 0.4, grainScale: 3.2, sizeLow: 0.5, flowLow: 0.2 }),
  make('Paint', 'Marbled oil', { tip: 'bristle', size: 72, follow: true, spacing: 0.035, flow: 0.5, sizeLow: 0.7, flowLow: 0.4, hueJitter: 0.18, saturationJitter: 0.15, lightnessJitter: 0.22, jitterLength: 3 }),
  make('Paint', 'Palette knife', { tip: 'square', hardness: 0.97, size: 70, roundness: 0.1, angle: 90, follow: true, spacing: 0.02, flow: 0.7, grain: 'noise', grainDepth: 0.4, grainScale: 3, sizeLow: 0.8 }),
  make('Air', 'Airbrush', { hardness: 0, size: 150, flow: 0.07, spacing: 0.06, sizeLow: 0.7, flowLow: 0.05, flowCurve: 1.6 }),
  make('Air', 'Mist', { tip: 'cloud', size: 210, flow: 0.12, spacing: 0.16, angleJitter: 1, scatter: 0.16, sizeJitter: 0.4, sizeLow: 0.8, flowLow: 0.15 }),
  make('Air', 'Spray can', { tip: 'speckle', size: 90, flow: 0.55, spacing: 0.16, angleJitter: 1, scatter: 0.12, sizeLow: 0.85, flowLow: 0.2 }),
  make('Air', 'Fine spatter', { tip: 'speckle', size: 60, flow: 0.95, spacing: 0.7, angleJitter: 1, scatter: 0.9, sizeJitter: 0.75, sizeLow: 0.6 }),
  make('Texture', 'Stone', { tip: 'chalk', size: 96, flow: 0.9, spacing: 0.3, angleJitter: 1, sizeJitter: 0.35, scatter: 0.12, grain: 'noise', grainDepth: 0.6, grainScale: 2.4, sizeLow: 0.8 }),
  make('Texture', 'Linen', { tip: 'square', hardness: 0.8, size: 100, flow: 0.5, spacing: 0.1, grain: 'canvas', grainDepth: 0.95, grainScale: 2, sizeLow: 0.9, flowLow: 0.3 }),
  make('Texture', 'Engraved lines', { hardness: 0.9, size: 80, flow: 0.7, spacing: 0.08, grain: 'lines', grainDepth: 0.98, sizeLow: 0.85, flowLow: 0.2 }),
  make('Texture', 'Confetti', { tip: 'square', hardness: 0.95, size: 20, roundness: 0.55, spacing: 1.1, scatter: 2.2, angleJitter: 1, sizeJitter: 0.7, sizeLow: 0.6, hueJitter: 0.5, lightnessJitter: 0.12 }),
  make('Texture', 'Foliage', { tip: 'chalk', size: 46, roundness: 0.5, spacing: 0.35, scatter: 0.6, angleJitter: 1, sizeJitter: 0.5, flow: 0.95, sizeLow: 0.6, hueJitter: 0.1, saturationJitter: 0.2, lightnessJitter: 0.3 }),
];
export const sets = [...new Set(builtIn.map((b) => b.set))];
export const defaultBrush = builtIn[0]!;
export const mine = 'My brushes';

type Limit = { label: string; min: number; max: number; percent?: boolean; unit?: string };
/** The settings that make a brush, in the order the editor shows them. */
export const brushLimits: Partial<Record<keyof Brush, Limit>> = {
  size: { label: 'Size', min: 1, max: 2048, unit: 'px' },
  opacity: { label: 'Opacity', min: 0.01, max: 1, percent: true },
  flow: { label: 'Flow', min: 0.01, max: 1, percent: true },
  hardness: { label: 'Hardness', min: 0, max: 1, percent: true },
  roundness: { label: 'Roundness', min: 0.05, max: 1, percent: true },
  angle: { label: 'Angle', min: -180, max: 180, unit: '°' },
  spacing: { label: 'Spacing', min: 0.02, max: 3, percent: true },
  scatter: { label: 'Scatter', min: 0, max: 3, percent: true },
  sizeJitter: { label: 'Size variation', min: 0, max: 1, percent: true },
  angleJitter: { label: 'Angle variation', min: 0, max: 1, percent: true },
  grainDepth: { label: 'Grain depth', min: 0, max: 1, percent: true },
  grainScale: { label: 'Grain scale', min: 0.25, max: 4, percent: true },
  sizeLow: { label: 'Lightest size', min: 0, max: 1, percent: true },
  sizeCurve: { label: 'Size response', min: 0.2, max: 5 },
  flowLow: { label: 'Lightest flow', min: 0, max: 1, percent: true },
  flowCurve: { label: 'Flow response', min: 0.2, max: 5 },
  taperIn: { label: 'Start taper', min: 0, max: 30 },
  taperOut: { label: 'End taper', min: 0, max: 30 },
  hueJitter: { label: 'Hue variation', min: 0, max: 1, percent: true },
  saturationJitter: { label: 'Saturation variation', min: 0, max: 1, percent: true },
  lightnessJitter: { label: 'Lightness variation', min: 0, max: 1, percent: true },
  jitterLength: { label: 'Color drift', min: 0, max: 40 },
};

/** Keeps only known settings inside their ranges. Files and storage are never trusted. */
export function readBrush(value: unknown, id: string): Brush | undefined {
  if (!value || typeof value !== 'object') return undefined;
  const from = value as Record<string, unknown>;
  if (typeof from.name !== 'string' || !from.name.trim()) return undefined;
  const b = { ...plain, id, set: mine, name: from.name.trim().slice(0, 60) } as Brush;
  if (typeof from.tip === 'string' && Object.hasOwn(tipNames, from.tip)) b.tip = from.tip as Tip;
  if (typeof from.grain === 'string' && Object.hasOwn(grainNames, from.grain)) b.grain = from.grain as Grain;
  b.follow = from.follow === true;
  for (const [key, { min, max }] of Object.entries(brushLimits)) {
    const n = from[key];
    if (typeof n === 'number' && Number.isFinite(n)) (b as unknown as Record<string, number>)[key] = Math.min(max, Math.max(min, n));
  }
  return b;
}

const kind = 'prism-brushes';
export const writeBrushes = (brushes: Brush[]) =>
  JSON.stringify({ format: kind, version: 1, brushes: brushes.map(({ id, set, ...rest }) => rest) }, null, 2);
export function readBrushes(text: string, id: () => string): Brush[] {
  let file: { format?: unknown; brushes?: unknown };
  try {
    file = JSON.parse(text);
  } catch {
    throw new Error('This file is not a brush file.');
  }
  if (file?.format !== kind || !Array.isArray(file.brushes)) throw new Error('This file is not a brush file.');
  const brushes = file.brushes.slice(0, 500).flatMap((b) => readBrush(b, id()) ?? []);
  if (!brushes.length) throw new Error('This file holds no brushes.');
  return brushes;
}
