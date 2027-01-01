import assert from 'node:assert/strict';

/** The page has the screen to itself while drawing, and taps do what they were set to. */
export async function verifyPrismGestures(browser, base, route = '#/apps/') {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage(), cdp = await context.newCDPSession(page);
    await page.goto(base + route + 'prism');
    const button = name => page.getByRole('button', { name, exact: true });
    const touch = (type, points) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map(([x, y], id) => ({ x, y, id })) });
    const tap = async n => { const at = Array.from({ length: n }, (_, i) => [480 + i * 60, 420]); await touch('touchStart', at); await touch('touchEnd', []); await page.waitForTimeout(150); };
    await page.getByRole('tab', { name: 'Pixel' }).tap();
    const app = page.locator('.ps-app'), rail = page.locator('.ps-rail'), undo = button('Undo');
    await page.locator('.ps-rail').getByRole('button', { name: /brush/i }).last().tap();
    await touch('touchStart', [[500, 400]]);
    for (let i = 1; i < 12; i++) { await touch('touchMove', [[500 + i * 12, 400 + i * 4]]); await page.waitForTimeout(25); }
    assert.equal(await app.getAttribute('data-working'), '', 'the controls step aside while a stroke is drawn');
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.ps-rail')).opacity) < .1);
    await touch('touchEnd', []);
    await page.waitForFunction(() => Number(getComputedStyle(document.querySelector('.ps-rail')).opacity) === 1);
    assert.ok(await undo.isEnabled(), 'the stroke was kept');
    await tap(2);
    assert.ok(await undo.isDisabled(), 'two fingers undo');
    await tap(3);
    assert.ok(await undo.isEnabled(), 'three fingers redo');
    await tap(4);
    assert.ok(await rail.isHidden(), 'four fingers hide the controls');
    await button('Show controls').tap();
    assert.ok(await rail.isVisible());

    await button('File').tap();
    await button('Touch and Pencil').tap();
    await page.getByLabel('Two-finger tap').selectOption('none');
    await page.getByLabel('One finger with a brush').selectOption('pan');
    await page.keyboard.press('Escape');
    await tap(2);
    assert.ok(await undo.isEnabled(), 'two fingers now do nothing');
    await page.reload();
    await button('File').tap();
    await button('Touch and Pencil').tap();
    assert.equal(await page.getByLabel('Two-finger tap').inputValue(), 'none', 'the choice is kept');
  } finally { await context.close(); }
}
