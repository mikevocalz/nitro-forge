import { useEffect, useLayoutEffect, useRef, useState } from 'react';

// Acquire hardware only on demand. Ignore late permission grants after hiding
// the editor and release every track even when the browser rejects a codec.
export function useRecording(active: boolean, onTake: (data: Blob) => Promise<void>, fail: (message: string) => void) {
  const [phase, setPhase] = useState<'idle' | 'asking' | 'recording' | 'decoding'>('idle');
  const request = useRef(0);
  const recorder = useRef<MediaRecorder | null>(null);
  const [elapsed, setElapsed] = useState(0);
  function finish() {
    const r = recorder.current;
    if (!r) return;
    recorder.current = null;
    if (r.state !== 'inactive') r.stop();
    r.stream.getTracks().forEach((t) => t.stop());
  }
  useLayoutEffect(() => {
    // A hidden workspace is still mounted. Cancel a pending grant, but let
    // MediaRecorder flush its final chunk and append a take when switching apps.
    if (active) return;
    if (recorder.current) finish();
    else if (phase === 'asking') {
      request.current++;
      setPhase('idle');
    }
  }, [active, phase]);
  useEffect(() => () => {
    request.current++;
    finish();
  }, []);
  useEffect(() => {
    if (phase !== 'recording') return;
    const began = Date.now();
    const timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - began) / 1000);
      setElapsed(seconds);
      if (seconds >= 295) finish();
    }, 250);
    return () => clearInterval(timer);
  }, [phase]);

  async function toggle() {
    if (phase === 'recording') {
      finish();
      return;
    }
    if (phase === 'asking') {
      request.current++;
      setPhase('idle');
      return;
    }
    const id = ++request.current;
    setPhase('asking');
    fail('');
    let stream: MediaStream | undefined;
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') throw Error();
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (id !== request.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const mic = new MediaRecorder(stream);
      recorder.current = mic;
      const parts: Blob[] = [];
      mic.ondataavailable = (e) => {
        if (e.data.size) parts.push(e.data);
      };
      mic.onerror = () => {
        if (id !== request.current) return;
        request.current++;
        finish();
        setPhase('idle');
        fail('Recording interrupted. Check your microphone.');
      };
      mic.onstop = async () => {
        mic.stream.getTracks().forEach((t) => t.stop());
        if (id !== request.current) return;
        recorder.current = null;
        setPhase('decoding');
        try {
          await onTake(new Blob(parts, { type: mic.mimeType }));
        } catch {
          fail('Could not decode the take. Try recording a longer clip.');
        } finally {
          if (id === request.current) setPhase('idle');
        }
      };
      mic.start(1000);
      setElapsed(0);
      setPhase('recording');
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      if (id !== request.current) return;
      recorder.current = null;
      setPhase('idle');
      fail('Microphone unavailable. Check permission and use HTTPS or localhost.');
    }
  }
  return { phase, toggle, elapsed };
}
