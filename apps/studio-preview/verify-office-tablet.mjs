import assert from 'node:assert/strict';
import { editors, frame, openEditor, until } from './verify-office-safety.mjs';

const screen = { width: 1180, height: 820 };
const point = 1.25;

/** Opens every kind of side pane an editor has, and closes it again. */
const panes = {
  async folio(page) {
    const { request } = editors.folio;
    const measure = async () => {
      const { active, side_panels: open, window } = await request(page, 'ui.state');
      // The engine's own rail is cropped away, so a side panel ends at the edge of the screen.
      return [open.tools_open ? active.viewport[0] : 0, open.side_open ? window.width - 53 - active.viewport[2] : 0];
    };
    const steps = [];
    for (const tab of ['View', 'Comment', 'Protect']) steps.push(async () => {
      await page.waitForFunction(() => !document.querySelector('button[aria-label="Save"]').disabled);
      await page.getByRole('tab', { name: tab, exact: true }).click();
      await page.getByRole('tab', { name: tab, exact: true, selected: true }).waitFor();
    });
    steps.push(() => page.getByRole('tab', { name: 'View', exact: true }).click());
    for (const panel of ['Comments', 'Bookmarks']) steps.push(async () => {
      await page.waitForFunction(() => !document.querySelector('button[aria-label="Save"]').disabled);
      await page.locator('.fo-tools').getByRole('button', { name: panel, exact: true }).tap();
      await page.locator('.fo-side').filter({ hasText: panel }).waitFor();
    });
    return { measure, steps };
  },
  async pitch(page) {
    const measure = async () => {
      const { ui } = await frame(page).evaluate(() => window.deckcraft.uiInspect());
      return [ui.thumbsWidth, ui.pane ? ui.paneWidth : 0];
    };
    return { measure, steps: [async () => {}, ...['format', 'animation', 'comments', 'designer'].map(pane => () => editors.pitch.execute(page, 'view.pane', { pane }))] };
  },
  async tally(page) {
    const measure = async () => {
      const { grid: [x, , width], window: [all] } = await frame(page).evaluate(() => window.gridcraft.uiInspect());
      return [0, all - x - width - 14];
    };
    return { measure, steps: [async () => {}, () => frame(page).evaluate(() => window.gridcraft.request('ui.dialog', { name: 'selectionPane' }))] };
  },
  async quill(page) {
    const measure = async () => {
      const { canvasRect: [x, , width], window: [all] } = await frame(page).evaluate(() => window.wordcraft.uiInspect({}));
      return [x, all - x - width];
    };
    // The same command closes a pane.
    const toggle = async (...ids) => { for (const id of ids) await editors.quill.execute(page, id); };
    return { measure, steps: [() => toggle('view.navigationPane'), () => toggle('view.stylesPane'), async () => {
      await toggle('view.stylesPane');
      await until(page, async () => (await measure())[1] < 2, 'the Styles pane closes');
      await page.waitForTimeout(1500);
      await toggle('view.commentsPane');
    }] };
  },
};

async function verifyPanes(page, id) {
  const { measure, steps } = await panes[id](page);
  const share = screen.width * .24;
  // DeckCraft will not draw its task pane narrower than 239 points, which is just under the 300 px an inspector may take.
  const limits = [share, id === 'pitch' ? 300 : share];
  for (const step of steps) {
    await step();
    let last;
    await until(page, async () => (last = await measure()).every((width, side) => width * point <= limits[side]), '', 30_000).catch(() => {
      assert.fail(`${id} has a side pane over ${limits}px on iPad: ${last.map(width => width * point)}`);
    });
  }
}

/** iPad landscape, by touch: pane widths and the edit bar on real selections. */
export async function verifyOfficeTablet(browser, base, id) {
  const context = await browser.newContext({ viewport: screen, screen, hasTouch: true, isMobile: true, acceptDownloads: true, permissions: ['clipboard-read', 'clipboard-write'] });
  const errors = [];
  const editor = editors[id];
  try {
    const page = await openEditor(context, base, id, errors);
    await editor.start?.(page);
    await verifyEditBar(page, id);
    await verifyPanes(page, id);
    const small = await page.locator('.nf-edit button, .qr-actions button, .qr-tabs [role=tab]').evaluateAll(nodes =>
      nodes.filter(node => node.getClientRects().length && node.getBoundingClientRect().height < 40).map(node => node.ariaLabel ?? node.textContent));
    assert.deepEqual(small, [], id + ' has bar targets under 40 px');
    if (id === 'folio') {
      await page.reload();
      await editor.ready(page);
      await verifyPanes(page, id);
    }
    // Turning the iPad must not leave the selected tab off the end of the row.
    await page.setViewportSize({ width: screen.height, height: screen.width });
    await until(page, () => page.locator('.qr-tabs [role=tab][aria-selected=true]').evaluate(node => {
      const box = node.getBoundingClientRect();
      return box.left >= 0 && box.right <= innerWidth;
    }), id + ' shows the selected tab in portrait');
    assert.deepEqual(errors, [], 'no uncaught errors in ' + id);
  } finally { await context.close(); }
  console.log(id + ' iPad panes and edit bar passed');
}

