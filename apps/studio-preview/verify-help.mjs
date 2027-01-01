import assert from 'node:assert/strict';

/** Resting a mouse on a control, or holding a finger on it, names it without pressing it. */
export async function verifyHelp(browser, base, route = '#/apps/') {
  const card = page => page.locator('.nf-help');
  const desk = await browser.newPage({ viewport: { width: 1366, height: 820 } });
  try {
    await desk.goto(base + route + 'cadence');
    const sound = desk.getByRole('button', { name: 'Sound', exact: true });
    await sound.hover();
    await card(desk).waitFor();
    assert.match(await card(desk).textContent(), /^Sound.*EQ, compressor and reverb/);
    assert.equal(await sound.getAttribute('title'), null, 'the browser shows no second tooltip');
    await desk.mouse.move(700, 400);
    await card(desk).waitFor({ state: 'detached' });
    assert.match(await sound.getAttribute('title'), /EQ/);
  } finally { await desk.close(); }

  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true });
  try {
    const page = await context.newPage();
    await page.goto(base + route + 'cadence');
    const mixer = page.getByRole('button', { name: 'Mixer', exact: true });
    const box = await mixer.boundingBox(), cdp = await context.newCDPSession(page);
    const at = [{ x: box.x + box.width / 2, y: box.y + box.height / 2 }];
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: at });
    await card(page).waitFor();
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await page.waitForTimeout(200);
    assert.equal(await mixer.getAttribute('aria-pressed'), 'false', 'holding does not press');
    await card(page).waitFor({ state: 'detached' });
    await mixer.tap();
    assert.equal(await mixer.getAttribute('aria-pressed'), 'true', 'a tap still works');
  } finally { await context.close(); }
}
