import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';

const workspace = createRequire(new URL('../../packages/studio-workspace/package.json', import.meta.url));
const { PDFDocument } = workspace('pdf-lib');

/** The parts of each editor a test needs: how to start it, change it and read it back. */
export const editors = {
  tally: {
    ready: page => page.getByRole('tab', { name: 'Home', exact: true }).waitFor({ timeout: 120_000 }),
    execute: (page, id, params = {}) => frame(page).evaluate(([id, params]) => window.gridcraft.execute(id, params), [id, params]),
    async write(page, text) {
      await frame(page).evaluate(() => window.gridcraft.execute('selection.set', { range: 'B2' }));
      await focus(page);
      // The first key opens the cell on the next frame, and GridCraft drops keys that arrive before it.
      await page.keyboard.type(text[0]);
      await page.waitForFunction(() => window.frames[0].gridcraft.uiInspect().then(({ ui }) => !!ui.editor));
      await page.keyboard.type(text.slice(1));
      await page.keyboard.press('Enter');
    },
    async holds(page, text) {
      const { text: found } = await this.execute(page, 'cell.get', { cell: 'B2' });
      if (found !== text && found !== this.found) console.log('tally B2 holds', JSON.stringify(this.found = found));
      return found === text;
    },
  },
  pitch: {
    ready: page => page.getByRole('tab', { name: 'Home', exact: true }).waitFor({ timeout: 120_000 }),
    execute: (page, id, params = {}) => frame(page).evaluate(([id, params]) => window.deckcraft.execute(id, params), [id, params]),
    async write(page, text) {
      const { shapes } = await this.execute(page, 'slide.inspect');
      await this.execute(page, 'text.edit', { id: shapes[0].id });
      await this.execute(page, 'text.selectAll').catch(() => {});
      await focus(page);
      await page.keyboard.type(text);
    },
    async holds(page, text) {
      return JSON.stringify(await this.execute(page, 'slide.inspect')).includes(text);
    },
  },
  folio: {
    ready: page => page.getByRole('tab', { name: 'Edit', exact: true }).waitFor({ timeout: 120_000 }),
    request: (page, method, params = null) => frame(page).evaluate(async ([method, params]) => {
      const wake = setInterval(() => dispatchEvent(new Event('hashchange')), 40);
      try { return await document.getElementById('pdfcraft').request(method, params); } finally { clearInterval(wake); }
    }, [method, params]),
    // Each call turns the first page a further quarter.
    async write(page) { await this.request(page, 'ui.command', { id: 'page.rotate' }); },
    async holds(page, _text, turns = 1) {
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export', exact: true }).click()]);
      return (await PDFDocument.load(await readFile(await file.path()))).getPage(0).getRotation().angle === turns * 90;
    },
  },
  quill: {
    async ready(page) { await page.getByRole('heading', { name: 'Templates', exact: true }).waitFor(); },
    async start(page) {
      await page.getByRole('button', { name: 'New blank document', exact: true }).click({ timeout: 120_000 });
      await page.getByRole('button', { name: 'AutoSave', exact: true }).waitFor({ timeout: 120_000 });
      await page.waitForFunction(() => document.activeElement === document.querySelector('iframe'));
    },
    execute: (page, id, params = {}) => frame(page).evaluate(([id, params]) => window.wordcraft.execute(id, params), [id, params]),
    async write(page, text) { await focus(page); await page.keyboard.type(text); },
    async holds(page, text) { return (await this.execute(page, 'document.text')).text.includes(text); },
  },
};

