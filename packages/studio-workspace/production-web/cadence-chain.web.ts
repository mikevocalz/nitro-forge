// Builds the Web Audio nodes for cadence-fx settings. Playback, WAV, stems and
// Splice's import all go through here, so what plays is what is exported.
import { compressor } from './cadence-compressor.web';
import { autoAt, masterSettings, type AutoPoint, type Fx, type Master, type Reverb } from './cadence-fx';

const gainOf = (db: number) => 10 ** (db / 20);
// Decaying noise whose highs die away first. One seed per channel keeps the
// room the same in every export.
const rooms = new WeakMap<BaseAudioContext, { key: string; buffer: AudioBuffer }[]>();
function room(ctx: BaseAudioContext, r: Reverb) {
  const key = [r.decay, r.predelay, r.tone].join();
  const made = rooms.get(ctx) ?? [];
  const hit = made.find((m) => m.key === key);
  if (hit) return hit.buffer;
  const rate = ctx.sampleRate, lead = Math.round((r.predelay / 1000) * rate), size = Math.ceil(r.decay * rate);
  const buffer = ctx.createBuffer(2, lead + size, rate);
  for (let c = 0; c < 2; c++) {
    const out = buffer.getChannelData(c);
    let seed = 9173 + c * 7919, low = 0;
    for (let i = 0; i < size; i++) {
      seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
      const at = i / size, cut = 1 - Math.exp((-2 * Math.PI * Math.min(r.tone * (1 - 0.75 * at), rate / 2.2)) / rate);
      low += (seed / 2147483648 - low) * cut;
      out[lead + i] = low * Math.exp(-6.9 * at) * Math.min(1, i / 80);
    }
  }
  rooms.set(ctx, [{ key, buffer }, ...made].slice(0, 6));
  return buffer;
}

export function trackChain(ctx: BaseAudioContext, fx: Fx | undefined, channels: number) {
  const input = ctx.createGain();
  let output: AudioNode = input;
  const nodes: AudioNode[] = [input];
  const link = (node: AudioNode) => { output.connect(node); output = node; nodes.push(node); };
  const eq = fx?.eq.on ? fx.eq.bands.map(() => ctx.createBiquadFilter()) : [];
  eq.forEach((node) => link(node));
  const comp = fx?.comp.on ? compressor(ctx, fx.comp, channels) : undefined;
  if (comp) link(comp.node);
  let space: { set(r: Reverb): void } | undefined;
  if (fx?.reverb.on) {
    const dry = ctx.createGain(), wet = ctx.createGain(), hall = ctx.createConvolver(), sum = ctx.createGain();
    output.connect(dry).connect(sum);
    output.connect(hall).connect(wet).connect(sum);
    nodes.push(dry, wet, hall, sum);
    output = sum;
    // The room is always stereo, which the pan control passes 3 dB louder than mono.
    if (channels === 1) sum.gain.value = Math.SQRT1_2;
    space = {
      set(r) {
        const buffer = room(ctx, r);
        if (hall.buffer !== buffer) hall.buffer = buffer;
        dry.gain.value = Math.cos((r.mix / 200) * Math.PI);
        wet.gain.value = Math.sin((r.mix / 200) * Math.PI) * 1.6;
      },
    };
  }
  function update(next: Fx | undefined) {
    if (!next) return;
    next.eq.bands.forEach((b, i) => eq[i] && shapeBand(eq[i], b));
    if (next.comp.on) comp?.set(next.comp);
    if (next.reverb.on) space?.set(next.reverb);
  }
  update(fx);
  return {
    input, output, update,
    reduction: comp?.reduction,
    disconnect: () => nodes.forEach((n) => n.disconnect()),
  };
}

export function shapeBand(node: BiquadFilterNode, b: Fx['eq']['bands'][number]) {
  // A band that is off becomes a peak with no gain, which passes everything.
  node.type = !b.enabled ? 'peaking' : b.type === 'high_pass' ? 'highpass' : b.type === 'low_shelf' ? 'lowshelf' : b.type === 'high_shelf' ? 'highshelf' : 'peaking';
  node.frequency.value = b.freqHz;
  // Web Audio reads a pass filter's Q in decibels.
  node.Q.value = b.type === 'high_pass' && b.enabled ? 20 * Math.log10(b.q) : b.q;
  node.gain.value = b.enabled ? b.gainDb : 0;
}

const ceiling = gainOf(-1);
export function masterChain(ctx: BaseAudioContext, master: Master) {
  const input = ctx.createGain(), low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter();
  input.channelCount = 2;
  input.channelCountMode = 'explicit';
  low.type = 'lowshelf';
  low.frequency.value = 120;
  high.type = 'highshelf';
  high.frequency.value = 7000;
  const comp = compressor(ctx, masterSettings(master).comp);
  const split = ctx.createChannelSplitter(2), join = ctx.createChannelMerger(2), push = ctx.createGain();
  const same = [ctx.createGain(), ctx.createGain()], cross = [ctx.createGain(), ctx.createGain()];
  const limit = compressor(ctx, { on: true, thresholdDb: -1.5, ratio: 20, kneeDb: 1, makeupDb: 0, attack: 0.3, release: 90 }, 2, 0.0015);
  const into = ctx.createGain(), clip = ctx.createWaveShaper(), output = ctx.createGain();
  // The limiter eases onto a peak; whatever slips past it stops here.
  clip.curve = new Float32Array([-1, 0, 1]);
  into.gain.value = 1 / ceiling;
  output.gain.value = ceiling;
  input.connect(low).connect(high).connect(comp.node);
  comp.node.connect(split);
  for (const c of [0, 1]) {
    split.connect(same[c]!, c).connect(join, 0, c);
    split.connect(cross[c]!, 1 - c).connect(join, 0, c);
  }
  join.connect(push).connect(limit.node);
  limit.node.connect(into).connect(clip).connect(output);
  function update(m: Master) {
    const s = masterSettings(m);
    low.gain.value = s.low;
    high.gain.value = s.high;
    comp.set(s.comp);
    push.gain.value = gainOf(s.gainDb);
    same.forEach((n) => { n.gain.value = (1 + s.width) / 2; });
    cross.forEach((n) => { n.gain.value = (1 - s.width) / 2; });
  }
  update(master);
  return { input, output, update, delay: limit.delay, reduction: limit.reduction };
}

/** Write an automation lane onto a parameter. `zero` is when beat 0 reaches it, in context time. */
export function automate(ctx: BaseAudioContext, param: AudioParam, points: AutoPoint[] | undefined, scale: number, rest: number, zero: number, beat: number) {
  const now = ctx.currentTime;
  param.cancelScheduledValues(0);
  if (!points?.length) { param.setValueAtTime(rest, now); return; }
  param.setValueAtTime(autoAt(points, (now - zero) / beat) * scale, now);
  for (const p of points) {
    const at = zero + p.beat * beat;
    if (at > now) param.linearRampToValueAtTime(p.value * scale, at);
  }
}
