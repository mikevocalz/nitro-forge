import assert from 'node:assert/strict';
import { openEditor, until } from './verify-office-safety.mjs';

/** Tool windows move, resize, stay on screen and come back where they were left. */
export async function verifyWindows(browser, base) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 } });
  const errors = [];
  try {
    const page = await openEditor(context, base, 'pitch', errors);
    const dialog = page.getByRole('dialog');
    const box = () => dialog.boundingBox();
    const near = (a, b, message) => assert.ok(Math.abs(a - b) <= 2, `${message}: ${a}, not ${b}`);
    const files = () => page.getByRole('tab', { name: 'File', exact: true }).click();
    const open = async () => { await files(); await dialog.getByRole('button', { name: 'Slides from PDF', exact: true }).click(); await dialog.getByText('Choose a PDF').waitFor(); };
    const drag = async (x, y, dx, dy) => { await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + dx / 2, y + dy / 2); await page.mouse.move(x + dx, y + dy); await page.mouse.up(); };
    await open();
    const first = await box();
    near(first.x + first.width / 2, 590, 'it opens in the middle');
    await drag(first.x + 200, first.y + 24, -120, 90);
    const moved = await box();
    near(moved.x, first.x - 120, 'it follows the pointer'); near(moved.y, first.y + 90, 'it follows the pointer down');
    await drag(moved.x + moved.width - 5, moved.y + moved.height - 5, 60, 180);
    const sized = await box();
    near(sized.width, moved.width + 60, 'it gets wider'); near(sized.height, moved.height + 180, 'it gets taller');
    await dialog.getByRole('button', { name: 'Move Slides from PDF' }).focus();
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Shift+ArrowUp');
    const keyed = await box();
    near(keyed.x, sized.x - 16, 'an arrow key moves it'); near(keyed.height, sized.height - 16, 'Shift and an arrow key resize it');
    await drag(keyed.x + 200, keyed.y + 24, 3000, 3000);
    const edge = await box();
    near(edge.x + edge.width, 1172, 'it stops at the right edge'); near(edge.y + edge.height, 812, 'it stops at the bottom edge');

    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await files();
    near((await box()).x + (await box()).width / 2, 590, 'another window keeps its own place');
    await dialog.getByRole('button', { name: 'Close', exact: true }).click();
    await page.reload();
    await page.getByRole('tab', { name: 'Home', exact: true }).waitFor({ timeout: 120_000 });
    await open();
    assert.deepEqual(await box(), edge, 'it comes back after a reload');
    await page.setViewportSize({ width: 760, height: 620 });
    await until(page, async () => { const now = await box(); return now.x >= 8 && now.x + now.width <= 752 && now.y >= 8 && now.y + now.height <= 612; }, 'it stays on a smaller screen');
    await page.setViewportSize({ width: 1180, height: 820 });
    await dialog.getByRole('button', { name: 'Reset size and position' }).click();
    near((await box()).x, first.x, 'reset puts it back'); near((await box()).height, first.height, 'reset restores its size');
    assert.equal(await dialog.getByRole('button', { name: 'Reset size and position' }).count(), 0);
    assert.deepEqual(errors, [], 'no uncaught errors');
  } finally { await context.close(); }
  console.log('tool windows passed');
}
