// What a track or the master can do to its sound, as plain data. The graph that
// plays it is in cadence-chain.web.ts. Everything here runs without a browser.
export type EqBand = {
  type: 'high_pass' | 'low_shelf' | 'peak' | 'high_shelf';
  freqHz: number;
  gainDb: number;
  q: number;
  enabled: boolean;
};
/** Times are in milliseconds. */
export type Comp = {
  on: boolean; thresholdDb: number; ratio: number; kneeDb: number; makeupDb: number; attack: number; release: number;
};
/** `decay` in seconds, `predelay` in milliseconds, `tone` is the damping cutoff in Hz, `mix` in percent. */
export type Reverb = { on: boolean; decay: number; predelay: number; tone: number; mix: number };
export type Fx = { eq: { on: boolean; bands: EqBand[] }; comp: Comp; reverb: Reverb };
export type AutoParam = 'level' | 'pan';
/** `beat` counts from the start of the project, so tempo changes keep the shape. */
export type AutoPoint = { beat: number; value: number };
export type Automation = Partial<Record<AutoParam, AutoPoint[]>>;

export const autoRange = { level: { min: 0, max: 100, rest: 100 }, pan: { min: -100, max: 100, rest: 0 } } as const;

const bands = (cut: number, low: number, body: number, presence: number, air: number, hz = [70, 110, 420, 3000, 9000]): EqBand[] => [
  { type: 'high_pass', freqHz: hz[0]!, gainDb: 0, q: 0.7, enabled: cut > 0 },
  { type: 'low_shelf', freqHz: hz[1]!, gainDb: low, q: 0.7, enabled: true },
  { type: 'peak', freqHz: hz[2]!, gainDb: body, q: 1, enabled: true },
  { type: 'peak', freqHz: hz[3]!, gainDb: presence, q: 1, enabled: true },
  { type: 'high_shelf', freqHz: hz[4]!, gainDb: air, q: 0.7, enabled: true },
];
export const flat: Fx = {
  eq: { on: false, bands: bands(0, 0, 0, 0, 0) },
  comp: { on: false, thresholdDb: -20, ratio: 3, kneeDb: 6, makeupDb: 0, attack: 10, release: 160 },
  reverb: { on: false, decay: 1.6, predelay: 12, tone: 6000, mix: 22 },
};
const sound = (eq: EqBand[], comp: Partial<Comp>, reverb?: Partial<Reverb>): Fx => ({
  eq: { on: true, bands: eq },
  comp: { ...flat.comp, on: true, ...comp },
  reverb: { ...flat.reverb, on: !!reverb, ...reverb },
});
export const sounds: { name: string; fx: Fx }[] = [
  { name: 'Clear voice', fx: sound(bands(1, -1.5, -3, 3, 2.5, [90, 180, 340, 3400, 10000]), { thresholdDb: -24, ratio: 3, makeupDb: 4, attack: 8, release: 120 }, { decay: 1.1, mix: 12, predelay: 20 }) },
  { name: 'Tight drums', fx: sound(bands(0, 2.5, -4, 2, 2), { thresholdDb: -22, ratio: 4, makeupDb: 4, attack: 22, release: 90 }) },
  { name: 'Solid bass', fx: sound(bands(1, 3, -2.5, 1.5, -4, [32, 90, 300, 900, 5000]), { thresholdDb: -26, ratio: 4.5, makeupDb: 5, attack: 14, release: 180 }) },
  { name: 'Warm keys', fx: sound(bands(1, 1.5, 1.5, -1.5, -3, [45, 160, 380, 2600, 7500]), { thresholdDb: -20, ratio: 2, makeupDb: 2 }, { decay: 2.2, tone: 4200, mix: 24 }) },
  { name: 'Open air', fx: sound(bands(1, -3, -1.5, 1.5, 5, [140, 220, 420, 3200, 9500]), { thresholdDb: -20, ratio: 1.8, makeupDb: 1 }, { decay: 3.6, predelay: 28, tone: 9000, mix: 34 }) },
];

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

/**
 * Three plain controls over the same settings the detailed view edits. Each one
 * reads its position back from those settings, so the two views never disagree.
 */
