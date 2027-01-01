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
      await page.getByText(/^Saved( \d|$)/).waitFor();
      await button(page, 'Go to shot 1').waitFor();
      assert.equal(await button(page, 'Go to shot 2').count(), 0);
      assert.deepEqual(await read(), original);
    }
    const playhead = first.getByRole('slider', { name: 'Playhead', exact: true });
    await playhead.press('Home');
    await playhead.press('ArrowRight');
    await first.evaluate(() => {
      const dialog = document.createElement('dialog');
      dialog.className = 'shortcut-test';
      dialog.open = true;
      const focus = document.createElement('button');
      focus.textContent = 'Dialog action';
      dialog.append(focus);
      document.querySelector('.sp')?.append(dialog);
      focus.focus();
    });
    await first.keyboard.press('s');
    assert.equal(await button(first, 'Go to shot 2').count(), 0);
    await first.locator('.shortcut-test').evaluate(element => element.remove());
    await first.keyboard.press('s');
    await button(first, 'Go to shot 2').waitFor();
    await button(first, 'Undo').click();
    await button(first, 'Go to shot 2').waitFor({ state: 'hidden' });
    await first.getByText(/^Saved( \d|$)/).waitFor();
    const beforeFailedSave = await read();
    await first.evaluate(() => {
      const put = IDBObjectStore.prototype.put;
      IDBObjectStore.prototype.put = function (...args) {
        const request = put.apply(this, args);
        if (this.name === 'projects' && this.transaction.db.name === 'nf.splice.reel.v1' && args[1] === 'current') {
          IDBObjectStore.prototype.put = put;
          request.addEventListener('success', () => this.transaction.abort(), { once: true });
        }
        return request;
      };
    });
    await button(first, 'Duplicate shot').click();
    await button(first, 'Go to shot 2').waitFor();
    await first.getByText('Not saved: browser storage failed', { exact: true }).waitFor();
    assert.deepEqual(await read(), beforeFailedSave);
    await button(first, 'Retry AutoSave').click();
    await first.getByText(/^Saved( \d|$)/).waitFor();
    const saved = await read();
    assert.notEqual(saved.revision, beforeFailedSave.revision);
    assert.equal(saved.value.shots.length, 2);
    assert.ok(saved.revision);
    await button(second, 'Delete shot').click();
    await second.getByRole('alert').filter({ hasText: 'Another tab saved' }).waitFor();
    assert.equal(await button(second, 'Retry AutoSave').count(), 0);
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
    // More than one destructive edit may legitimately create an automatic
    // recovery point; the assertion only requires that at least one exists.
    await dialog.getByText(/Automatic ·/).first().waitFor();
    assert.ok(await dialog.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await button(first, 'Restore version 1').click();
    await dialog.waitFor({ state: 'hidden' });
    assert.equal((await read()).value.shots.length, 1);
    await button(first, 'Undo').click();
    await first.getByText(/^Saved( \d|$)/).waitFor();
    assert.equal((await read()).value.shots.length, 2);
    // The automatic copy taken before restore survives a reload.
    await first.reload();
    await button(first, 'Reel versions').click();
    const twoShotVersions = dialog.getByText(/2 shots · Original/);
    await twoShotVersions.first().waitFor();
    const beforeDelete = await twoShotVersions.count();
    first.once('dialog', d => d.accept());
    await button(first, 'Delete version 1').click();
    for (let attempt = 0; attempt < 50 && await twoShotVersions.count() === beforeDelete; attempt++)
      await first.waitForTimeout(20);
    assert.equal(await twoShotVersions.count(), beforeDelete - 1);
    await button(first, 'Close versions').click();
    assert.equal((await read()).value.shots.length, 2);
    // Shot names can repeat. Change just the second Take before a batch edit.
    const log = first.getByRole('dialog', { name: 'Shot metadata' });
    const apply = async () => {
      await button(first, 'Apply metadata').click();
      await first.getByText(/^Saved( \d|$)/).waitFor();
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
    await first.getByText(/^Saved( \d|$)/).waitFor();
    assert.deepEqual((await read()).value.shots.map(s => s.log), [undefined, { Take: '3B' }]);
    await button(first, 'Redo').click();
    await first.getByText(/^Saved( \d|$)/).waitFor();
    await first.reload();
    await button(first, 'Edit shot metadata').click();
    assert.equal(await log.getByLabel('Scene', { exact: true }).inputValue(), '12');
    await log.getByLabel('Clear Scene').check();
    await first.keyboard.press('Escape');
    assert.deepEqual((await read()).value.shots.map(s => s.log), logged);
    await button(first, 'Edit shot metadata').click();
    await log.getByLabel('Clear Scene').check();
    assert.deepEqual(await apply(), [{}, logged[1]]);
    // Two cuts of one unavailable file, plus an unrelated same-name file.
    const clip = await first.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 160;
      canvas.height = 90;
      const c = canvas.getContext('2d');
      const stream = canvas.captureStream(24);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
      const chunks = [];
      recorder.ondataavailable = e => chunks.push(e.data);
      const done = new Promise(resolve => { recorder.onstop = resolve; });
      recorder.start();
      for (let i = 1; i <= 14; i++) {
        c.fillStyle = 'rgb(10, 220, ' + i + ')';
        c.fillRect(0, 0, 160, 90);
        await new Promise(r => setTimeout(r, 60));
      }
      recorder.stop();
      await done;
      stream.getTracks().forEach(t => t.stop());
      const missing = () => new File(['missing'], 'rush.webm', { type: 'video/webm' });
      const source = missing();
      const shot = { name: 'rush.webm', source, duration: 12, start: 0.05, end: 0.2,
        gain: 0.4, saturation: 1, exposure: 1, title: 'Existing', log: { Take: 'A' } };
      const shots = [shot, { ...shot, start: 0.2, end: 0.4 }, { ...shot, source: missing(), end: 12 }];
      await new Promise((resolve, reject) => {
        const req = indexedDB.open('nf.splice.reel.v1', 1);
        req.onsuccess = () => {
          const tx = req.result.transaction('projects', 'readwrite');
          tx.objectStore('projects').put({ shots, soundtrack: null }, 'current');
          tx.oncomplete = () => { req.result.close(); resolve(); };
          tx.onabort = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
      return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
    });
    await first.reload();
    const unavailable = first.getByText('Video unavailable', { exact: true });
    await unavailable.waitFor();
    const relink = async buffer => {
      const [picker] = await Promise.all([
        first.waitForEvent('filechooser'), button(first, 'Relink video').click(),
      ]);
      const accept = d => d.accept();
      first.on('dialog', accept);
      await picker.setFiles({ name: 'replacement.webm', mimeType: 'video/webm', buffer });
      first.off('dialog', accept);
    };
    // A sub-second cut must stay inside its timeline slot on a phone.
    assert.ok(await button(first, 'Go to shot 1').evaluate(el =>
      el.getBoundingClientRect().width <= el.parentElement.getBoundingClientRect().width + 1));
    const beforeRelink = (await read()).revision;
    await relink(Buffer.from('invalid'));
    await first.getByText(/Could not decode the replacement/).waitFor();
    assert.equal((await read()).revision, beforeRelink);
    await button(first, 'Go to shot 3').click();
    await relink(Buffer.from(clip));
    await first.getByText(/shorter than a saved cut/).waitFor();
    assert.equal((await read()).revision, beforeRelink);
    await button(first, 'Go to shot 1').click();
    await relink(Buffer.from(clip));
    await unavailable.waitFor({ state: 'hidden' });
    const names = async () => {
      await first.getByText(/^Saved( \d|$)/).waitFor();
      return (await read()).value.shots.map(s => s.name);
    };
    const replaced = ['replacement.webm', 'replacement.webm', 'rush.webm'];
    assert.deepEqual(await names(), replaced);
    assert.deepEqual((await read()).value.shots.map(s => [s.start, s.end, s.gain, s.log.Take]),
      [[0.05, 0.2, 0.4, 'A'], [0.2, 0.4, 0.4, 'A'], [0.05, 12, 0.4, 'A']]);
    await button(first, 'Undo').click();
    await unavailable.waitFor();
    assert.deepEqual(await names(), Array(3).fill('rush.webm'));
    await button(first, 'Redo').click();
    await unavailable.waitFor({ state: 'hidden' });
    assert.deepEqual(await names(), replaced);
    await first.reload();
    await first.waitForFunction(() => document.querySelector('.sp-view video')?.readyState >= 2);
    assert.deepEqual(await names(), replaced);
    assert.deepEqual(errors, []);
  } finally {
    await context.close();
  }
}