async function verifyEditBar(page, id) {
  const bar = page.getByRole('toolbar', { name: 'Edit selection' });
  const tap = async name => {
    const button = bar.getByRole('button', { name, exact: true });
    await until(page, () => button.isEnabled(), id + ' offers ' + name);
    await button.tap();
    await page.waitForTimeout(400);
  };
  // A command answers a few frames after the tap.
  const settles = async check => {
    for (const deadline = Date.now() + 8000;;) {
      try { return await check(); }
      catch (error) { if (Date.now() > deadline) throw error; }
      await page.waitForTimeout(150);
    }
  };
  const { execute, request } = editors[id];
  const clipboard = () => page.evaluate(() => navigator.clipboard.readText());
  const selection = text => until(page, async () => (await bar.getByRole('status').textContent()) === text, `${id} edit bar names the selection ${text}`);
  if (id === 'tally') {
    const cell = async name => (await execute(page, 'cell.get', { cell: name })).input;
    await execute(page, 'range.setValues', { range: 'A1', values: [['Rent', 1200], ['Food', 300], ['Total', '=SUM(B1:B2)']] });
    await execute(page, 'selection.set', { range: 'A3:B3' });
    await selection('A3 to B3');
    await tap('Copy');
    await settles(async () => assert.equal((await clipboard()).trim(), 'Total\t1500'));
    await execute(page, 'selection.set', { range: 'D3' });
    await selection('D3');
    await tap('Paste');
    await settles(async () => assert.equal(await cell('E3'), '=SUM(E1:E2)', 'a paste inside Tally keeps the formula'));
    await execute(page, 'selection.set', { range: 'A1:B1' });
    await selection('A1 to B1');
    await tap('Duplicate');
    await settles(async () => assert.deepEqual([await cell('A2'), await cell('A3'), await cell('B4')], ['Rent', 'Food', '=SUM(B1:B3)'], 'the row is repeated below and the total grows'));
    await execute(page, 'selection.set', { range: 'A2:B2' });
    await selection('A2 to B2');
    await tap('Cut');
    await settles(async () => assert.match(await clipboard(), /^Rent\t1200/));
    await page.evaluate(() => navigator.clipboard.writeText('Pasted\t7'));
    await execute(page, 'selection.set', { range: 'G1' });
    await selection('G1');
    await tap('Paste');
    await settles(async () => assert.deepEqual([await cell('G1'), await cell('H1')], ['Pasted', '7'], 'text from another app lands in cells'));
    await tap('Select all');
    await tap('Delete');
    await settles(async () => assert.equal(await cell('G1'), ''));
  } else if (id === 'quill') {
    const text = async () => (await execute(page, 'document.text')).text;
    await execute(page, 'text.insert', { text: 'One two three' });
    await execute(page, 'select.text', { text: 'two ' });
    await selection('1 word');
    await tap('Cut');
    await settles(async () => assert.equal(await text(), 'One three'));
    await settles(async () => assert.equal((await clipboard()).trim(), 'two'));
    await tap('Paste');
    await settles(async () => assert.equal(await text(), 'One two three'));
    await tap('Duplicate');
    await settles(async () => assert.equal(await text(), 'One two three\nOne two three'));
    await execute(page, 'select.text', { text: 'three' });
    await tap('Delete');
    await settles(async () => assert.equal(await text(), 'One two \nOne two three'));
    await tap('Select all');
    await tap('Copy');
    await settles(async () => assert.match(await clipboard(), /One two\s+One two three/));
  } else if (id === 'pitch') {
    const count = async () => (await execute(page, 'slide.inspect')).shapes.length;
    const slides = async () => (await execute(page, 'document.inspect')).slides.length;
    await execute(page, 'shape.insert', { preset: 'ellipse', rect: [50, 50, 90, 90], text: 'Oval' });
    await selection('1 object');
    const before = await count();
    await tap('Duplicate');
    await settles(async () => assert.equal(await count(), before + 1));
    await tap('Cut');
    await settles(async () => assert.equal(await count(), before));
    await tap('Paste');
    await settles(async () => assert.equal(await count(), before + 1));
    await tap('Delete');
    await settles(async () => assert.equal(await count(), before));
    await execute(page, 'edit.deselect');
    await selection('Slide 1');
    await tap('Duplicate');
    await settles(async () => assert.equal(await slides(), 2));
    await tap('Delete');
    await settles(async () => assert.equal(await slides(), 1));
  } else {
    const pages = async () => (await request(page, 'ui.state')).documents[0].pages;
    await selection('Page 1');
    await tap('Duplicate');
    await until(page, async () => await pages() === 4, 'the page is duplicated');
    await tap('Copy');
    await tap('Paste');
    await until(page, async () => await pages() === 5, 'the page is pasted');
    await tap('Cut');
    await until(page, async () => await pages() === 4, 'the page is cut');
    await request(page, 'ui.command', { id: 'page.organize' });
    await tap('Select all');
    await selection('4 pages');
    await request(page, 'ui.command', { id: 'page.organize' });
  }
}
