import { useEffect, useRef, useState, type RefObject } from 'react';
import { autoRange, placePoint, type AutoParam, type AutoPoint } from './cadence-fx';
import type { mix, Bus } from './cadence-audio.web';

const say = (param: AutoParam, v: number) => param === 'level' ? v + '%' : !v ? 'Center' : (v < 0 ? 'Left ' : 'Right ') + Math.abs(v);

/** Draw level or pan changes over a track. Tap to add a point, drag to move it, Delete or double-tap to remove it. */
export function AutoLane({ name, param, points = [], beats, disabled, change }: {
  name: string; param: AutoParam; points?: AutoPoint[] | undefined; beats: number; disabled: boolean;
  change(points: AutoPoint[], remember: boolean): void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const drag = useRef<{ index: number; first: boolean } | undefined>(undefined);
  const [held, hold] = useState<number>();
  const { min, max, rest } = autoRange[param];
  const y = (value: number) => 8 + 84 * (1 - (value - min) / (max - min));
  function at(e: { clientX: number; clientY: number; shiftKey: boolean }) {
    const r = box.current!.getBoundingClientRect();
    const beat = ((e.clientX - r.left) / r.width) * beats;
    const value = max - (((e.clientY - r.top) / r.height) * 100 - 8) / 84 * (max - min);
    return { beat: Math.min(beats, e.shiftKey ? beat : Math.round(beat * 4) / 4), value: Math.abs(value - rest) < (max - min) * 0.03 ? rest : value };
  }
  function move(index: number | undefined, beat: number, value: number, remember: boolean) {
    const next = placePoint(points, index, beat, value, param);
    change(next.points, remember);
    return next.index;
  }
  const remove = (index: number) => change(points.filter((_, i) => i !== index), true);
  const first = points[0]?.value ?? rest, last = points[points.length - 1]?.value ?? rest;
  const line = [[0, first], ...points.map((p) => [p.beat, p.value]), [beats, last]].map(([b, v]) => (b! / beats) * 100 + ',' + y(v!)).join(' ');
  return <div ref={box} className="cd-auto" role="group" aria-label={name + ' ' + param + ' automation'} data-disabled={disabled} data-empty={!points.length}
    onPointerDown={(e) => {
      if (disabled || e.button) return;
      const dot = (e.target as HTMLElement).dataset.point;
      e.currentTarget.setPointerCapture(e.pointerId);
      const p = at(e);
      const index = dot === undefined ? move(undefined, p.beat, p.value, true) : Number(dot);
      drag.current = { index, first: dot !== undefined };
      hold(index);
    }}
    onPointerMove={(e) => {
      if (!drag.current) return;
      const p = at(e);
      move(drag.current.index, p.beat, p.value, drag.current.first);
      drag.current.first = false;
    }}
    onPointerUp={() => { drag.current = undefined; hold(undefined); }}
    onPointerCancel={() => { drag.current = undefined; hold(undefined); }}
    onDoubleClick={(e) => { const dot = (e.target as HTMLElement).dataset.point; if (dot !== undefined && !disabled) remove(Number(dot)); }}>
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <polygon points={`0,${y(param === 'pan' ? 0 : min)} ${line} 100,${y(param === 'pan' ? 0 : min)}`} />
      <polyline points={line} data-empty={!points.length} />
    </svg>
    {points.map((p, i) => <button key={i} data-point={i} data-held={held === i} disabled={disabled} style={{ left: (p.beat / beats) * 100 + '%', top: y(p.value) + '%' }}
      aria-label={`${name} ${param} point, beat ${+(p.beat + 1).toFixed(2)}, ${say(param, p.value)}`}
      onKeyDown={(e) => {
        const by = { ArrowUp: [0, 1], ArrowDown: [0, -1], PageUp: [0, 10], PageDown: [0, -10], ArrowLeft: [-0.25, 0], ArrowRight: [0.25, 0] }[e.key];
        if (e.key === 'Delete' || e.key === 'Backspace') remove(i);
        else if (by) move(i, Math.min(beats, p.beat + by[0]!), p.value + by[1]!, !e.repeat);
        else return;
        e.preventDefault();
      }}>{held === i && <span>{say(param, p.value)}</span>}</button>)}
  </div>;
}

type Run = ReturnType<typeof mix>;
const floor = -60;
/**
 * Moves every meter under `root` while the mix plays. Reading sixty times a
 * second through React would redraw the whole mixer, so this writes to the page.
 */
export function useMeters(root: RefObject<HTMLElement | null>, run: RefObject<Run | null>, playing: boolean, selected: number) {
  useEffect(() => {
    const host = root.current;
    if (!host || !playing) return;
    const samples = new Float32Array(2048), state = new Map<string, { db: number; peak: number; since: number }>();
    let frame = 0, then = performance.now(), spoken = 0;
    function draw(now: number) {
      const mix = run.current, passed = (now - then) / 1000;
      then = now;
      const speak = now - spoken > 400;
      if (speak) spoken = now;
      host!.querySelectorAll<HTMLElement>('[data-meter]').forEach((el) => {
        const key = el.dataset.meter!;
        const tap = !mix ? undefined : key[0] === 't' ? mix.strip(Number(key.slice(1)))?.meter : key[0] === 'o' ? mix.outputs[Number(key[1])] : mix.bus(key as Bus['name']);
        let top = 0;
        if (tap) {
          tap.getFloatTimeDomainData(samples);
          for (const v of samples) top = Math.max(top, Math.abs(v));
        }
        const heard = Math.max(floor, 20 * Math.log10(top || 1e-9));
        const was = state.get(key) ?? { db: floor, peak: floor, since: 0 };
        const db = Math.max(heard, was.db - 28 * passed);
        const hold = heard >= was.peak || now - was.since > 1400;
        const next = { db: Math.max(floor, db), peak: hold ? heard : was.peak, since: hold ? now : was.since };
        state.set(key, next);
        el.style.setProperty('--level', String(1 - next.db / floor));
        el.style.setProperty('--peak', String(1 - next.peak / floor));
        if (top >= 1) el.dataset.clip = 'true';
        if (speak) el.setAttribute('aria-valuenow', String(Math.round(next.db)));
      });
      host!.querySelectorAll<HTMLElement>('[data-reduction]').forEach((el) => {
        const down = (el.dataset.reduction === 'master' ? mix?.reduction : mix?.strip(selected)?.reduction)?.() ?? 0;
        const text = down < 0.05 ? '0 dB' : '−' + down.toFixed(1) + ' dB';
        if (el.textContent !== text) el.textContent = text;
      });
      frame = requestAnimationFrame(draw);
    }
    host.querySelectorAll<HTMLElement>('[data-clip]').forEach((el) => delete el.dataset.clip);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      host.querySelectorAll<HTMLElement>('[data-meter]').forEach((el) => {
        el.style.removeProperty('--level');
        el.style.removeProperty('--peak');
        el.setAttribute('aria-valuenow', String(floor));
      });
    };
  }, [root, run, playing, selected]);
}
