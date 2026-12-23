import { applyAdjustment, spatial } from './adjust';
import { pageLayers, textFlow } from './layout.web';
import type { Layer, Page, Project, Rect } from './model';
import { isolate, maskOn, paint, renderPage, stacks, surface } from './render.web';

type Above = { adjust: Layer; mask?: HTMLCanvasElement } | { picture: HTMLCanvasElement; blend: GlobalCompositeOperation; opacity: number };
const readable = (source: HTMLCanvasElement) => {
  const canvas = surface(source.width, source.height);
  canvas.getContext('2d', { willReadFrequently: true })!.drawImage(source, 0, 0);
  source.width = 0;
  return canvas;
};

/**
 * Shows a stroke while it is drawn. The layers beneath and above are drawn once, then only the
 * rectangle that changed is put together again, so the page's size and stack no longer matter.
 * Returns nothing when a clip, effect or blur ties the layer to its neighbours.
 */
export async function liveView(doc: Project, page: Page, item: Layer, source: HTMLCanvasElement, screen: HTMLCanvasElement, scale: number) {
  const all = stacks(pageLayers(doc, page));
  const at = all.findIndex((s) => s.base.id === item.id);
  const busy = (l: Layer) => Object.values(l.effects ?? {}).some(Boolean);
  if (at < 0 || all[at]!.clipped.length || busy(item) || item.blur) return undefined;
  const over = all.slice(at + 1).filter((s) => s.base.visible && s.base.opacity > 0);
  if (over.some((s) => s.base.kind === 'adjust' && spatial(s.base.adjust!.type))) return undefined;
  // `isolate` drops the master, which `all` already includes.
  const bare = isolate(page, item);
  const under = readable(await renderPage(doc, { ...bare, background: page.background, layers: all.slice(0, at).flatMap((s) => [s.base, ...s.clipped]) }, false, scale));
  const { width, height } = under;
  const blank = () => surface(width, height);
  const place = new DOMMatrix([scale, 0, 0, scale, 0, 0]);
  const above: Above[] = [];
  let plain: Layer[] = [];
  const settle = async () => {
    if (!plain.length) return;
    above.push({ picture: readable(await renderPage(doc, { ...bare, layers: plain }, false, scale)), blend: 'source-over', opacity: 1 });
    plain = [];
  };
  for (const { base, clipped } of over) {
    if (base.kind === 'adjust') {
      await settle();
      const mask = await maskOn(base, blank, place);
      above.push({ adjust: base, ...(mask && { mask: readable(mask) }) });
    } else if (base.blend === 'source-over') plain.push(base, ...clipped);
    else {
      await settle();
      const picture = readable(await renderPage(doc, { ...bare, layers: [{ ...base, blend: 'source-over', opacity: 1 }, ...clipped] }, false, scale));
      above.push({ picture, blend: base.blend, opacity: base.opacity });
    }
  }
  await settle();
  const held = await maskOn(item, blank, place);
  const mask = held && readable(held);
  const frames = textFlow(doc, page);
  const work = surface(1, 1),
    piece = surface(1, 1);
  const on = work.getContext('2d', { willReadFrequently: true })!,
    layer = piece.getContext('2d', { willReadFrequently: true })!;
  const show = screen.getContext('2d')!;

  /** `rect` is in page units. */
  return (rect: Rect) => {
    const x = Math.max(0, Math.floor(rect.x * scale) - 2),
      y = Math.max(0, Math.floor(rect.y * scale) - 2);
    const w = Math.min(width, Math.ceil((rect.x + rect.width) * scale) + 2) - x,
      h = Math.min(height, Math.ceil((rect.y + rect.height) * scale) + 2) - y;
    if (w <= 0 || h <= 0 || screen.width !== width || screen.height !== height) return;
    const cut = (from: HTMLCanvasElement) => [from, x, y, w, h, 0, 0, w, h] as const;
    work.width = w;
    work.height = h;
    on.drawImage(...cut(under));
    const target = mask ? layer : on;
    if (mask) {
      piece.width = w;
      piece.height = h;
    }
    target.setTransform(scale, 0, 0, scale, -x, -y);
    paint(target, mask ? { ...item, opacity: 1, blend: 'source-over' } : item, frames, source);
    target.resetTransform();
    if (mask) {
      layer.globalCompositeOperation = 'destination-in';
      layer.drawImage(...cut(mask));
      on.globalAlpha = item.opacity;
      on.globalCompositeOperation = item.blend;
      on.drawImage(piece, 0, 0);
    }
    for (const step of above) {
      if ('adjust' in step) {
        const small = () => surface(w, h);
        const part = step.mask && small();
        part?.getContext('2d')!.drawImage(...cut(step.mask!));
        applyAdjustment(work, step.adjust, scale, small, part);
        continue;
      }
      on.globalAlpha = step.opacity;
      on.globalCompositeOperation = step.blend;
      on.drawImage(...cut(step.picture));
      on.globalAlpha = 1;
      on.globalCompositeOperation = 'source-over';
    }
    show.clearRect(x, y, w, h);
    show.drawImage(work, x, y);
  };
}
