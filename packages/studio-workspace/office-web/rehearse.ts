/** A practice run: how long each slide stayed up. Times are in milliseconds. */
export interface Lap { slide: number; title: string; time: number; words: number }
export interface Rehearsal { at: number; deck: string; target: number; laps: Lap[] }

export interface Run { target: number; laps: Lap[]; slide: number | undefined; from: number; paused: boolean }

export const startRun = (target: number): Run => ({ target, laps: [], slide: undefined, from: 0, paused: false });

/** Time so far, on this slide and in all. */
export function elapsed(run: Run, now: number) {
  const live = run.slide === undefined || run.paused ? 0 : now - run.from;
  const slide = (run.laps.find(lap => lap.slide === run.slide)?.time ?? 0) + live;
  return { slide, total: run.laps.reduce((sum, lap) => sum + lap.time, 0) + live };
}

/** Puts the time since the last look on the slide that was up. Coming back to a slide adds to it. */
export function bank(run: Run, now: number, titles: readonly { title: string; words: number }[]): Run {
  if (run.slide === undefined || run.paused) return { ...run, from: now };
  const { slide } = run;
  const time = now - run.from;
  const laps = run.laps.some(lap => lap.slide === slide) ? run.laps.map(lap => lap.slide === slide ? { ...lap, time: lap.time + time } : lap)
    : [...run.laps, { slide, title: titles[slide]?.title || 'Slide ' + (slide + 1), words: titles[slide]?.words ?? 0, time }];
  return { ...run, laps, from: now };
}

export const total = (laps: readonly Lap[]) => laps.reduce((sum, lap) => sum + lap.time, 0);

/** Words of the speaker notes for each minute they were up. Undefined for slides with no notes or barely shown. */
export function pace(laps: readonly Lap[]): number | undefined {
  const read = laps.filter(lap => lap.words > 0 && lap.time >= 3000);
  const time = total(read);
  return time ? Math.round(read.reduce((sum, lap) => sum + lap.words, 0) / (time / 60000)) : undefined;
}

export function clockTime(ms: number) {
  const seconds = Math.max(0, Math.round(ms / 1000));
  return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
}

/** The result against the target, in one sentence. */
export function verdict({ laps, target }: Pick<Rehearsal, 'laps' | 'target'>): string {
  const time = total(laps);
  if (!target) return `You took ${clockTime(time)}.`;
  const off = time - target;
  if (Math.abs(off) < Math.max(5000, target * 0.05)) return `You took ${clockTime(time)}, on target.`;
  return `You took ${clockTime(time)}, ${clockTime(Math.abs(off))} ${off > 0 ? 'over' : 'under'} your ${clockTime(target)}.`;
}
