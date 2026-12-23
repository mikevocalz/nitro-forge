import type { Brush } from '../../prism/embedding/brush';
import { defaultBrush } from '../../prism/embedding/brushes';
import type { Brush } from '../../prism/embedding/brush';
import { layer, type Layer, type Point } from '../../prism/embedding/model';
import { lineArt, magicFill } from '../../prism/embedding/magic-fill';
import { cropImage, erasePixels, fillMask, fillPixels, fillShape } from '../../prism/embedding/pixel.web';
import { imageFor, isolate, local, renderLayer, renderPage, surface } from '../../prism/embedding/render.web';
import { feathered, inverted, resized, selection } from '../../prism/embedding/selection';
import { adjustMask, allOf, fromMask, layerMask, onLayer, pageSize, selectionCanvas, traced } from '../../prism/embedding/select.web';
import type { Desk } from './desk.web';

export const selectAll = (d: Desk) => d.setArea(allOf(d.page), 'Select all');
export const deselect = (d: Desk) => d.setArea(undefined, 'Deselect');
export const invert = (d: Desk) => d.area && d.setArea(inverted(d.area), 'Invert selection');
export const grow = (d: Desk, by: number) => d.area && d.setArea(resized(d.area, by), by > 0 ? 'Grow selection' : 'Shrink selection');
export const feather = (d: Desk, by: number) => d.area && d.setArea(feathered(d.area, by), 'Feather selection');

const usable = (l?: Layer) => (l?.kind === 'image' && !l.locked && l.visible ? l : undefined);
export const canErase = (d: Desk) => !!d.area && !!usable(d.selected)?.src;
export const canCopy = (d: Desk) => !!d.area && !!d.selected && d.selected.kind !== 'adjust';
export const canMask = (d: Desk) => d.canEdit && (d.selected!.kind === 'image' || d.selected!.kind === 'adjust');

async function pixelsOf(item: Layer) {
  const image = item.src ? await imageFor(item.src) : undefined;
  const canvas = surface(image?.naturalWidth ?? item.width, image?.naturalHeight ?? item.height);
  if (image) canvas.getContext('2d')!.drawImage(image, 0, 0);
  return canvas;
}
const blank = (d: Desk) => layer('image', { name: 'Fill', width: d.page.width, height: d.page.height, fill: 'none' });
async function change(d: Desk, label: string, item: Layer, work: (canvas: HTMLCanvasElement, mask: HTMLCanvasElement) => void) {
  const canvas = await pixelsOf(item);
  const mask = onLayer(d.area!, item, canvas.width, canvas.height);
  work(canvas, mask);
  const next = { ...item, src: canvas.toDataURL() };
  canvas.width = mask.width = 0;
  d.layersTo(label, d.layers.includes(item) ? d.layers.map((l) => (l === item ? next : l)) : [...d.layers, next], [item.id]);
}
/** Fills on the chosen pixel layer, or on a new one above when no pixel layer is chosen. */
export function fill(d: Desk) {
  if (!d.area) return;
  if (d.selected?.kind === 'image' && !usable(d.selected)) return d.tell('Select an unlocked, visible pixel layer.');
  const item = usable(d.selected) ?? blank(d);
  void d.task('Filling', () => change(d, 'Fill selection', item, (canvas, mask) => fillPixels(canvas, { color: d.color, opacity: d.opacity }, mask)));
}
export function erase(d: Desk) {
  if (canErase(d)) void d.task('Erasing', () => change(d, 'Erase selection', d.selected!, erasePixels));
}
export function copyToLayer(d: Desk) {
  const { area, selected: item } = d;
  if (!area || !item || !canCopy(d)) return;
  void d.task('Duplicating', async () => {
    const canvas = await renderLayer(d.doc, d.page, item);
    const ctx = canvas.getContext('2d')!;
    ctx.globalCompositeOperation = 'destination-in';
    ctx.drawImage(selectionCanvas(area), 0, 0);
    const { x, y, width, height } = area.box;
    const cut = cropImage(canvas, area.box);
    canvas.width = 0;
    const next = layer('image', { name: item.name + ' copy', x, y, width, height, opacity: item.opacity, blend: item.blend, src: cut.toDataURL() });
    const at = d.layers.indexOf(item) + 1;
    d.layersTo('Duplicate to new layer', [...d.layers.slice(0, at), next, ...d.layers.slice(at)], [next.id]);
  });
}

