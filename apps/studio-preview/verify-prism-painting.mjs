import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const [W, H] = [400, 300];
const near = (a, b, by = 3) => a.every((v, i) => Math.abs(v - b[i]) <= by);

/** Selections, drawing aids, brushes and presets, judged by the pixels they leave in saved and exported files. */
export async function verifyPrismPainting(page, { btn, tab, open, save, download }) {
  const pixels = (bytes, mime) =>
    page.evaluate(async ([data, mime]) => {
      const image = new Image();
      await new Promise((resolve, reject) => {
        Object.assign(image, { onload: resolve, onerror: reject, src: `data:${mime};base64,${data}` });
      });
      const canvas = new OffscreenCanvas(image.naturalWidth, image.naturalHeight);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(image, 0, 0);
      return [canvas.width, [...ctx.getImageData(0, 0, canvas.width, canvas.height).data]];
    }, [bytes.toString('base64'), mime]);
  const exported = async (format = 'png', mime = 'image/png') => {
    await btn('Export').click();
    const dialog = page.getByRole('dialog');
    await dialog.getByLabel('Format', { exact: true }).selectOption(format);
    const bytes = await download(dialog.getByRole('button', { name: 'Export', exact: true }), format);
    if (!mime) return bytes;
    const [width, data] = await pixels(bytes, mime);
    return (x, y) => data.slice((y * width + x) * 4, (y * width + x) * 4 + 3);
  };
  const at = async ([x, y]) => {
    const box = await page.locator('.ps-sheet canvas').boundingBox();
    return [box.x + (x / W) * box.width, box.y + (y / H) * box.height];
  };
  const drag = async (points, { hold = 0, keys = [], before } = {}) => {
    for (const key of keys) await page.keyboard.down(key);
    await page.mouse.move(...(await at(points[0])));
    await page.mouse.down();
    for (const p of points.slice(1)) await page.mouse.move(...(await at(p)), { steps: 6 });
    if (hold) await page.waitForTimeout(hold);
    if (before) await before();
    await page.mouse.up();
    for (const key of keys) await page.keyboard.up(key);
  };
  const click = async (point, options) => drag([point], options);
  const tool = (name) => page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name, exact: true }).click();
  const layerRow = (name) => page.locator('.ps-layer-name').filter({ hasText: name });
  const undo = async (times = 1) => {
    for (let i = 0; i < times; i++) await btn('Undo').click();
  };
  const undoLabel = () => btn('Undo').getAttribute('title');
  const done = async (label) => page.waitForFunction((t) => document.querySelector('[aria-label="Undo"]').title === t, 'Undo ' + label);
  const size = () => page.locator('.ps-selecting [role=status]').innerText();
  const slide = async (label, value) => page.getByLabel(label, { exact: true }).fill(String(value));

  // A red half, a blue half, and a red island in the blue.
  const src = await page.evaluate(([w, h]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    for (const [color, ...box] of [['#c04030', 0, 0, w, h], ['#3060c0', w / 2, 0, w / 2, h], ['#c04030', 300, 120, 40, 40]]) {
      ctx.fillStyle = color;
      ctx.fillRect(...box);
    }
    return canvas.toDataURL();
  }, [W, H]);
  const red = [192, 64, 48],
    blue = [48, 96, 192];
  const base = { x: 0, y: 0, width: W, height: H, rotation: 0, visible: true, locked: false, opacity: 1, blend: 'source-over', fill: 'none', stroke: 'none', strokeWidth: 0 };
  const start = {
    version: 1,
    title: 'Paint test',
    masters: [],
    pages: [{ id: 'p', name: 'Page', width: W, height: H, background: '#ffffff', margin: 0, bleed: 10, layers: [{ ...base, id: 'photo', name: 'Photo', kind: 'image', src }, { ...base, id: 'ink', name: 'Ink', kind: 'image' }] }],
  };
  const fresh = async () => {
    await open('paint.prism', Buffer.from(JSON.stringify(start)));
    await page.locator('.ps-title').getByText('Paint test').waitFor();
    await tab('Pixel').click();
  };
  await fresh();

  // Ellipse, then an adjustment that must stay inside it, in every kind of file and after reopening.
  await layerRow('Photo').click();
  await tool('Selection');
  await btn('Selection options').click();
  await btn('Ellipse selection').click();
  await drag([[40, 40], [160, 140]]);
  assert.equal(await size(), '120 × 100 px selected');
  await undo();
  assert.match(await size(), /Nothing is selected/, 'undo takes back a selection');
  await btn('Redo').click();
  assert.equal(await size(), '120 × 100 px selected');
  await btn('Add adjustment layer').click();
  await btn('Add Invert').click();
  const turned = red.map((v) => 255 - v);
  const checkInvert = (color, by) => {
    assert.ok(near(color(100, 90), turned, by), 'selected pixels are inverted');
    assert.ok(near(color(44, 44), red, by), 'the corner of the ellipse box is not');
    assert.ok(near(color(300, 60), blue, by), 'pixels outside are untouched');
  };
  const png = await exported();
  checkInvert(png, 1);
  let soft = 0;
  for (let x = 40; x < 90; x++) {
    const [r] = png(x, 55);
    if (r > turned[0] + 6 && r < red[0] - 6) soft++;
  }
  assert.ok(soft >= 1 && soft <= 4, 'the edge is antialiased: ' + soft);
  checkInvert(await exported('jpeg', 'image/jpeg'), 12);
  checkInvert(await exported('svg', 'image/svg+xml'), 1);
  const { initializeCanvas, readPsd } = createRequire(new URL('../../packages/prism/package.json', import.meta.url))('ag-psd');
  const noCanvas = () => {
    throw new Error('pixels only');
  };
  initializeCanvas(noCanvas, (width, height) => ({ width, height, data: new Uint8ClampedArray(width * height * 4) }));
  const psd = readPsd(await exported('psd', ''), { useImageData: true, skipThumbnail: true, skipLinkedFilesData: true });
  assert.ok(near([...psd.imageData.data.subarray((90 * W + 100) * 4, (90 * W + 100) * 4 + 3)], turned, 1), 'PSD holds the same picture');
  const kept = await save();
  const adjust = kept.pages[0].layers.find((l) => l.kind === 'adjust');
  assert.match(adjust.mask, /^data:image\/png/);
  assert.deepEqual([adjust.x, adjust.width], [-10, W + 20], 'the mask also covers the bleed');
  await open('kept.prism', Buffer.from(JSON.stringify(kept)));
  await page.waitForFunction(() => document.querySelector('[aria-label="Undo"]').disabled);
  assert.deepEqual(await save(), kept);
  checkInvert(await exported(), 1);

  // Wand: touching pixels, then every like pixel. Lasso takes a corner away. Fill, brush, eraser and Delete stay inside.
  await fresh();
  await layerRow('Photo').click();
  await tool('Selection');
  await btn('Magic wand').click();
  await click([320, 140]);
  await done('Magic wand');
  assert.equal(await size(), '42 × 42 px selected', 'the island and its smooth edge');
  await btn('Contiguous').click();
  await click([320, 140]);
  await page.locator('.ps-selecting [role=status]').getByText('341 × 300').waitFor();
  await btn('Contiguous').click();
  await click([320, 140]);
  await page.locator('.ps-selecting [role=status]').getByText('42 × 42').waitFor();
  await btn('Lasso').click();
  await drag([[20, 20], [100, 20], [100, 100], [20, 100]], { keys: ['Shift'] });
  assert.match(await size(), /^32[12] × 14[12] px/, 'Shift adds a free lasso');
  for (const corner of [[60, 10], [120, 10], [120, 110], [60, 110]]) await click(corner, { keys: ['Alt'] });
  await page.keyboard.press('Enter');
  await done('Lasso');
  await btn('Fill with color').click();
  await done('Fill selection');
  const orange = await page.getByLabel('Selection fill color').inputValue();
  const paint = [1, 3, 5].map((i) => parseInt(orange.slice(i, i + 2), 16));
  let color = await exported();
  for (const spot of [[40, 50], [320, 140]]) assert.ok(near(color(...spot), paint), 'filled at ' + spot);
  assert.ok(near(color(80, 50), red), 'the clicked polygon was taken away');
  assert.ok(near(color(150, 50), red));
  await undo();

  await btn('Rectangle selection').click();
  await drag([[50, 50], [150, 250]]);
  await layerRow('Ink').click();
  await page.keyboard.press('b');
  await page.getByLabel('Size', { exact: true }).fill('40');
  await drag([[20, 100], [380, 100]]);
  await done('Paintbrush');
  color = await exported();
  assert.ok(near(color(100, 100), paint), 'the brush paints inside the selection');
  assert.ok(near(color(30, 100), red) && near(color(250, 100), blue), 'and nowhere else');
  await page.keyboard.press('e');
  await drag([[100, 60], [100, 140]]);
  await done('Eraser');
  color = await exported();
  assert.ok(near(color(100, 100), red) && near(color(140, 100), paint), 'the eraser clears only its stroke');
  await tool('Selection');
  await page.keyboard.press('Delete');
  await done('Erase selection');
  assert.ok(near((await exported())(140, 100), red), 'Delete clears the pixels');
  assert.equal(await page.locator('.ps-layer').count(), 2, 'and keeps the layer');
  await layerRow('Photo').click();
  await page.keyboard.press('Control+j');
  await done('Duplicate to new layer');
  const copy = (await save()).pages[0].layers[1];
  assert.deepEqual([copy.x, copy.y, copy.width, copy.height], [50, 50, 100, 200]);
  await undo();

  await layerRow('Ink').click();
  await page.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Flood fill' }).click();
  await btn('Gradient fill').click();
  await drag([[60, 150], [140, 150]]);
  await done('Gradient fill');
  color = await exported();
  assert.ok(near(color(56, 150), paint, 6) && !near(color(144, 150), paint, 60), 'the gradient runs from one color to the other');
  assert.ok(near(color(200, 150), blue), 'inside the selection only');
  await undo();

  // Grow, shrink, feather, invert, and the brush that paints a selection.
  await tool('Selection');
  await slide('Amount', 10);
  await btn('Grow selection').click();
  assert.equal(await size(), '120 × 220 px selected');
  await btn('Shrink selection').click();
  assert.equal(await size(), '100 × 200 px selected');
  await btn('Feather selection').click();
  await done('Feather selection');
  await btn('Mask layer from selection').click();
  assert.ok((await save()).pages[0].layers[1].mask);
  await undo();
  await undo();
  await btn('Selection brush').click();
  await page.getByLabel('Size', { exact: true }).fill('60');
  await drag([[250, 220], [350, 220]], { keys: ['Shift'] });
  await done('Selection brush');
  assert.match(await size(), /^3(2[4-9]|30) × 200 px/);
  await btn('Invert selection').click();
  await btn('Black and white').click();
  const view = await page.locator('.ps-selected').evaluate((canvas) => {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    let white = 0,
      black = 0;
    for (let i = 0; i < data.length; i += 4) if (data[i + 3]) data[i] > 200 ? white++ : data[i] < 50 && black++;
    return black / (white + black);
  });
  assert.ok(view > 0.18 && view < 0.26, 'black and white shows the mask: ' + view);
  await btn('Outline').click();
  await layerRow('Photo').click();
  await btn('Mask layer from selection').click();
  await done('Mask from selection');
  color = await exported();
  assert.ok(near(color(100, 150), [255, 255, 255]) && near(color(20, 150), red), 'a mask hides without erasing');
  await btn('Deselect').click();
  await btn('Select from mask').click();
  await done('Select mask');
  await btn('Delete mask').click();
  assert.ok(near((await exported())(100, 150), red), 'removing it brings the picture back');

  // Drawing aids. The picture on screen during a stroke is the picture after it.
  await fresh();
  await layerRow('Ink').click();
  await page.keyboard.press('b');
  await page.keyboard.press('Shift+B');
  await btn('Hard round').click();
  await page.getByLabel('Size', { exact: true }).fill('12');
  await page.getByLabel('Symmetry', { exact: true }).selectOption('both');
  const screen = () => page.locator('.ps-sheet canvas').evaluate((c) => [...c.getContext('2d').getImageData(0, 0, c.width, c.height).data]);
  await btn('Correct shapes').click();
  let during;
  await drag([[60, 60], [120, 90]], { before: async () => { await page.waitForTimeout(300); during = await screen(); } });
  await done('Paintbrush');
  await page.waitForTimeout(400);
  const after = await screen();
  await btn('Correct shapes').click();
  let off = 0;
  for (let i = 0; i < after.length; i++) if (Math.abs(after[i] - during[i]) > 4) off++;
  // The last half step of the line is drawn as the pointer lifts.
  assert.ok(off < after.length * 0.002, 'live and final strokes match: ' + off);
  color = await exported();
  for (const spot of [[90, 75], [310, 75], [90, 225], [310, 225]]) assert.ok(near(color(...spot), paint), 'mirrored at ' + spot);
  await undo();
  const [ax, ay] = await at([W / 2, H / 2]);
  await page.mouse.move(ax, ay);
  await page.mouse.down();
  await page.mouse.move(...(await at([250, 150])), { steps: 4 });
  await page.mouse.up();
  assert.equal(await page.getByRole('toolbar', { name: 'Tool options' }).getByLabel('X', { exact: true }).inputValue(), '250', 'the axis can be dragged');
  await page.getByLabel('Symmetry', { exact: true }).selectOption('off');

  const ring = Array.from({ length: 25 }, (_, i) => {
    const turn = (i / 24) * Math.PI * 2;
    const r = 80 + 5 * Math.sin(turn * 3);
    return [200 + Math.cos(turn) * r, 150 + Math.sin(turn) * r];
  });
  await drag(ring, { hold: 900 });
  await done('Correct shape');
  color = await exported();
  let clean = 0;
  for (let i = 0; i < 24; i++) {
    const turn = (i / 24) * Math.PI * 2;
    let hits = [];
    for (let r = 60; r < 100; r += 0.5) if (near(color(Math.round(200 + Math.cos(turn) * r), Math.round(150 + Math.sin(turn) * r)), paint, 30)) hits.push(r);
    const middle = (hits[0] + hits.at(-1)) / 2;
    if (Math.abs(middle - 80) < 2.5) clean++;
  }
  assert.ok(clean >= 23, 'a held ring becomes a circle: ' + clean);
  await undo();
  assert.equal(await undoLabel(), 'Undo Paintbrush', 'one undo brings back the drawn line');
  await undo();

  // Smoothing: the same shaky line strays less.
  const shaky = Array.from({ length: 40 }, (_, i) => [40 + i * 8, 200 + (i % 2 ? 7 : -7)]);
  const spread = async () => {
    const color = await exported();
    let most = 0;
    for (let x = 120; x < 320; x++) {
      let top = 0,
        bottom = 0;
      for (let y = 170; y < 230; y++) if (near(color(x, y), paint, 40)) [top, bottom] = [top || y, y];
      most = Math.max(most, bottom - top);
    }
    return most;
  };
  await page.getByLabel('Size', { exact: true }).fill('4');
  await drag(shaky);
  const rough = await spread();
  await undo();
  await slide('Smoothing', 90);
  await drag(shaky);
  const calm = await spread();
  assert.ok(calm < rough * 0.7, `smoothing calms the line: ${rough} to ${calm}`);
  color = await exported();
  assert.ok([190, 193, 195, 197, 200, 203, 205, 207, 210].some((y) => near(color(350, y), paint, 40)), 'and still reaches where it was lifted');
  await undo();
  await slide('Smoothing', 0);

  // Brushes: copy, rename, tune, keep, favorite, export, delete, import.
  await btn('Duplicate Charcoal').click();
  const name = page.getByLabel('Brush name');
  await name.fill('Smudgy');
  await slide('Flow', 0.9);
  await btn('Back to all brushes').click();
  const mine = page.locator('section[aria-label="My brushes"]');
  await mine.getByRole('button', { name: 'Smudgy', exact: true }).waitFor();
  assert.ok(await mine.locator('.ps-stroke').first().evaluate((c) => c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some((v, i) => i % 4 === 3 && v > 60)), 'the preview holds a real stroke');
  await btn('Add to favorites: Airbrush').click();
  await page.getByLabel('Search brushes').fill('smud');
  assert.equal(await page.locator('.ps-brush').count(), 1);
  await page.getByLabel('Search brushes').fill('');
  const file = await download(btn('Export my brushes'), 'json');
  assert.equal(JSON.parse(file).brushes[0].flow, 0.9);
  await page.waitForFunction(() => document.querySelector('.ps-title').textContent.match(/Saved \d/));
  await page.reload();
  await tab('Pixel').click();
  await page.keyboard.press('Shift+B');
  await page.locator('section[aria-label=Favorites]').getByRole('button', { name: 'Airbrush', exact: true }).waitFor();
  await page.locator('section[aria-label=Recent]').getByRole('button', { name: 'Hard round', exact: true }).waitFor();
  await mine.getByRole('button', { name: 'Edit Smudgy' }).click();
  page.once('dialog', (d) => d.accept());
  await btn('Delete brush').click();
  await mine.waitFor({ state: 'detached' });
  const [picker] = await Promise.all([page.waitForEvent('filechooser'), btn('Import brushes').click()]);
  await picker.setFiles({ name: 'brushes.json', mimeType: 'application/json', buffer: file });
  await mine.getByRole('button', { name: 'Smudgy', exact: true }).waitFor();
  await btn('Remove from favorites: Airbrush').first().click();

  // Presets: true thumbnails, one step to apply, swapped while trying, saved and removed.
  await fresh();
  await tool('Move');
  await btn('Adjustment presets').click();
  const mean = (canvas) => canvas.evaluate((c) => {
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const sum = [0, 0, 0];
    for (let i = 0; i < data.length; i++) if (i % 4 < 3) sum[i % 4] += data[i];
    return sum.map((v) => (v * 4) / data.length);
  });
  await page.waitForTimeout(600);
  const thumb = await mean(page.getByRole('button', { name: 'Apply Copper and teal' }).locator('canvas'));
  await btn('Apply Dusk duotone').click();
  await btn('Apply Copper and teal').click();
  await done('Apply Copper and teal');
  assert.equal((await save()).pages[0].layers.length, 4, 'a second preset replaces the first');
  await page.waitForTimeout(400);
  assert.ok(near(await mean(page.locator('.ps-sheet canvas')), thumb, 3), 'the thumbnail shows what the page becomes');
  await undo(2);
  assert.equal((await save()).pages[0].layers.length, 2, 'each preset is one undo step');
  await btn('Apply Dusk duotone').click();
  await page.getByLabel('Name for current adjustments').fill('My dusk');
  await btn('Save current adjustments as a preset').click();
  await btn('Rename My dusk').click();
  await page.getByLabel('Preset name').fill('Evening');
  await page.keyboard.press('Enter');
  await btn('Add to favorites: Evening').click();
  await page.locator('section[aria-label=Favorites]').getByRole('button', { name: 'Apply Evening' }).waitFor();
  page.once('dialog', (d) => d.accept());
  await btn('Delete Evening').first().click();
  await page.waitForFunction(() => !document.querySelector('[aria-label="Apply Evening"]'));
  await btn('Close adjustment presets').click();

  // --- part two
  // Line art: two boxes, the left one with a small opening. Rough strokes become finished areas under the lines.
  const lines = await page.evaluate(([w, h]) => {
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.lineWidth = 4;
    ctx.strokeStyle = '#223355';
    ctx.strokeRect(40, 60, 120, 160);
    ctx.strokeRect(220, 60, 120, 160);
    ctx.clearRect(80, 55, 6, 10);
    return canvas.toDataURL();
  }, [W, H]);
  const art = structuredClone(start);
  art.pages[0].layers = [{ ...base, id: 'lines', name: 'Lines', kind: 'image', src: lines }];
  const drawing = async () => {
    await open('lines.prism', Buffer.from(JSON.stringify(art)));
    await page.waitForFunction(() => document.querySelectorAll('.ps-layer').length === 1);
    await tab('Pixel').click();
    await layerRow('Lines').click();
  };
  const white = [255, 255, 255];
  await drawing();
  await page.keyboard.press('j');
  await page.getByLabel('Read lines from').selectOption('lines');
  await page.getByLabel('Gap', { exact: true }).fill('0');
  await page.getByLabel('Size', { exact: true }).fill('20');
  await drag([[70, 120], [120, 140], [90, 180]]);
  await page.getByRole('alert').getByText('open to the page edge').waitFor();
  await btn('Close message').click();
  await page.getByLabel('Gap', { exact: true }).fill('10');
  await page.keyboard.press('Tab');
  await drag([[70, 120], [280, 140], [260, 180]]);
  await done('Magic fill');
  color = await exported();
  for (const spot of [[45, 66], [155, 214], [225, 66], [334, 214]]) assert.ok(near(color(...spot), paint), 'filled into the corner at ' + spot);
  for (const spot of [[20, 20], [190, 140], [83, 50], [380, 280]]) assert.ok(near(color(...spot), white), 'nothing outside at ' + spot);
  assert.ok(near(color(40, 140), [34, 51, 85], 6), 'the line stays on top');
  assert.deepEqual((await save()).pages[0].layers.map((l) => l.name), ['Fill', 'Lines']);

  // Each lasso fill is a different surface inside the same shape.
  const square = [[60, 60], [340, 60], [340, 240], [60, 240], [60, 62]];
  const inks = {};
  for (const style of ['solid', 'wash', 'outline', 'texture']) {
    await drawing();
    await page.keyboard.press('u');
    await page.getByLabel('Fill with').selectOption(style);
    if (style === 'texture') {
      await page.getByRole('button', { name: /^Brush: / }).click();
      await btn('Linen').click();
      await btn('Close brushes').click();
    }
    await drag(square);
    await done('Lasso fill');
    color = await exported();
    assert.ok(near(color(30, 30), white) && near(color(370, 270), white), style + ' stays inside');
    const tones = new Set();
    let ink = 0;
    for (let y = 90; y < 210; y += 3) for (let x = 90; x < 310; x += 3) {
      const [, g] = color(x, y);
      if (g < 245) ink++;
      tones.add(g >> 3);
    }
    inks[style] = [ink / (40 * 74), tones.size];
  }
  assert.ok(inks.solid[0] > 0.99 && inks.wash[0] > 0.9 && inks.outline[0] < 0.1 && inks.texture[0] > 0.3, JSON.stringify(inks));
  assert.ok(inks.wash[1] > inks.solid[1] + 4 && inks.texture[1] > inks.solid[1] + 4, 'wash and texture vary: ' + JSON.stringify(inks));

  // Hold a key to borrow a tool. Tap it to change to it.
  const active = () => page.getByRole('toolbar', { name: 'Tools' }).locator('[aria-pressed=true]').getAttribute('aria-label');
  await page.keyboard.press('b');
  await page.keyboard.down('e');
  assert.equal(await active(), 'Eraser');
  await drag([[100, 100], [160, 100]]);
  await page.keyboard.up('e');
  assert.equal(await active(), 'Paintbrush', 'a held key gives the brush back');
  await done('Eraser');
  await page.keyboard.press('e');
  assert.equal(await active(), 'Eraser', 'a tapped key keeps the tool');

  // Color variation, seen in the preview while it is set and in the painted stroke.
  await fresh();
  await layerRow('Ink').click();
  await page.keyboard.press('b');
  await page.keyboard.press('Shift+B');
  await btn('Duplicate Hard round').click();
  const hues = () => page.locator('.ps-stroke-large canvas').evaluate((c) => {
    const { data } = c.getContext('2d').getImageData(0, 0, c.width, c.height);
    const seen = new Set();
    for (let i = 0; i < data.length; i += 4) if (data[i + 3] > 250) seen.add([data[i] >> 5, data[i + 1] >> 5, data[i + 2] >> 5].join());
    return seen.size;
  });
  const flat = await hues();
  await slide('Hue variation', 0.6);
  await page.waitForTimeout(100);
  assert.ok((await hues()) > flat + 6, 'the preview shows the new colors');
  await page.getByLabel('Size', { exact: true }).first().fill('16');
  await slide('Color drift', 0);
  await drag([[40, 200], [360, 200]]);
  await done('Paintbrush');
  color = await exported();
  assert.ok(new Set(Array.from({ length: 60 }, (_, i) => color(50 + i * 5, 200).map((v) => v >> 5).join())).size > 12, 'the stroke varies from tip to tip');

  // References stay beside the page: colors can be picked, the board returns with the project, and no file holds it.
  await page.keyboard.press('Shift+E');
  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), btn('Import references').click()]);
  await chooser.setFiles({ name: 'sea.png', mimeType: 'image/png', buffer: Buffer.from(src.split(',')[1], 'base64') });
  const reference = page.locator('.ps-reference canvas');
  await reference.waitFor();
  await reference.click({ position: { x: 180, y: 20 } });
  assert.equal(await page.getByLabel('Hex color', { exact: true }).inputValue(), '3060C0');
  const width = (await reference.boundingBox()).width;
  await btn('Zoom reference in').click();
  assert.ok((await reference.boundingBox()).width > width * 1.2);
  const before = JSON.stringify(await save());
  assert.ok(!before.includes('sea'));
  await open('again.prism', Buffer.from(before));
  await page.locator('.ps-reference canvas[aria-label=sea]').waitFor();
  await btn('Delete reference').click();
  await page.getByText('Drop pictures here').waitFor();
  await btn('Close references').click();

  // Values: gray on screen, color in the file.
  await btn('Check values').click();
  const patch = await at([300, 60]);
  const shot = await page.screenshot({ clip: { x: patch[0], y: patch[1], width: 4, height: 4 } });
  const [, gray] = await pixels(shot, 'image/png');
  assert.ok(Math.max(...gray.slice(0, 3)) - Math.min(...gray.slice(0, 3)) <= 2, 'the page is gray on screen');
  assert.ok(near((await exported())(300, 60), blue), 'and in color in the export');
  await btn('Check values').click();

  await verifyTouch(page);
  console.log('Prism selections, masks, symmetry, shape correction, smoothing, brushes and presets passed');
}

