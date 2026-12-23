import assert from 'node:assert/strict';

/** Touch layout: target size, the sideways rule for timelines, and Prism's finger gestures. */
export async function verifyTablet(browser, base, studios) {
  const open = async (id, width, height) => {
    const context = await browser.newContext({ viewport: { width, height }, screen: { width, height }, hasTouch: true, isMobile: true });
    const page = await context.newPage();
    page.on('pageerror', error => { throw error; });
    await page.goto(new URL('#/apps/' + id, base).href);
    return page;
  };
  // By role: Tailwind scans this folder and reads the rail's class name as a padding utility.
  const rail = '[role=toolbar][aria-label=Tools]';
  const ready = { folio: '.folio-tools', splice: '.sp-reel', cadence: '.cd-row', prism: rail };

  for (const id of studios) {
    const page = await open(id, 1194, 834);
    await page.locator(ready[id]).first().waitFor({ timeout: 60_000 });
    assert.equal(await page.locator('.nf-turn').count(), 0, id + ' opens sideways');
    const small = await page.locator(`.nf-head button, .nf-tools button, ${rail} button, header > button`).evaluateAll(nodes =>
      nodes.map(node => [node.getAttribute('aria-label') ?? node.textContent, node.getBoundingClientRect()])
        .filter(([, box]) => box.width && (box.width < 40 || box.height < 40)).map(([name]) => name));
    assert.deepEqual(small, [], id + ' has bar and tool targets under 40 px');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), id + ' fits the screen');

    if (id === 'prism') {
      assert.ok(await page.locator(rail).evaluate(node => node.scrollWidth <= node.clientWidth), 'the tool rail is not clipped');
      const history = page.getByRole('button', { name: 'Undo', exact: true }).first();
      await page.getByRole('tab', { name: 'Pixel', exact: true }).tap();
      await page.getByRole('button', { name: 'Add pixel layer', exact: true }).tap();
      const added = await history.getAttribute('title');
      const session = await page.context().newCDPSession(page);
      const tap = async fingers => {
        const touchPoints = Array.from({ length: fingers }, (_, i) => ({ x: 480 + i * 90, y: 380, id: i }));
        await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints });
        await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
      };
      await tap(2);
      await page.waitForFunction(before => document.querySelector('[aria-label="Undo"]').title !== before, added);
      await tap(3);
      await page.waitForFunction(before => document.querySelector('[aria-label="Undo"]').title === before, added);
    }
    await page.context().close();
  }

  for (const id of studios.filter(id => id === 'splice' || id === 'cadence')) {
    const page = await open(id, 834, 1194);
    await page.getByRole('alertdialog').waitFor({ timeout: 60_000 });
    await page.context().close();
  }
  console.log('tablet layout passed: ' + studios.join(', '));
}
