/** How much of each pixel is line, 0 to 255. Artwork on a clear layer counts by its cover, anything else by how dark it is. */
export function lineArt(pixels: Uint8ClampedArray): Uint8Array {
  const out = new Uint8Array(pixels.length / 4);
  let clear = 0;
  for (let i = 3; i < pixels.length; i += 4) if (pixels[i]! < 10) clear++;
  const drawn = clear > out.length * 0.2;
  for (let i = 0, k = 0; i < out.length; i++, k += 4) {
    const a = pixels[k + 3]!;
    out[i] = drawn ? a : (a * (255 - (pixels[k]! * 0.2126 + pixels[k + 1]! * 0.7152 + pixels[k + 2]! * 0.0722))) / 255;
  }
  return out;
}

export type MagicFill = { mask: Uint8Array; filled: number; open: number };
/**
 * Turns a rough stroke into finished areas. Lines split the page into areas; one is filled when the
 * middle of the stroke passes through it, or when the stroke covers most of it. Openings narrower
 * than `gap` count as closed. An area that runs off the page needs a fair part painted, so a slip
 * outside the drawing, or a hole in its outline, never floods the background: `open` counts those.
 */
export function magicFill(
  line: Uint8Array,
  width: number,
  height: number,
  stroke: Uint16Array, // brush coverage, 0 to 65535
  middle: number[], // pixel indexes along the stroke
  gap: number,
  over: number // how far to run in under the line, in pixels
): MagicFill {
  const n = width * height;
  const limit = 110;
  const wall = (i: number) => line[i]! >= limit;
  // Steps from the nearest line, in chamfer units of a third of a pixel, up to what the gap needs.
  const reach = Math.max(0, gap) * 1.5;
  const near = new Uint16Array(n);
  if (reach) {
    for (let y = 0, i = 0; y < height; y++)
      for (let x = 0; x < width; x++, i++) {
        if (wall(i)) continue;
        let d = 60000;
        if (x) d = Math.min(d, near[i - 1]! + 3);
        if (y) {
          d = Math.min(d, near[i - width]! + 3);
          if (x) d = Math.min(d, near[i - width - 1]! + 4);
          if (x < width - 1) d = Math.min(d, near[i - width + 1]! + 4);
        }
        near[i] = d;
      }
    for (let y = height - 1, i = n - 1; y >= 0; y--)
      for (let x = width - 1; x >= 0; x--, i--) {
        let d = near[i]!;
        if (!d) continue;
        if (x < width - 1) d = Math.min(d, near[i + 1]! + 3);
        if (y < height - 1) {
          d = Math.min(d, near[i + width]! + 3);
          if (x < width - 1) d = Math.min(d, near[i + width + 1]! + 4);
          if (x) d = Math.min(d, near[i + width - 1]! + 4);
        }
        near[i] = d;
      }
  }
  // Label the parts wide enough that no gap leads out of them, then let the labels grow back to the lines.
  const label = new Int32Array(n);
  const queue = new Int32Array(n);
  let end = 0,
    count = 0;
  const core = (i: number) => !wall(i) && near[i]! >= reach;
  const spread = (at: number, take: (i: number) => boolean, mark: number) => {
    const x = at % width;
    if (x && take(at - 1)) label[(queue[end++] = at - 1)] = mark;
    if (x < width - 1 && take(at + 1)) label[(queue[end++] = at + 1)] = mark;
    if (at >= width && take(at - width)) label[(queue[end++] = at - width)] = mark;
    if (at + width < n && take(at + width)) label[(queue[end++] = at + width)] = mark;
  };
  const free = (i: number) => !label[i] && !wall(i);
  for (let i = 0; i < n; i++) {
    if (label[i] || !core(i)) continue;
    let at = end;
    label[(queue[end++] = i)] = ++count;
    while (at < end) spread(queue[at++]!, (j) => free(j) && core(j), count);
  }
  for (let at = 0; at < end; at++) spread(queue[at]!, free, label[queue[at]!]!);
  // Slivers narrower than the gap have no middle of their own. Each becomes an area by itself.
  for (let i = 0; i < n; i++) {
    if (!free(i)) continue;
    let at = end;
    label[(queue[end++] = i)] = ++count;
    while (at < end) spread(queue[at++]!, free, count);
  }

  const size = new Uint32Array(count + 1),
    covered = new Uint32Array(count + 1),
    border = new Uint8Array(count + 1),
    crossed = new Uint8Array(count + 1);
  for (let y = 0, i = 0; y < height; y++)
    for (let x = 0; x < width; x++, i++) {
      const l = label[i]!;
      size[l]!++;
      if (stroke[i]! > 32767) covered[l]!++;
      if (!x || !y || x === width - 1 || y === height - 1) border[l] = 1;
    }
  for (const i of middle) crossed[label[i]!] = 1;
  const chosen = new Uint8Array(count + 1);
  let filled = 0,
    open = 0;
  for (let l = 1; l <= count; l++) {
    const share = covered[l]! / size[l]!;
    if (!(crossed[l] || share > 0.6)) continue;
    if (border[l] && share < 0.2) open++;
    else {
      chosen[l] = 1;
      filled++;
    }
  }
  const mask = new Uint8Array(n);
  if (!filled) return { mask, filled, open };
  let from: number[] = [];
  for (let i = 0; i < n; i++) if (chosen[label[i]!]) mask[i] = 255;
  // Run in under the line, so its soft edge shows the fill and not a pale rim.
  for (let step = 0; step < over; step++) {
    const edge: number[] = [];
    const seen = step ? from : undefined;
    const visit = (i: number) => {
      const x = i % width;
      for (const j of [x ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width < n ? i + width : -1])
        if (j >= 0 && !mask[j] && !label[j]) edge.push(j);
    };
    if (seen) seen.forEach(visit);
    else for (let i = 0; i < n; i++) if (mask[i]) visit(i);
    for (const i of edge) mask[i] = 255;
    from = edge;
  }
  // The outermost pixel gives way to the line in proportion, which leaves the join smooth.
  if (!over)
    for (let i = 0; i < n; i++) {
      if (label[i]) continue;
      const x = i % width;
      if ((x && mask[i - 1] === 255) || (x < width - 1 && mask[i + 1] === 255) || (i >= width && mask[i - width] === 255) || (i + width < n && mask[i + width] === 255))
        mask[i] = Math.min(254, 255 - line[i]!);
    }
  return { mask, filled, open };
}