/** On an iPad in landscape every new panel and strip must fit, clear of the rail, with targets a finger can hit. */
export async function verifyTouch(page) {
  const context = await page.context().browser().newContext({ viewport: { width: 1180, height: 820 }, screen: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
  const touch = await context.newPage();
  await touch.goto(page.url());
  const btn = (name) => touch.getByRole('button', { name, exact: true }).first();
  await touch.getByRole('tab', { name: 'Pixel', exact: true }).tap();
  const boxOf = (selector) => touch.locator(selector).first().boundingBox();
  const check = async (what) => {
    const [panel, strip, rail] = [await boxOf('.ps-drawer'), await boxOf('[aria-label="Tool options"]'), await boxOf('[role=toolbar][aria-label=Tools]')];
    assert.ok(panel.x >= 0 && panel.y >= 0 && panel.x + panel.width <= 1180 && panel.y + panel.height <= strip.y, what + ' fits above the tool strip');
    assert.ok(strip.x >= rail.x + rail.width, what + ': the tool strip clears the rail');
    const small = await touch.locator('.ps-drawer button, .ps-drawer select, .ps-drawer input:not([type=checkbox]):not([hidden]), [aria-label="Tool options"] button').evaluateAll((nodes) =>
      nodes.filter((n) => { const b = n.getBoundingClientRect(); return b.width && (b.height < 34 || b.width < 34); }).map((n) => n.ariaLabel));
    assert.deepEqual(small, [], what + ' has small targets');
  };
  await touch.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Paintbrush' }).tap();
  await btn('Brush: Round').tap();
  await check('Brushes');
  await btn('Duplicate Charcoal').tap();
  await check('Brush settings');
  await btn('Close brushes').tap();
  await touch.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Selection' }).tap();
  await btn('Select all').tap();
  await btn('Selection options').tap();
  await check('Selection');
  await btn('Apply a preset').tap();
  await check('Presets');
  await btn('Close adjustment presets').tap();
  await touch.getByRole('toolbar', { name: 'Tools' }).getByRole('button', { name: 'Flood fill' }).tap();
  await btn('Magic fill').tap();
  await btn('Search commands').tap();
  await touch.getByRole('combobox', { name: 'Search commands' }).fill('References');
  await touch.keyboard.press('Enter');
  await check('References');
  await context.close();
}
