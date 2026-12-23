/** A window's place on screen. `width` and `height` are set once it has been resized. */
export interface Box { x: number; y: number; width?: number | undefined; height?: number | undefined }
export interface Size { width: number; height: number }

export const EDGE = 8;
export const SMALLEST: Size = { width: 300, height: 200 };
const within = (value: number, low: number, high: number) => Math.max(low, Math.min(value, Math.max(low, high)));

/** Keeps the whole window on screen, however small the screen has become. `now` is its size when it was never resized. */
export function fitBox(box: Box, now: Size, screen: Size): Box {
  const fit = (value: number | undefined, side: 'width' | 'height') => value === undefined ? undefined
    : Math.round(within(value, Math.min(SMALLEST[side], screen[side] - EDGE * 2), screen[side] - EDGE * 2));
  const width = fit(box.width, 'width'), height = fit(box.height, 'height');
  return {
    x: Math.round(within(box.x, EDGE, screen.width - (width ?? Math.min(now.width, screen.width - EDGE * 2)) - EDGE)),
    y: Math.round(within(box.y, EDGE, screen.height - (height ?? Math.min(now.height, screen.height - EDGE * 2)) - EDGE)),
    ...(width !== undefined && { width }), ...(height !== undefined && { height }),
  };
}

/** Resizes from the lower right corner, which stops at the edge of the screen. */
export function stretch(box: Box, now: Size, dx: number, dy: number, screen: Size): Box {
  return fitBox({ x: box.x, y: box.y, width: Math.min(now.width + dx, screen.width - box.x - EDGE), height: Math.min(now.height + dy, screen.height - box.y - EDGE) }, now, screen);
}
