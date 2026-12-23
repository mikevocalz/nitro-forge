import { layer, type Layer } from '../../prism/embedding/model';
import { cropImage, erasePixels, fillPixels } from '../../prism/embedding/pixel.web';
import { imageFor, renderLayer, surface } from '../../prism/embedding/render.web';
import { feathered, inverted, resized } from '../../prism/embedding/selection';
import { adjustMask, allOf, fromMask, onLayer, selectionCanvas } from '../../prism/embedding/select.web';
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

async function change(d: Desk, label: string, item: Layer, work: (canvas: HTMLCanvasElement, mask: HTMLCanvasElement) => void) {
  const image = item.src ? await imageFor(item.src) : undefined;
  const canvas = surface(image?.naturalWidth ?? item.width, image?.naturalHeight ?? item.height);
  if (image) canvas.getContext('2d')!.drawImage(image, 0, 0);
  const mask = onLayer(d.area!, item, canvas.width, canvas.height);
  work(canvas, mask);
  const next = { ...item, src: canvas.toDataURL() };
  canvas.width = mask.width = 0;
  d.layersTo(label, d.layers.includes(item) ? d.layers.map((l) => (l === item ? next : l)) : [...d.layers, next], [item.id]);
}
/** Fills on the chosen pixel layer, or on a new one above when no pixel layer is chosen. */
export function fill(d: Desk) {
  if (!d.area) return;
  const { width, height } = d.page;
  if (d.selected?.kind === 'image' && !usable(d.selected)) return d.tell('Select an unlocked, visible pixel layer.');
  const item = usable(d.selected) ?? layer('image', { name: 'Fill', width, height, fill: 'none' });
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
