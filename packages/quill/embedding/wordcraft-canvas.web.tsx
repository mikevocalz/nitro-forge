/**
 * The WordCraft iframe, clipped to its document canvas. WordCraft's title
 * bar, tab strip, status bar and side panes fall outside a clipping
 * container; both rulers stay inside it and keep working, because the iframe
 * itself is untouched and only offset. On the start screen, in File and while
 * a dialog is open the frame is shown whole so nothing WordCraft draws is cut.
 */
import { useState, type ReactNode } from 'react';
import { View } from '@nitro-forge/studio-workspace/ui';
import { useWordCraftCanvas, useWordCraftFrameRef, useWordCraftBridge } from './wordcraft-bridge.web';
import { frameClip, shouldShowWholeFrame, toHostRect, type FrameClip, type FrameRect, type FrameSize } from './wordcraft-canvas-layout';

/** Props for {@linkcode WordCraftCanvasFrame}. */
export interface WordCraftCanvasFrameProps {
  /** The pinned WordCraft page, same origin as the host. */
  src: string;
  /** Accessible name of the iframe. */
  title: string;
  /** Host colour scheme, passed to the iframe's `color-scheme`. */
  theme: 'light' | 'dark';
  /** Display WordCraft's entire workspace in the same running iframe. */
  wholeWorkspace?: boolean;
  /** Replace the title and tab rows, preserving the live ribbon below them. */
  ribbonInset?: number;
  /** Called with the current clip so overlays can convert iframe rectangles (caret, pages) to host coordinates. */
  children?: (clip: FrameClip, toHost: (rect: FrameRect) => FrameRect) => ReactNode;
  /** Called when the iframe loads. */
  onLoad?: () => void;
}

/**
 * Renders the editor iframe inside a clipping container sized by its parent
 * (give the parent `flex: 1`). Re-measures when the container resizes or the
 * device rotates: the container's layout changes, the clip is recomputed and
 * WordCraft is asked again for its canvas. `children` render above the
 * iframe, in container coordinates, for floating chrome.
 */
export function WordCraftCanvasFrame({ src, title, theme, children, onLoad, ribbonInset = 0, wholeWorkspace = false }: WordCraftCanvasFrameProps) {
  const frame = useWordCraftFrameRef();
  const bridge = useWordCraftBridge();
  const canvas = useWordCraftCanvas();
  const [size, setSize] = useState<FrameSize>({ width: 0, height: 0 });
  const measured = frameClip(size, canvas.canvasRect, canvas.window, wholeWorkspace || shouldShowWholeFrame(canvas));
  // Horizontal space belongs to the whole editor: upstream navigation, styles and
  // review panes stay visible alongside its page when a command opens one.
  const clip: FrameClip = {
    clipped: measured.clipped || ribbonInset > 0,
    insets: { ...measured.insets, top: ribbonInset || measured.insets.top, left: 0, right: 0 },
    frame: {
      x: 0, width: size.width,
      y: ribbonInset ? -ribbonInset : measured.frame.y,
      height: ribbonInset ? size.height + ribbonInset : measured.frame.height,
    },
  };
  return <View
    onLayout={event => {
      const { width, height } = event.nativeEvent.layout;
      if (width !== size.width || height !== size.height) {
        setSize({ width, height });
        bridge.refresh();
      }
    }}
    style={{ flex: 1, minWidth: 0, minHeight: 0, overflow: 'hidden', position: 'relative' }}>
    <iframe ref={frame} title={title} src={src}
      onLoad={() => { bridge.refresh(); onLoad?.(); }}
      allow="clipboard-read 'self'; clipboard-write 'self'; fullscreen 'self'"
      style={{
        position: 'absolute', left: clip.frame.x, top: clip.frame.y,
        width: clip.frame.width || '100%', height: clip.frame.height || '100%',
        border: 0, display: 'block', colorScheme: theme,
      }} />
    {children?.(clip, rect => toHostRect(rect, clip))}
  </View>;
}
