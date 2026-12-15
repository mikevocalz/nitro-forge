import assert from 'node:assert/strict';

export async function verifySpliceDrafts(browser, base, route) {
  const context = await browser.newContext();
  const errors = [];
  context.on('page', page => page.on('pageerror', e => errors.push(e.message)));
  try {
    const first = await context.newPage();
    const second = await context.newPage();
    const button = (page, name) => page.getByRole('button', { name, exact: true });
    await first.goto(base);
    // Seed the original array-only format before either editor opens.
    const read = (seed = false) => first.evaluate(seed => new Promise((resolve, reject) => {
      const open = indexedDB.open('nf.splice.reel.v1', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('projects');
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('projects', seed ? 'readwrite' : 'readonly');
        const store = tx.objectStore('projects');
        if (seed) store.put([{ name: 'Legacy', source: 0, duration: 6, start: 0,
          end: 6, gain: 1, saturation: 1, exposure: 1, title: 'Original' }], 'current');
        const value = store.get('current');
        const revision = store.get('revision');
        tx.onabort = () => reject(tx.error);
        tx.oncomplete = () => resolve({ value: value.result, revision: revision.result });
        db.close();
      };
    }), seed);
    const original = await read(true);
    for (const page of [first, second]) {
      await page.goto(base + route + 'splice');
      await page.getByText('Saved locally', { exact: true }).waitFor();
      await button(page, 'Go to shot 1').waitFor();
      assert.equal(await button(page, 'Go to shot 2').count(), 0);
      assert.deepEqual(await read(), original);
    }
    await button(first, 'Duplicate shot').click();
    await button(first, 'Go to shot 2').waitFor();
    await first.getByText('Saved locally', { exact: true }).waitFor();
    const saved = await read();
    assert.equal(saved.value.shots.length, 2);
    assert.ok(saved.revision);
    await button(second, 'Remove shot').click();
    await second.getByRole('alert').filter({ hasText: 'Another tab saved' }).waitFor();
    let warning;
    second.once('dialog', async dialog => {
      warning = dialog.message();
      await dialog.dismiss();
    });
    await button(second, 'All apps').click();
    assert.match(warning, /Leave without saving/);
    await button(second, 'Undo').click();
    await button(second, 'Go to shot 1').waitFor();
    assert.equal(await button(second, 'Export movie').isEnabled(), true);
    assert.deepEqual(await read(), saved);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
