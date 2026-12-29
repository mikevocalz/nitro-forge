import {
  beginStroke,
  cropImage,
  sampleColor,
  floodFill,
  adjustPixels,
  decodeImage,
  exportPSD,
  importPSD,
} from './pixel.web';
import { surface, renderPage } from './render.web';
import { layer, page, project } from './model';
import { defaultBrush } from './brushes';

function check(ok: boolean, what: string) {
  if (!ok) throw new Error(what);
}

/** Run inside a browser to exercise live Canvas 2D and the PSD codec. */
export async function verifyPixel() {
  const canvas = surface(32, 16);
  const ctx = canvas.getContext('2d')!;
  const alpha = (x: number, y: number) => ctx.getImageData(x, y, 1, 1).data[3]!;
  const paint = { color: '#d02a24', size: 8, opacity: 0.5, brush: { ...defaultBrush, hardness: 1 } };
  const pen = beginStroke(canvas, { ...paint, opacity: 1, tool: 'brush' }, { x: 5, y: 8 }, 0.2);
  pen.move({ x: 24, y: 8 }, 1);
  pen.end();
  check(alpha(5, 5) === 0 && alpha(24, 5) > 0, 'Pen pressure affects diameter.');
  ctx.clearRect(0, 0, 32, 16);
  const brush = beginStroke(canvas, { ...paint, tool: 'brush' }, { x: 6, y: 6 });
  brush.move({ x: 22, y: 6 });
  brush.move({ x: 6, y: 6 });
  brush.end();
  check(Math.abs(alpha(12, 6) - 128) <= 1, 'Opacity is per stroke, including overlapping dabs.');
  const clone = beginStroke(
    canvas,
    { ...paint, opacity: 1, tool: 'clone', cloneSource: { x: 6, y: 6 } },
    { x: 6, y: 13 }
  );
  clone.move({ x: 11, y: 13 });
  clone.end();
  check(Math.abs(alpha(8, 13) - alpha(8, 6)) <= 1, 'Cloned pixels preserve source alpha.');
  const mask = Uint8Array.from({ length: 32 * 16 }, (_, i) => (i % 32 >= 12 && i % 32 < 22 ? 255 : 0));
  beginStroke(canvas, { ...paint, opacity: 1, tool: 'eraser', mask }, { x: 12, y: 6 }).end();
  check(alpha(11, 6) > 120 && alpha(12, 6) === 0, 'Eraser is clipped to the selected region.');

  ctx.clearRect(0, 0, 32, 16);
  ctx.fillStyle = '#ff0000';
  ctx.fillRect(16, 0, 1, 16);
  check(floodFill(canvas, { x: 15, y: 7 }, '#ff00ff', 0, mask), 'Connected region changed.');
  check(
    alpha(11, 5) === 0 && alpha(13, 5) === 255 && alpha(20, 5) === 0,
    'Fill respects selection and opaque bounds.'
  );
  check(!floodFill(canvas, { x: 15, y: 7 }, '#ff00ff', 0), 'Identical fills are no-ops.');
  adjustPixels(canvas, { invert: true }, { x: 12, y: 8, width: 2, height: 2 });
  check(sampleColor(canvas, { x: 11, y: 5 }) === null, 'Empty pixels have no fill to sample.');
  check(sampleColor(canvas, { x: 12, y: 8 }) === '#00ff00', 'Selection invert preserves the RGB complement.');
  const selection = cropImage(canvas, { x: 16, y: 10, width: -4, height: -4 });
  const image = await decodeImage(await (await fetch(selection.toDataURL())).blob());
  check(image.width === 4 && sampleColor(image, { x: 3, y: 0 }) === '#ff00ff', 'Reverse crop and PNG decode.');

  const cover = page({
    width: 96,
    height: 64,
    background: '#fffdfa',
    layers: [
      layer('image', { name: 'Artwork', src: canvas.toDataURL(), width: 32, height: 16, x: 8, y: 10 }),
      layer('rect', {
        name: 'Tint',
        fill: '#322644',
        x: 16,
        y: 8,
        width: 32,
        height: 16,
        blend: 'multiply',
        opacity: 0.75,
      }),
      layer('ellipse', { name: 'Alternate', visible: false, locked: true, x: 3, y: 4, width: 20, height: 18 }),
    ],
  });
  const original = project('Prism test', [cover]);
  const bytes = await exportPSD(original, cover, renderPage);
  const copy = await importPSD(new File([bytes.slice().buffer], 'Prism.psd'));
  check(copy.layers.map((l) => l.name).join(',') === 'Background,Artwork,Tint,Alternate', 'PSD order and names.');
  check(
    copy.layers[2]!.x === 16 && copy.layers[2]!.y === 8 && copy.layers[2]!.blend === 'multiply',
    'PSD offset and blend.'
  );
  check(Math.abs(copy.layers[2]!.opacity - 0.75) < 0.005, 'PSD opacity.');
  check(!copy.layers[3]!.visible && copy.layers[3]!.locked, 'PSD visibility and lock.');
  const pos = { x: 22, y: 19 };
  const rendered = await renderPage(original, cover);
  const reopened = await renderPage(project('Copy', [copy]), copy);
  const sample = (c: HTMLCanvasElement) => c.getContext('2d')!.getImageData(pos.x, pos.y, 1, 1).data;
  const before = sample(rendered),
    after = sample(reopened);
  // PSD stores opacity in a byte. An exact 0.75 comes back as 191/255.
  check(
    before.every((v, i) => Math.abs(v - after[i]!) <= 1),
    'PSD regenerated composite sample.'
  );
  const { writePsd } = await import('ag-psd');
  const group = writePsd({
    width: 32,
    height: 16,
    canvas,
    children: [{ name: 'Group', children: [{ name: 'Paint', canvas }] }],
  });
  const fallback = await importPSD(new File([group], 'Group.psd'));
  check(
    fallback.layers.length === 1 && fallback.layers[0]?.name === 'PSD composite',
    'An unsupported layer stack opens as a labeled compatibility composite.'
  );
  let failed = false;
  try {
    await importPSD(new File(['bad'], 'bad.psd'));
  } catch {
    failed = true;
  }
  check(failed, 'Malformed PSD rejected.');
}
