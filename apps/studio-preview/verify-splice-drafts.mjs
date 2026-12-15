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
    // The stale cut can still be kept without touching the shared current key.
    await button(second, 'Reel versions').click();
    await button(second, 'Save version').click();
    await second.getByText('Version saved in this browser.').waitFor();
    assert.equal(await button(second, 'Restore version 1').isEnabled(), false);
    await button(second, 'Close versions').click();
    assert.deepEqual(await read(), saved);

    await first.reload();
    await first.setViewportSize({ width: 390, height: 844 });
    await button(first, 'Reel versions').click();
    const dialog = first.getByRole('dialog', { name: 'Reel versions' });
    await dialog.getByText(/Automatic ·/).waitFor();
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await button(first, 'Restore version 1').click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal((await read()).value.shots.length, 1);
    await button(first, 'Undo').click();
    await first.getByText('Saved locally', { exact: true }).waitFor();
    assert.equal((await read()).value.shots.length, 2);
    // The automatic copy taken before restore survives a reload.
    await first.reload();
    await button(first, 'Reel versions').click();
    await dialog.getByText(/2 shots · Original/).waitFor();
    first.once('dialog', d => d.accept());
    await button(first, 'Delete version 1').click();
    await dialog.getByText(/2 shots · Original/).waitFor({ state: 'hidden' });
    await button(first, 'Close versions').click();
    assert.equal((await read()).value.shots.length, 2);
    // Shot names can repeat. Change just the second Take before a batch edit.
    const log = first.getByRole('dialog', { name: 'Shot metadata' });
    const apply = async () => {
      await button(first, 'Apply metadata').click();
      await first.getByText('Saved locally', { exact: true }).waitFor();
      return (await read()).value.shots.map(s => s.log);
    };
    await button(first, 'Go to shot 2').click();
    await button(first, 'Edit shot metadata').click();
    await log.getByLabel('Take', { exact: true }).fill('3B');
    assert.deepEqual(await apply(), [undefined, { Take: '3B' }]);
    await button(first, 'Edit shot metadata').click();
    await log.getByRole('checkbox', { name: /1 · Legacy/ }).check();
    assert.equal(await log.getByLabel('Take', { exact: true }).getAttribute('placeholder'), 'Mixed values');
    assert.ok(await button(first, 'Apply metadata').isDisabled());
    await log.getByLabel('Scene', { exact: true }).fill('12');
    assert.ok(await log.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    const logged = [{ Scene: '12' }, { Scene: '12', Take: '3B' }];
    assert.deepEqual(await apply(), logged);
    await button(first, 'Undo').click();
    await first.getByText('Saved locally', { exact: true }).waitFor();
    assert.deepEqual((await read()).value.shots.map(s => s.log), [undefined, { Take: '3B' }]);
    await button(first, 'Redo').click();
    await first.getByText('Saved locally', { exact: true }).waitFor();
    await first.reload();
    await button(first, 'Edit shot metadata').click();
    assert.equal(await log.getByLabel('Scene', { exact: true }).inputValue(), '12');
    await log.getByLabel('Clear Scene').check();
    await first.keyboard.press('Escape');
    assert.deepEqual((await read()).value.shots.map(s => s.log), logged);
    await button(first, 'Edit shot metadata').click();
    await log.getByLabel('Clear Scene').check();
    assert.deepEqual(await apply(), [{}, logged[1]]);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
