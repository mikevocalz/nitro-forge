import { type RefObject, useLayoutEffect, useMemo, useRef, useState } from 'react';

const typing = 'typing';
const keys = ['KeyA', 'KeyW', 'KeyS', 'KeyE', 'KeyD', 'KeyF', 'KeyT', 'KeyG', 'KeyY', 'KeyH', 'KeyU', 'KeyJ'];
const maxVoices = 16;
type Source = typeof typing | MIDIInput;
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

function editing(target: EventTarget | null) {
  return target instanceof HTMLElement && (target.isContentEditable ||
    !!target.closest('input,textarea,select,[role=textbox],[role=combobox],[role=spinbutton]'));
}

export function useAudition(getAudio: () => AudioContext, active: boolean, low: number, roll: RefObject<HTMLElement | null>) {
  const [held, setHeld] = useState<number[]>([]);
  const [keyboard, setKeyboard] = useState(false);
  const [midi, setMidi] = useState<'off' | 'connecting' | 'on'>('off');
  const [message, setMessage] = useState('');
  const [inputs, setInputs] = useState(0);
  const audition = useMemo(() => createAudition(getAudio, setHeld), [getAudio]);
  const disconnect = useRef<(() => void) | null>(null);
  const generation = useRef(0);

  function disableMidi() {
    generation.current++;
    disconnect.current?.();
    disconnect.current = null;
    setMidi('off');
    setInputs(0);
    setMessage('');
  }
  async function toggleMidi() {
    if (!active || midi !== 'off') { disableMidi(); return; }
    const token = ++generation.current;
    setMidi('connecting');
    setMessage('');
    try {
      // Resume during the explicit gesture, not when a device later sends data.
      const ctx = getAudio();
      const resume = ctx.resume();
      const access = navigator.requestMIDIAccess({ sysex: false });
      const [midiAccess] = await Promise.all([access, resume]);
      if (generation.current !== token) return;
      const devices = new Set<MIDIInput>();
      const detach = (input: MIDIInput) => {
        devices.delete(input);
        audition.clear(input);
        input.onmidimessage = null;
        // A disconnected port has no open connection to retain. Closing an
        // already disconnected input could race an immediate reconnection.
        if (input.state === 'connected') void input.close().catch(() => {});
      };
      const sync = () => {
        const connected = new Set([...midiAccess.inputs.values()].filter(input => input.state === 'connected'));
        for (const input of devices) if (!connected.has(input)) detach(input);
        for (const input of connected) {
          if (devices.has(input)) continue;
          devices.add(input);
          // Assigning the handler implicitly opens the input. Never request SysEx.
          input.onmidimessage = e => {
            if (generation.current !== token || !document.hasFocus() || document.hidden || input.state !== 'connected') return;
            const data = e.data;
            if (!data || data.length !== 3 || data[1]! > 127 || data[2]! > 127) return;
            const kind = data[0]! & 0xf0, channel = data[0]! & 0x0f, pitch = data[1]!, velocity = data[2]!;
            const key = channel * 128 + pitch;
            if (kind === 0x80 || (kind === 0x90 && !velocity)) audition.up(input, key);
            else if (kind === 0x90 && ctx.state === 'running') {
              try { audition.down(input, key, pitch, velocity); }
              catch { audition.clear(input); setMessage('Audition unavailable'); }
            } else if (kind === 0xb0 && (pitch === 120 || pitch === 123)) audition.clear(input, channel);
          };
        }
        setInputs(devices.size);
      };
      disconnect.current = () => {
        midiAccess.removeEventListener('statechange', sync);
        for (const input of devices) detach(input);
      };
      midiAccess.addEventListener('statechange', sync);
      sync();
      setMidi('on');
    } catch {
      if (generation.current === token) {
        disableMidi();
        setMessage('MIDI audition unavailable');
      }
    }
  }

  // Leaving or hiding the editor releases everything, including voices in
  // their release envelope, and cancels a pending MIDI permission response.
  useLayoutEffect(() => {
    if (!active) {
      setKeyboard(false);
      setMidi('off');
      setInputs(0);
      setMessage('');
      return;
    }
    const clear = () => audition.clear();
    const visibility = () => { if (document.hidden) clear(); };
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', visibility);
    return () => {
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', visibility);
      generation.current++;
      disconnect.current?.();
      disconnect.current = null;
      clear();
    };
  }, [active, audition]);

  useLayoutEffect(() => {
    if (!active || !keyboard) return;
    const pressed = new Map<string, symbol>();
    const clear = () => {
      pressed.clear();
      audition.clear(typing);
    };
    const down = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey ||
          editing(e.target) || !(e.target instanceof Node) || !roll.current?.contains(e.target) || document.hidden) return;
      const semitone = keys.indexOf(e.code);
      if (semitone < 0 || low + semitone > 127) return;
      e.preventDefault();
      if (pressed.has(e.code)) return;
      const token = Symbol();
      pressed.set(e.code, token);
      const failed = () => {
        if (pressed.get(e.code) !== token) return;
        clear();
        setMessage('Audition unavailable');
      };
      try {
        const ctx = getAudio();
        const play = () => {
          // Permission/autoplay resumption can outlive the key or the editor.
          if (pressed.get(e.code) !== token) return;
          if (ctx.state !== 'running') { failed(); return; }
          try { audition.down(typing, e.code, low + semitone, 96); }
          catch { failed(); }
        };
        if (ctx.state === 'running') play();
        else void ctx.resume().then(play, failed);
      } catch { failed(); }
    };
    const up = (e: KeyboardEvent) => {
      pressed.delete(e.code);
      audition.up(typing, e.code);
    };
    const focus = (e: FocusEvent) => {
      if (!(e.target instanceof Node) || !roll.current?.contains(e.target) || editing(e.target)) clear();
    };
    const visibility = () => { if (document.hidden) clear(); };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', visibility);
    document.addEventListener('focusin', focus);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', visibility);
      document.removeEventListener('focusin', focus);
      clear();
    };
  }, [active, audition, getAudio, keyboard, low, roll]);

  return {
    held, keyboard, midi, inputs, message,
    midiSupported: typeof navigator !== 'undefined' && typeof navigator.requestMIDIAccess === 'function',
    toggleMidi,
    toggleKeyboard: () => {
      setKeyboard(value => !value);
      setMessage('');
      roll.current?.focus({ preventScroll: true });
    },
  };
}
