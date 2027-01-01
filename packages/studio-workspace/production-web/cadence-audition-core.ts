const maxVoices = 16;
type Source = 'typing' | MIDIInput;
type Voice = { source: Source; key: string | number; pitch: number; osc: OscillatorNode; gain: GainNode };

// Audition belongs to the existing audio host. No note editing, undo, buffer
// rendering or save operation is involved; the held state reflects active voices.
export function createAudition(getAudio: () => AudioContext, held: (pitches: number[]) => void) {
  const sounding = new Set<Voice>();
  const releasing = new Set<Voice>();
  const update = () => held([...new Set([...sounding].map(v => v.pitch))].sort((a, b) => a - b));
  function dispose(v: Voice) {
    sounding.delete(v);
    releasing.delete(v);
    v.osc.onended = null;
    try { v.osc.stop(); } catch { /* Already stopped. */ }
    v.osc.disconnect();
    v.gain.disconnect();
  }
  function end(v: Voice) {
    sounding.delete(v);
    releasing.add(v);
    const time = v.osc.context.currentTime;
    v.gain.gain.cancelScheduledValues(time);
    v.gain.gain.setTargetAtTime(0, time, 0.004);
    v.osc.stop(time + 0.025);
    v.osc.onended = () => dispose(v);
  }
  return {
    down(source: Source, key: string | number, pitch: number, velocity: number) {
      if (!Number.isInteger(pitch) || pitch < 0 || pitch > 127 || !Number.isInteger(velocity) || velocity < 1 || velocity > 127 ||
          [...sounding].some(v => v.source === source && v.key === key) || sounding.size >= maxVoices) return;
      // The bound includes voices still in their short release tail.
      if (sounding.size + releasing.size >= maxVoices) dispose(releasing.values().next().value!);
      const ctx = getAudio();
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      const v = { source, key, pitch, osc, gain };
      try {
        osc.frequency.value = 440 * 2 ** ((pitch - 69) / 12);
        gain.gain.setValueAtTime(0, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.045 * velocity / 127, ctx.currentTime + 0.005);
        osc.connect(gain).connect(ctx.destination);
        osc.start();
        sounding.add(v);
        update();
      } catch (error) {
        dispose(v);
        throw error;
      }
    },
    up(source: Source, key: string | number) {
      const voice = [...sounding].find(v => v.source === source && v.key === key);
      if (!voice) return;
      end(voice);
      update();
    },
    clear(source?: Source, channel?: number) {
      for (const v of [...sounding, ...releasing]) {
        if (source !== undefined && v.source !== source) continue;
        if (channel !== undefined && (typeof v.key !== 'number' || Math.floor(v.key / 128) !== channel)) continue;
        dispose(v);
      }
      update();
    },
  };
}

