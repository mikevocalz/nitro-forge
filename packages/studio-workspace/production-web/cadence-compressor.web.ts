// The browser's own compressor fades in from silence for about 150 ms, which
// takes the first beat out of an export, adds gain nobody asked for, and differs
// between browsers. This one starts open, adds nothing and is the same everywhere.
import type { Comp } from './cadence-fx';

const source = `registerProcessor('cadence-compressor', class extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return ['threshold', 'ratio', 'knee', 'makeup', 'attack', 'release'].map(name => ({ name, automationRate: 'k-rate' }));
  }
  constructor({ processorOptions: o }) {
    super();
    this.ahead = o.ahead; this.report = o.report; this.down = 0; this.at = 0; this.told = 0; this.most = 0;
    this.lines = [0, 1].map(() => new Float32Array(Math.max(1, o.ahead)));
    this.held = new Float32Array(Math.max(1, o.ahead));
  }
  process([input], [output], p) {
    const n = output[0].length, T = p.threshold[0], slope = 1 - 1 / p.ratio[0], W = p.knee[0], up = p.makeup[0];
    const a = Math.exp(-1 / (sampleRate * p.attack[0])), r = Math.exp(-1 / (sampleRate * p.release[0]));
    for (let i = 0; i < n; i++) {
      let top = 0;
      for (const c of input) { const v = Math.abs(c[i]); if (v > top) top = v; }
      let want = 0;
      if (top > 1e-6) {
        const over = 8.685889638 * Math.log(top) - T;
        want = 2 * over <= -W ? 0 : 2 * over < W ? slope * (over + W / 2) ** 2 / (2 * W) : slope * over;
      }
      if (this.ahead) {
        // The loudest need inside the window decides, so the gain is down before the peak arrives.
        this.held[this.at] = want;
        for (const v of this.held) if (v > want) want = v;
      }
      const k = want > this.down ? a : r;
      this.down = want + (this.down - want) * k;
      if (this.down > this.most) this.most = this.down;
      const g = Math.exp((up - this.down) * 0.1151292546);
      for (let c = 0; c < output.length; c++) {
        let v = input.length ? (input[c] || input[0])[i] : 0;
        if (this.ahead) { const line = this.lines[c], old = line[this.at]; line[this.at] = v; v = old; }
        output[c][i] = v * g;
      }
      if (this.ahead) this.at = (this.at + 1) % this.ahead;
    }
    if (this.report && (this.told += n) >= 1500) { this.port.postMessage(this.most); this.told = 0; this.most = 0; }
    return true;
  }
});`;

let url: string | undefined;
const ready = new WeakMap<BaseAudioContext, Promise<void>>();
/** Load the compressor into a context. Await this before building a mix in it. */
export function prepare(ctx: BaseAudioContext) {
  let done = ready.get(ctx);
  if (!done) {
    url ??= URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
    ready.set(ctx, done = ctx.audioWorklet.addModule(url));
    done.catch(() => ready.delete(ctx));
  }
  return done;
}

/** `channels` matches the source: a mono track widened here would pan 3 dB louder. `ahead` is a look-ahead in seconds, which also delays the output by that much. */
export function compressor(ctx: BaseAudioContext, comp: Comp, channels = 2, ahead = 0) {
  const live = ctx instanceof AudioContext;
  const node = new AudioWorkletNode(ctx, 'cadence-compressor', {
    outputChannelCount: [channels], processorOptions: { ahead: Math.round(ahead * ctx.sampleRate), report: live },
  });
  let down = 0;
  if (live) node.port.onmessage = (e) => { down = e.data; };
  const param = (name: string) => node.parameters.get(name)!;
  function set(c: Comp) {
    param('threshold').value = c.thresholdDb;
    param('ratio').value = c.ratio;
    param('knee').value = c.kneeDb;
    param('makeup').value = c.makeupDb;
    param('attack').value = c.attack / 1000;
    param('release').value = c.release / 1000;
  }
  set(comp);
  return { node, set, delay: Math.round(ahead * ctx.sampleRate) / ctx.sampleRate, reduction: () => down };
}
