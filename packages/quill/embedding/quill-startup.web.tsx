import { useEffect, useState } from 'react';
import { useWordCraftBridge, useWordCraftFrameRef } from './wordcraft-bridge.web';

type StartupFrame = {
  src: string;
  contentDocument: { getElementById(id: string): { textContent?: string | null } | null } | null;
};

/** The library can paint while the bundled renderer starts, including on browsers without a graphics context. */
export function QuillStartupNotice() {
  const frame = useWordCraftFrameRef();
  const bridge = useWordCraftBridge();
  const [problem, setProblem] = useState('');
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = setInterval(() => {
      let status = '';
      try {
        status = (frame.current as unknown as StartupFrame | null)?.contentDocument
          ?.getElementById('wordcraft_loading')?.textContent ?? '';
      } catch { /* Protected or unavailable content falls through to the timeout. */ }
      if (/webgpu or webgl2|webgl2 not available/i.test(status)) {
        setProblem('Editing needs WebGPU or WebGL 2. Enable graphics acceleration or open Quill in a browser that supports it.');
      } else if (/failed to start/i.test(status) || Date.now() - started >= 90_000) {
        setProblem('The document editor could not start. Check your connection and try again.');
      } else return;
      clearInterval(timer);
    }, 500);
    return () => clearInterval(timer);
  }, [attempt, frame]);
  function retry() {
    const editorFrame = frame.current as unknown as StartupFrame | null;
    if (!editorFrame) return;
    setProblem('');
    editorFrame.src = editorFrame.src;
    setAttempt(value => value + 1);
    bridge.refresh();
  }
  return <div role={problem ? 'alert' : 'status'} style={{ color: 'var(--qf-muted)', fontSize: 14, lineHeight: 1.5 }}>
      {problem || 'Opening the document editor…'}
      {problem && <button type="button" className="qf-btn qf-text" onClick={retry}>Retry</button>}
  </div>;
}
