import { useMemo, useState } from 'react';
import { SegmentedControl } from '@nitro-forge/studio-workspace/ui';
import { EQFrequencyGraph } from '@nitro-forge/editor-controls/audio/EQFrequencyGraph';
import { DynamicsTransferGraph } from '@nitro-forge/editor-controls/audio/DynamicsTransferGraph';
import { ChromeButton as Button } from '../../quill/embedding/quill-chrome.web';
import { MixRange } from './cadence-roll.web';
import { shapeBand } from './cadence-chain.web';
import { compCurve, flat, masterStyles, simple, sounds, type Fx, type Master } from './cadence-fx';
import type { Track } from './cadence-audio.web';

type Edit<T> = (value: T, remember?: boolean) => void;

export function Slide({ label, value, min = 0, max = 100, step = 1, text, disabled, change }: {
  label: string; value: number; min?: number; max?: number; step?: number; text?: string; disabled?: boolean;
  change: (value: number, remember: boolean) => void;
}) {
  return <label className="cd-slide">
    {label}<output>{text ?? value}</output>
    <MixRange min={min} max={max} step={step} value={value} disabled={disabled} aria-label={label} aria-valuetext={text} change={change} />
  </label>;
}

/** A level meter. `useMeters` finds it by `source` and moves it without rendering. */
export function Meter({ source, label }: { source: string; label: string }) {
  return <span className="cd-meter" data-meter={source} role="meter" aria-label={label} aria-valuemin={-60} aria-valuemax={0} aria-valuenow={-60}>
    <i /><u />
  </span>;
}

const signed = (v: number, unit = 'dB') => (v > 0 ? '+' : '') + +v.toFixed(1) + ' ' + unit;
const hertz = (v: number) => (v >= 1000 ? +(v / 1000).toFixed(1) + ' kHz' : Math.round(v) + ' Hz');

// The curve on screen is measured from the browser's own filters, not redrawn from a formula.
let probe: OfflineAudioContext | undefined;
function response(bands: Fx['eq']['bands']) {
  probe ??= new OfflineAudioContext(1, 1, 44100);
  const hz = Float32Array.from({ length: 121 }, (_, i) => 20 * 1000 ** (i / 120));
  const total = new Float32Array(121), mag = new Float32Array(121), phase = new Float32Array(121);
  for (const band of bands) {
    const node = probe.createBiquadFilter();
    shapeBand(node, band);
    node.getFrequencyResponse(hz, mag, phase);
    mag.forEach((m, i) => { total[i]! += 20 * Math.log10(Math.max(m, 1e-6)); });
  }
  return Array.from(hz, (f, i) => ({ hz: f, db: total[i]! }));
}

