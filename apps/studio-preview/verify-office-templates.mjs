import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { editors, openEditor, until } from './verify-office-safety.mjs';

const counts = { quill: 7, tally: 5, pitch: 4 };
const nouns = { quill: 'document', tally: 'workbook', pitch: 'presentation' };

/** Every template opens from the picker as a real file, and its numbers are worked out by the engine. */
export async function verifyTemplates(browser, base, id) {
  const context = await browser.newContext({ viewport: { width: 1180, height: 820 }, acceptDownloads: true });
  const errors = [];
  try {
    const page = await openEditor(context, base, id, errors);
    const { execute } = editors[id];
    const card = name => page.getByRole('button', { name: `New ${name} ${nouns[id]}`, exact: true });
    const browse = async () => {
      if (id === 'quill') return;
      await page.waitForFunction(() => !document.querySelector('button[aria-label="Save"]').disabled);
      await page.getByRole('tab', { name: 'File', exact: true }).click();
      await page.getByRole('button', { name: 'New from template', exact: true }).click();
    };
    await browse();
    const pictures = page.locator('.nf-templates img');
    await until(page, async () => await pictures.count() === counts[id], 'every template has a picture');
    assert.ok(await pictures.evaluateAll(images => images.every(image => image.complete && image.naturalWidth === 360)), 'the pictures load');
    const choose = async name => {
      const button = card(name);
      await until(page, () => button.isEnabled(), name + ' can be opened', 120_000);
      await button.click();
    };

    if (id === 'tally') {
      const cell = async (name, sheet) => (await execute(page, 'cell.get', { cell: name, ...(sheet && { sheet }) })).text;
      const opened = async (name, address, value) => {
        await choose(name);
        await until(page, async () => await cell(address).catch(() => '') === value, `${name} works out ${address} as ${value}`);
        const { values } = await execute(page, 'sheet.read', { formatted: true });
        assert.doesNotMatch(JSON.stringify(values), /#(REF|NAME|VALUE|DIV|N\/A|NUM|NULL)/, name + ' has no formula errors');
      };
      await opened('Invoice', 'E23', '$1,769.06');
      await browse();
      await opened('Project tracker', 'C17', '33%');
      assert.equal(await cell('G6'), 'Jan 13', 'end dates skip the weekend');
      await browse();
      await opened('Habit tracker', 'AH7', '8');
      await browse();
      await opened('Sales dashboard', 'B6', '$1,578,000');
      await execute(page, 'cell.set', { cell: 'B2', input: '52000', sheet: 1 });
      await until(page, async () => await cell('B6', 0) === '$1,588,000', 'the dashboard follows its data sheet');
      const { sheets } = await page.frames()[1].evaluate(() => window.gridcraft.docInspect());
      assert.deepEqual(sheets[0].charts.map(chart => chart.series), [2, 2], 'both charts are live charts');
      await browse();
      await opened('Budget', 'B6', '$1,032');
      await execute(page, 'cell.set', { cell: 'D15', input: '1500' });
      await until(page, async () => await cell('B6') === '$982', 'the budget follows a change');
    } else if (id === 'quill') {
      const text = async () => (await execute(page, 'document.text').catch(() => ({ text: '' }))).text;
      for (const [name, words] of [['Letter', 'Dear Recipient Name'], ['Résumé', 'Senior engineer'], ['Proposal', 'A reading room people stay in'], ['Invoice', '$3,190.00'], ['Meeting notes', 'Actions'], ['Report', 'What we measured']]) {
        await choose(name);
        await until(page, async () => (await text()).includes(words), name + ' opens with its words');
        await page.getByRole('button', { name: 'Documents', exact: true }).click();
      }
      await choose('Report');
      await until(page, async () => (await text()).includes('What we measured'), 'the report opens again');
      const { blocks } = await page.frames()[1].evaluate(() => window.wordcraft.docInspect({}));
      assert.equal(blocks.filter(block => /^Heading1$/i.test(block.style)).length, 4 - 1, 'headings are real headings');
    } else {
      for (const [name, titles] of [['Project update', 4], ['Lesson', 5], ['Portfolio', 5], ['Pitch deck', 5]]) {
        await choose(name);
        await until(page, async () => (await execute(page, 'document.inspect')).slides.filter(slide => slide.title).length === titles, `${name} opens with ${titles} titled slides`);
        assert.ok((await execute(page, 'slide.inspect', { index: 1 })).notes.length > 20, name + ' has speaker notes');
        if (name !== 'Pitch deck') await browse();
      }
    }
    if (id !== 'quill') {
      await page.waitForFunction(() => !document.querySelector('button[aria-label="Save"]').disabled);
      const [file] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Save', exact: true }).click()]);
      assert.equal((await readFile(await file.path())).subarray(0, 2).toString(), 'PK');
      assert.match(file.suggestedFilename(), id === 'tally' ? /^Budget/ : /^Pitch deck/);
    }
    assert.deepEqual(errors, [], 'no uncaught errors in ' + id);
  } finally { await context.close(); }
  console.log(id + ' templates passed');
}