export const frame = page => page.frames().find(item => /\/engines\//.test(item.url()));
const focus = page => frame(page).locator('canvas').first().focus();
export const saved = page => page.getByText(/^Saved \d{1,2}:\d{2}/);
export const until = async (page, test, message, wait = 60_000) => {
  for (const deadline = Date.now() + wait; !await test();) {
    assert.ok(Date.now() < deadline, message);
    await page.waitForTimeout(150);
  }
};

/** Whether a draft was committed at or after `since`. */
const stored = (page, id, since) => page.evaluate(([name, since]) => new Promise((resolve, reject) => {
  const open = indexedDB.open(name);
  open.onerror = () => reject(open.error);
  open.onsuccess = () => {
    const list = open.result.transaction('versions').objectStore('versions').getAll();
    list.onerror = () => reject(list.error);
    list.onsuccess = () => { open.result.close(); resolve(list.result.some(item => new Date(item.timestamp).getTime() >= since)); };
  };
}), [`nitro-${id}.drafts`, since]);

/** End the page the way iPadOS or a crash does: no unload events, no goodbye. */
export async function kill(page) {
  const session = await page.context().newCDPSession(page);
  const gone = page.waitForEvent('crash');
  void session.send('Page.crash').catch(() => {});
  await gone;
  await page.close();
}

export async function openEditor(context, base, id, errors = []) {
  const page = await context.newPage();
  page.setDefaultTimeout(60_000);
  page.on('pageerror', error => errors.push(error.stack ?? error.message));
  await page.goto(new URL('#/apps/' + id, base).href);
  await editors[id].ready(page);
  return page;
}

/** Edits survive a killed page, an app switch and full storage. */
export async function verifySafety(browser, base, id) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  const errors = [];
  const editor = editors[id];
  const recovered = page => page.getByRole('region', { name: 'Recovered work' });
  const reopen = async () => {
    const page = await openEditor(context, base, id, errors);
    await recovered(page).getByRole('button', { name: /^Open recovered/ }).click({ timeout: 120_000 });
    await recovered(page).waitFor({ state: 'detached' });
    return page;
  };
  try {
    // Killed a few seconds into an edit.
    let page = await openEditor(context, base, id, errors);
    await editor.start?.(page);
    await editor.write(page, 'Kept after a crash');
    await saved(page).waitFor();
    const other = await openEditor(context, base, id, errors);
    await other.waitForTimeout(1500);
    assert.equal(await recovered(other).count(), 0, id + ' does not offer work that is open in another tab');
    await other.close();
    await kill(page);
    page = await reopen();
    await saved(page).waitFor();
    await until(page, () => editor.holds(page, 'Kept after a crash'), id + ' recovers the edit after a crash');

    // Switched away before AutoSave's pause ends, then killed.
    const typed = await page.evaluate(() => Date.now());
    await editor.write(page, 'Kept after leaving');
    // The editor takes keys on its next frame, so leave once it has them all.
    // Folio's edit is a command, and checking it exports the file, which counts as saving.
    if (id !== 'folio') await until(page, () => editor.holds(page, 'Kept after leaving', 2), id + ' takes the typing');
    await page.evaluate(() => { location.hash = '#/'; });
    await page.waitForTimeout(2500);
    // AutoSave may already have stored it on a slow machine; reopening below checks what was stored.
    try {
      await until(page, () => stored(page, id, typed), id + ' stores the last edit when its app is left', 30_000);
    } catch (e) {
      const trail = await page.evaluate(() => window.__leave ?? 'no trail').catch(err => 'eval failed: ' + err);
      console.error('LEAVE-DIAG ' + JSON.stringify(trail));
      throw e;
    }
    await kill(page);
    page = await reopen();
    await until(page, () => editor.holds(page, 'Kept after leaving', 2), id + ' stores the last edit when its app is left');

    // Full storage is reported, and the work is stored once there is room.
    await page.evaluate(() => {
      const { put } = IDBObjectStore.prototype;
      IDBObjectStore.prototype.put = () => { throw new DOMException('full', 'QuotaExceededError'); };
      window.makeRoom = () => { IDBObjectStore.prototype.put = put; };
    });
    await editor.write(page, 'Written while full');
    await page.getByRole('alert').getByText('no space left').waitFor();
    assert.equal(await saved(page).count(), 0, id + ' does not claim the failed save');
    await page.evaluate(() => window.makeRoom());
    await saved(page).waitFor();
    await page.getByRole('alert').getByText('no space left').waitFor({ state: 'detached' });

    // A discarded offer stays gone.
    await kill(page);
    page = await openEditor(context, base, id, errors);
    await recovered(page).getByRole('button', { name: /^Discard recovered/ }).first().click();
    await page.reload();
    await editor.ready(page);
    await page.waitForTimeout(1500);
    assert.equal(await recovered(page).count(), 0, id + ' offers discarded work once');
    assert.deepEqual(errors, [], 'no uncaught errors in ' + id);
  } finally { await context.close(); }
  console.log(id + ' crash, app switch, full storage and discard passed');
}