export function SoundPanel({ track, disabled, change, close }: {
  track: Track; disabled: boolean; change: Edit<Fx>; close(): void;
}) {
  const fx = track.fx ?? flat;
  const [view, setView] = useState<'simple' | 'detail'>('simple');
  const [band, setBand] = useState(1);
  const shape = useMemo(() => response(fx.eq.bands), [fx.eq.bands]);
  const curve = useMemo(() => compCurve(fx.comp), [fx.comp]);
  const setBandTo = (i: number, patch: Partial<Fx['eq']['bands'][number]>, remember = true) =>
    change({ ...fx, eq: { on: true, bands: fx.eq.bands.map((b, j) => (i === j ? { ...b, ...patch } : b)) } }, remember);
  const comp = (patch: Partial<Fx['comp']>, remember = true) => change({ ...fx, comp: { ...fx.comp, ...patch } }, remember);
  const reverb = (patch: Partial<Fx['reverb']>, remember = true) => change({ ...fx, reverb: { ...fx.reverb, ...patch } }, remember);
  const using = sounds.find((s) => JSON.stringify(s.fx) === JSON.stringify(fx))?.name;
  const chosen = fx.eq.bands[band]!;
  return <section className="cd-dock cd-sound" aria-label={track.name + ' sound'} style={{ '--hue': track.color } as React.CSSProperties}>
    <header>
      <b>{track.name}</b>
      <SegmentedControl aria-label="Sound view" options={[{ value: 'simple', label: 'Simple' }, { value: 'detail', label: 'Detailed' }]}
        value={view} onChange={(v: string) => setView(v as typeof view)} />
      <span className="nf-gap" />
      <Button label="Reset sound" disabled={disabled || !track.fx} onPress={() => change(flat)}>Reset</Button>
      <Button icon="close" label="Close sound" onPress={close} />
    </header>
    {view === 'simple' ? <div className="cd-simple">
      <div role="group" aria-label="Sound presets" className="cd-presets">
        {sounds.map((s) => <Button key={s.name} label={s.name} pressed={using === s.name} disabled={disabled} onPress={() => change(s.fx)}>{s.name}</Button>)}
      </div>
      <div className="cd-macros">
        {Object.values(simple).map((m) => {
          const value = m.get(fx);
          return <div key={m.label}>
            <Slide label={m.label} min={m.min} value={value} disabled={disabled} change={(v, remember) => change(m.set(fx, v), remember)} />
            <small><span>{m.low}</span><span>{m.high}</span></small>
          </div>;
        })}
      </div>
    </div> : <div className="cd-detail">
      <fieldset disabled={disabled}>
        <legend><Button label="EQ" pressed={fx.eq.on} disabled={disabled} onPress={() => change({ ...fx, eq: { ...fx.eq, on: !fx.eq.on } })}>EQ</Button></legend>
        <EQFrequencyGraph label={track.name + ' EQ'} bands={fx.eq.bands} response={shape} height={150} disabled={disabled} selectedIndex={band} onSelect={setBand}
          onBandCommit={(i, edit) => setBandTo(i, edit)} onEnabledCommit={(i, enabled) => setBandTo(i, { enabled })} />
        <Slide label="Width (Q)" min={0.2} max={8} step={0.1} value={+chosen.q.toFixed(1)} disabled={disabled} change={(q, remember) => setBandTo(band, { q }, remember)} />
      </fieldset>
      <fieldset disabled={disabled}>
        <legend>
          <Button label="Compressor" pressed={fx.comp.on} disabled={disabled} onPress={() => comp({ on: !fx.comp.on })}>Compressor</Button>
          <span className="cd-gr" data-reduction="track">0 dB</span>
        </legend>
        <div className="cd-comp">
          <DynamicsTransferGraph label={track.name + ' compressor'} params={fx.comp} curve={curve} maxSize={150} disabled={disabled}
            onThresholdCommit={(thresholdDb) => comp({ thresholdDb, on: true })} onRatioCommit={(ratio) => comp({ ratio, on: true })} />
          <div>
            <Slide label="Attack" min={1} max={100} value={fx.comp.attack} text={fx.comp.attack + ' ms'} disabled={disabled} change={(attack, r) => comp({ attack }, r)} />
            <Slide label="Release" min={20} max={800} step={10} value={fx.comp.release} text={fx.comp.release + ' ms'} disabled={disabled} change={(release, r) => comp({ release }, r)} />
            <Slide label="Knee" max={24} value={fx.comp.kneeDb} text={fx.comp.kneeDb + ' dB'} disabled={disabled} change={(kneeDb, r) => comp({ kneeDb }, r)} />
            <Slide label="Make-up" max={18} step={0.5} value={fx.comp.makeupDb} text={signed(fx.comp.makeupDb)} disabled={disabled} change={(makeupDb, r) => comp({ makeupDb }, r)} />
          </div>
        </div>
      </fieldset>
      <fieldset disabled={disabled}>
        <legend><Button label="Reverb" pressed={fx.reverb.on} disabled={disabled} onPress={() => reverb({ on: !fx.reverb.on })}>Reverb</Button></legend>
        <Slide label="Amount" value={fx.reverb.mix} text={fx.reverb.mix + '%'} disabled={disabled} change={(mix, r) => reverb({ mix, on: true }, r)} />
        <Slide label="Length" min={0.2} max={6} step={0.1} value={fx.reverb.decay} text={fx.reverb.decay.toFixed(1) + ' s'} disabled={disabled} change={(decay, r) => reverb({ decay }, r)} />
        <Slide label="Delay before" max={120} value={fx.reverb.predelay} text={fx.reverb.predelay + ' ms'} disabled={disabled} change={(predelay, r) => reverb({ predelay }, r)} />
        <Slide label="Brightness" min={1000} max={14000} step={100} value={fx.reverb.tone} text={hertz(fx.reverb.tone)} disabled={disabled} change={(tone, r) => reverb({ tone }, r)} />
      </fieldset>
    </div>}
  </section>;
}

export type Reading = { lufs: number; peakDb: number };
export function MasterPanel({ master, disabled, reading, measuring, change, measure, match, close }: {
  master: Master | undefined; disabled: boolean; reading: Reading | undefined; measuring: boolean;
  change: Edit<Master | undefined>; measure(): void; match(): void; close(): void;
}) {
  const on = !!master;
  return <section className="cd-dock cd-master" aria-label="Mastering">
    <header>
      <b>Mastering</b>
      <span className="cd-gr" data-reduction="master">0 dB</span>
      <span className="nf-gap" />
      <Button icon="close" label="Close mastering" onPress={close} />
    </header>
    <div className="cd-simple">
      <div role="group" aria-label="Mastering style" className="cd-presets">
        <Button label="Mastering off" pressed={!on} disabled={disabled} onPress={() => change(undefined)}>Off</Button>
        {masterStyles.map((style) => <Button key={style} label={style} pressed={master?.style === style} disabled={disabled}
          onPress={() => change({ amount: 60, gainDb: 0, ...master, style })}>{style}</Button>)}
      </div>
      <div className="cd-macros">
        <Slide label="Intensity" value={master?.amount ?? 0} text={(master?.amount ?? 0) + '%'} disabled={disabled || !on}
          change={(amount, remember) => change({ ...master!, amount }, remember)} />
        <Slide label="Volume" min={-12} max={12} step={0.5} value={master?.gainDb ?? 0} text={signed(master?.gainDb ?? 0)} disabled={disabled || !on}
          change={(gainDb, remember) => change({ ...master!, gainDb }, remember)} />
        <div className="cd-loud">
          <output aria-live="polite">{measuring ? 'Measuring…' : !reading ? 'Not measured' : reading.lufs === -Infinity ? 'Silent' :
            <>{reading.lufs.toFixed(1)} LUFS<small>peak {reading.peakDb.toFixed(1)} dB</small></>}</output>
          <Button label="Measure loudness" disabled={disabled || measuring} onPress={measure}>Measure</Button>
          <Button label="Match −14 LUFS" title="Sets Volume so the finished mix measures −14 LUFS, a common streaming level" disabled={disabled || measuring || !on} onPress={match}>Match −14 LUFS</Button>
        </div>
      </div>
    </div>
  </section>;
}
