import assert from 'node:assert/strict';

export async function verifySpliceConflict(browser, base, route) {
  const context = await browser.newContext();
  try {
    const first = await context.newPage();
    const second = await context.newPage();
    for (const page of [first, second]) {
      await page.goto(base + route + 'splice');
      await page.getByText(/Demo reel|Saved locally/, { exact: true }).waitFor();
    }
    await first.getByRole('button', { name: 'Duplicate shot', exact: true }).click();
    await first.getByText('Saved locally', { exact: true }).waitFor();
    await second.getByRole('button', { name: 'Remove shot', exact: true }).click();
    await second.getByText('Draft conflict', { exact: true }).waitFor();
    const stored = await first.evaluate(() => new Promise((resolve, reject) => {
      const open = indexedDB.open('nf.splice.reel.v1', 1);
      open.onerror = () => reject(open.error);
      open.onsuccess = () => {
        const db = open.result;
        const tx = db.transaction('projects');
        const project = tx.objectStore('projects').get('current');
        const revision = tx.objectStore('projects').get('revision');
        tx.oncomplete = () => { resolve({ project: project.result, revision: revision.result }); db.close(); };
        tx.onabort = () => reject(tx.error);
      };
    }));
    assert.equal(stored.project.shots.length, 4);
    assert.ok(stored.revision);
  } finally {
    await context.close();
  }
}