export function addMask(d: Desk) {
  const item = d.selected;
  if (!d.area || !item || !canMask(d)) return;
  if (item.kind === 'adjust') return d.patch('Mask from selection', adjustMask(d.area, d.page));
  void d.task('Masking', async () => {
    const image = item.src ? await imageFor(item.src) : undefined;
    const canvas = onLayer(d.area!, item, image?.naturalWidth ?? Math.ceil(item.width), image?.naturalHeight ?? Math.ceil(item.height));
    d.patch('Mask from selection', { mask: canvas.toDataURL() }, item.id);
  });
}
export function removeMask(d: Desk) {
  const item = d.selected;
  if (!item?.mask || item.locked) return;
  const { mask, ...rest } = item;
  d.layersTo('Delete mask', d.layers.map((l) => (l === item ? rest : l)));
}
export function selectMask(d: Desk) {
  const item = d.selected;
  if (item?.mask) void d.task('Selecting', async () => d.setArea(await fromMask(item, d.page), 'Select mask'));
}


/** Fills the shape on the chosen pixel layer, or on a new one. */
export function fillLasso(d: Desk, points: Point[]) {
  if (d.selected?.kind === 'image' && !usable(d.selected)) return d.tell('Select an unlocked, visible pixel layer.');
  const item = usable(d.selected) ?? blank(d);
  void d.task('Filling', async () => {
    const canvas = await pixelsOf(item);
    const { width, height } = canvas;
    const shape = traced(d.page, (ctx) => points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))));
    if (!shape) return;
    const [sx, sy] = [width / item.width, height / item.height];
    const inside = points.map((p) => {
      const a = local(item, p);
      return { x: a.x * sx, y: a.y * sy };
    });
    const done = fillShape(canvas, d.shapeFill, inside, layerMask(shape, item, width, height), {
      brush: d.brush,
      size: d.size * sx,
      color: d.color,
      opacity: d.opacity,
      mask: d.area && layerMask(d.area, item, width, height),
      seed: Math.random() * 2 ** 32,
    });
    if (!done) throw new Error('Draw the shape over the selected layer.');
    const next = { ...item, src: canvas.toDataURL() };
    d.layersTo('Lasso fill', d.layers.includes(item) ? d.layers.map((l) => (l === item ? next : l)) : [...d.layers, next], [item.id]);
  });
}

/** The rough stroke, and which layer it should fill, become finished areas up to the lines. */
export function fillAreas(d: Desk, stroke: Uint16Array, middle: number[]) {
  const { doc, page, layers } = d;
  const source = layers.find((l) => l.id === d.magicFrom && l.visible);
  if (d.selected?.kind === 'image' && !usable(d.selected)) return d.tell('Select an unlocked, visible pixel layer.');
  // Paint never goes onto the line art that was chosen as the guide.
  const item = d.selected !== source ? usable(d.selected) : undefined;
  void d.task('Filling', async () => {
    const [width, height] = pageSize(page);
    // What was filled before must not count as a line, so the layer being painted is left out.
    const others = layers.filter((l) => l !== item && l.visible);
    const shown = source ? isolate(page, { ...source, opacity: 1, blend: 'source-over' }) : { ...page, layers: others.length ? others : layers };
    const picture = await renderPage(doc, shown);
    const line = lineArt(picture.getContext('2d')!.getImageData(0, 0, width, height).data);
    picture.width = 0;
    const target = item ?? blank(d);
    const under = !!source && (!item || layers.indexOf(item) < layers.indexOf(source));
    const { mask, filled, open } = magicFill(line, width, height, stroke, middle, d.gap, under ? 2 : 0);
    if (!filled) throw new Error(open ? 'That area is open to the page edge. Raise Gap, close the line, or paint more of it.' : 'Paint over an area with lines around it.');
    const region = selection(width, height, mask)!;
    const canvas = await pixelsOf(target);
    fillMask(canvas, layerMask(region, target, canvas.width, canvas.height), d.color, d.opacity, d.area && layerMask(d.area, target, canvas.width, canvas.height));
    const next = { ...target, src: canvas.toDataURL() };
    const at = source ? layers.indexOf(source) : layers.length;
    d.layersTo('Magic fill', item ? layers.map((l) => (l === item ? next : l)) : [...layers.slice(0, at), next, ...layers.slice(at)], [target.id]);
    if (open) d.tell('One area was open to the page edge and was left alone.');
  });
}
/** A plain hard tip for tools where the brush only points at things. */
export const pointer: Brush = { ...defaultBrush, hardness: 1 };