export const simple = {
  tone: {
    label: 'Tone', low: 'Dark', high: 'Bright', min: -100,
    get: (fx: Fx) => (fx.eq.on ? clamp(Math.round((fx.eq.bands[4]!.gainDb / 9) * 100), -100, 100) : 0),
    set: (fx: Fx, v: number): Fx => ({
      ...fx,
      eq: {
        on: true,
        bands: fx.eq.bands.map((b, i) => i === 4 ? { ...b, gainDb: v * 0.09 } : i === 1 ? { ...b, gainDb: v * -0.05 } : b),
      },
    }),
  },
  punch: {
    label: 'Punch', low: 'Natural', high: 'Firm', min: 0,
    get: (fx: Fx) => (fx.comp.on ? clamp(Math.round(((-10 - fx.comp.thresholdDb) / 26) * 100), 0, 100) : 0),
    set: (fx: Fx, v: number): Fx => ({
      ...fx,
      comp: { ...fx.comp, on: v > 0, thresholdDb: -10 - v * 0.26, ratio: 1.5 + v * 0.04, makeupDb: v * 0.08 },
    }),
  },
  space: {
    label: 'Space', low: 'Dry', high: 'Deep', min: 0,
    get: (fx: Fx) => (fx.reverb.on ? fx.reverb.mix : 0),
    set: (fx: Fx, v: number): Fx => ({ ...fx, reverb: { ...fx.reverb, on: v > 0, mix: v } }),
  },
};

export type MasterStyle = 'Balanced' | 'Warm' | 'Bright' | 'Loud' | 'Wide';
/** `gainDb` is added before the limiter; loudness matching sets it. */
export type Master = { style: MasterStyle; amount: number; gainDb: number };
const styles: Record<MasterStyle, { low: number; high: number; thresholdDb: number; ratio: number; push: number; width: number }> = {
  Balanced: { low: 1, high: 1.2, thresholdDb: -18, ratio: 1.8, push: 2, width: 1.05 },
  Warm: { low: 2.4, high: -1.8, thresholdDb: -20, ratio: 1.9, push: 2, width: 1 },
  Bright: { low: -0.8, high: 3.2, thresholdDb: -18, ratio: 1.7, push: 2, width: 1.08 },
  Loud: { low: 1.4, high: 1.6, thresholdDb: -26, ratio: 3, push: 7, width: 1 },
  Wide: { low: 0.6, high: 1.6, thresholdDb: -16, ratio: 1.5, push: 1.5, width: 1.45 },
};
export const masterStyles = Object.keys(styles) as MasterStyle[];
export function masterSettings(m: Master) {
  const s = styles[m.style], a = clamp(m.amount, 0, 100) / 100;
  return {
    low: s.low * a, high: s.high * a, width: 1 + (s.width - 1) * a, gainDb: s.push * a + m.gainDb,
    comp: { on: true, thresholdDb: s.thresholdDb * a, ratio: 1 + (s.ratio - 1) * a, kneeDb: 8, makeupDb: 0, attack: 24, release: 220 } satisfies Comp,
  };
}

/** The value at a beat: held before the first point and after the last, straight in between. */
export function autoAt(points: readonly AutoPoint[], beat: number) {
  const next = points.findIndex((p) => p.beat > beat);
  if (next === 0) return points[0]!.value;
  if (next < 0) return points[points.length - 1]!.value;
  const a = points[next - 1]!, b = points[next]!;
  return a.value + ((b.value - a.value) * (beat - a.beat)) / (b.beat - a.beat);
}
/** Move point `index`, or add one when it is missing. A point never passes its neighbours. */
export function placePoint(points: readonly AutoPoint[], index: number | undefined, beat: number, value: number, param: AutoParam) {
  const { min, max } = autoRange[param];
  value = clamp(Math.round(value), min, max);
  beat = Math.max(0, beat);
  if (index === undefined) {
    const same = points.findIndex((p) => p.beat === beat);
    if (same >= 0) return { points: points.map((p, i) => (i === same ? { beat, value } : p)), index: same };
    const list = [...points, { beat, value }].sort((a, b) => a.beat - b.beat);
    return { points: list, index: list.findIndex((p) => p.beat === beat) };
  }
  const low = points[index - 1] ? points[index - 1]!.beat + 0.0625 : 0;
  const high = points[index + 1] ? points[index + 1]!.beat - 0.0625 : Infinity;
  return { points: points.map((p, i) => (i === index ? { beat: clamp(beat, low, high), value } : p)), index };
}

