import { adjustments, type AdjustType } from './adjust';
import { layer, type Layer } from './model';

export type Step = { type: AdjustType; values?: Record<string, number>; opacity?: number; blend?: Layer['blend']; from?: string; to?: string };
export interface Preset {
  id: string;
  name: string;
  steps: Step[];
}
const preset = (name: string, ...steps: Step[]): Preset => ({ id: 'forge-' + name.toLowerCase().replace(/[^a-z]+/g, '-'), name, steps });

/** Each is only a stack of ordinary adjustment layers, so every setting stays editable. */
export const builtInPresets: Preset[] = [
  preset('Clear day', { type: 'levels', values: { black: 10, white: 244, gamma: 1.06 } }, { type: 'vibrance', values: { vibrance: 34 } }),
  preset('Late sun', { type: 'whiteBalance', values: { warmth: 38, tint: 6 } }, { type: 'curves', values: { p0: 8, p1: 58, p2: 136, p3: 204, p4: 250 } }),
  preset('Harbor', { type: 'whiteBalance', values: { warmth: -30, tint: -6 } }, { type: 'colorBalance', values: { r0: -18, b0: 16, r2: 10, b2: -8 } }, { type: 'exposure', values: { contrast: 10 } }),
  preset('Copper and teal', { type: 'colorBalance', values: { r0: -34, g0: 4, b0: 26, r1: 8, b1: -6, r2: 30, g2: 6, b2: -26 } }, { type: 'exposure', values: { contrast: 12 } }),
  preset('Soft print', { type: 'curves', values: { p0: 34, p1: 84, p2: 138, p3: 190, p4: 236 } }, { type: 'vibrance', values: { vibrance: -22 } }),
  preset('Old album', { type: 'curves', values: { p0: 30, p1: 76, p2: 134, p3: 194, p4: 238 } }, { type: 'whiteBalance', values: { warmth: 30, tint: 14 } }, { type: 'hsl', values: { saturation: -24 } }),
  preset('Overcast', { type: 'hsl', values: { saturation: -38 } }, { type: 'whiteBalance', values: { warmth: -14 } }, { type: 'levels', values: { gamma: 1.14, outBlack: 14 } }),
  preset('Vivid', { type: 'vibrance', values: { vibrance: 62, saturation: 12 } }, { type: 'curves', values: { p1: 52, p3: 204 } }),
  preset('Silver', { type: 'blackWhite', values: { red: 34, green: 52, blue: 14 } }, { type: 'curves', values: { p1: 56, p3: 202 } }),
  preset('Hard mono', { type: 'blackWhite', values: { red: 70, green: 40, blue: -10 } }, { type: 'levels', values: { black: 42, white: 216 } }),
  preset('Sepia card', { type: 'gradientMap', from: '#2a1a12', to: '#f6e6c8' }, { type: 'exposure', values: { contrast: 6 } }),
  preset('Night blue', { type: 'exposure', values: { stops: -1.1 } }, { type: 'gradientMap', from: '#04081f', to: '#9fc4ff', opacity: 0.62 }),
  preset('Dusk duotone', { type: 'gradientMap', from: '#2b1055', to: '#ff9e6d' }),
  preset('Mint duotone', { type: 'gradientMap', from: '#0b2b33', to: '#c8ffd9' }),
  preset('Screen print', { type: 'vibrance', values: { vibrance: 40 } }, { type: 'posterize', values: { levels: 4 } }),
  preset('Photocopy', { type: 'exposure', values: { contrast: 20 } }, { type: 'threshold', values: { level: 122 } }),
  preset('Negative', { type: 'invert' }, { type: 'whiteBalance', values: { warmth: -20 } }),
  preset('Bleached', { type: 'blackWhite', opacity: 0.55, blend: 'overlay' }, { type: 'hsl', values: { saturation: -30 } }),
];

/** The layers a preset adds, back to front. */
export const presetLayers = (preset: Preset, props: Partial<Layer>): Layer[] =>
  preset.steps.map((s) =>
    layer('adjust', {
      ...props,
      name: preset.name + ': ' + adjustments[s.type].label.toLowerCase(),
      adjust: { type: s.type, values: { ...s.values } },
      opacity: s.opacity ?? 1,
      blend: s.blend ?? 'source-over',
      ...(s.type === 'gradientMap' && { fill: s.from ?? '#000000', gradient: { end: s.to ?? '#ffffff', angle: 0 } }),
    })
  );

/** What the visible adjustment layers do now. Masks and clips belong to one picture, so they stay behind. */
export const currentSteps = (layers: Layer[]): Step[] =>
  layers
    .filter((l) => l.kind === 'adjust' && l.adjust && l.visible && !l.clip && l.opacity > 0)
    .map((l) => ({
      type: l.adjust!.type,
      values: { ...l.adjust!.values },
      opacity: l.opacity,
      blend: l.blend,
      ...(l.adjust!.type === 'gradientMap' && { from: l.fill, to: l.gradient?.end ?? '#ffffff' }),
    }));

const color = (v: unknown) => typeof v === 'string' && /^#[\da-f]{6}$/i.test(v);
const blends = ['source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten', 'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];
/** Storage is never trusted: unknown types, settings and colors are dropped. */
export function readPreset(value: unknown): Preset | undefined {
  const v = value as Partial<Preset> | null;
  if (!v || typeof v.id !== 'string' || typeof v.name !== 'string' || !v.name.trim() || !Array.isArray(v.steps)) return undefined;
  const steps = v.steps.slice(0, 40).flatMap((s): Step[] => {
    if (!s || !Object.hasOwn(adjustments, s.type)) return [];
    const values: Record<string, number> = {};
    for (const { key, min, max } of adjustments[s.type].settings) {
      const n = s.values?.[key];
      if (typeof n === 'number' && Number.isFinite(n)) values[key] = Math.min(max, Math.max(min, n));
    }
    return [
      {
        type: s.type,
        values,
        opacity: typeof s.opacity === 'number' && s.opacity >= 0 && s.opacity <= 1 ? s.opacity : 1,
        blend: blends.includes(s.blend ?? '') ? s.blend! : 'source-over',
        ...(color(s.from) && { from: s.from! }),
        ...(color(s.to) && { to: s.to! }),
      },
    ];
  });
  return steps.length ? { id: v.id, name: v.name.trim().slice(0, 60), steps } : undefined;
}