/** What comes out of the compressor for a steady level going in, in dB. The worklet uses the same curve. */
export function compress(c: Pick<Comp, 'thresholdDb' | 'ratio' | 'kneeDb' | 'makeupDb'>, inDb: number) {
  const over = inDb - c.thresholdDb, slope = 1 - 1 / c.ratio, w = c.kneeDb;
  const down = 2 * over <= -w ? 0 : 2 * over < w ? (slope * (over + w / 2) ** 2) / (2 * w) : slope * over;
  return inDb - down + c.makeupDb;
}
export const compCurve = (c: Comp) => Array.from({ length: 61 }, (_, i) => ({ inDb: i - 60, outDb: compress(c, i - 60) }));

/** Integrated loudness in LUFS (ITU-R BS.1770: K weighting, 400 ms blocks, both gates). -Infinity for silence. */
export function loudness(channels: readonly Float32Array[], rate: number) {
  const step = Math.round(rate / 10);
  const sums = new Float64Array(Math.floor((channels[0]?.length ?? 0) / step));
  const shelf = (() => {
    const K = Math.tan((Math.PI * 1681.974450955533) / rate), Q = 0.7071752369554196;
    const Vh = 10 ** (3.999843853973347 / 20), Vb = Vh ** 0.4996667741545416, a = 1 + K / Q + K * K;
    return [(Vh + (Vb * K) / Q + K * K) / a, (2 * (K * K - Vh)) / a, (Vh - (Vb * K) / Q + K * K) / a, (2 * (K * K - 1)) / a, (1 - K / Q + K * K) / a] as const;
  })();
  const pass = (() => {
    const K = Math.tan((Math.PI * 38.13547087602444) / rate), Q = 0.5003270373238773, a = 1 + K / Q + K * K;
    return [(2 * (K * K - 1)) / a, (1 - K / Q + K * K) / a] as const;
  })();
  for (const data of channels) {
    let s1 = 0, s2 = 0, p1 = 0, p2 = 0;
    for (let i = 0; i < sums.length * step; i++) {
      const v = data[i]!, a = shelf[0] * v + s1;
      s1 = shelf[1] * v - shelf[3] * a + s2;
      s2 = shelf[2] * v - shelf[4] * a;
      const b = a + p1;
      p1 = -2 * a - pass[0] * b + p2;
      p2 = a - pass[1] * b;
      sums[(i / step) | 0]! += b * b;
    }
  }
  const blocks: number[] = [];
  for (let i = 0; i + 3 < sums.length; i++) blocks.push((sums[i]! + sums[i + 1]! + sums[i + 2]! + sums[i + 3]!) / (4 * step));
  const lufs = (power: number) => -0.691 + 10 * Math.log10(power);
  const mean = (list: number[]) => list.reduce((a, b) => a + b, 0) / list.length;
  const heard = blocks.filter((p) => lufs(p) > -70);
  if (!heard.length) return -Infinity;
  const gate = lufs(mean(heard)) - 10;
  return lufs(mean(heard.filter((p) => lufs(p) > gate)));
}

/** Seconds of reverb that ring on after the last sample. */
export const tail = (tracks: readonly { fx?: Fx | undefined }[]) =>
  Math.max(0, ...tracks.map((t) => (t.fx?.reverb.on && t.fx.reverb.mix ? t.fx.reverb.decay + t.fx.reverb.predelay / 1000 : 0)));
/** Changes to this rebuild the graph; everything else moves while it plays. */
export const chainShape = (tracks: readonly { fx?: Fx | undefined; master?: Master | undefined }[]) =>
  tracks.map((t) => [t.fx?.eq.on, t.fx?.comp.on, t.fx?.reverb.on].map(Number).join('')).join() + !!tracks[0]?.master;
