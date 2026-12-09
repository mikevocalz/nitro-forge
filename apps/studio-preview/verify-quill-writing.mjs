import assert from 'node:assert/strict';
import { chromium } from 'playwright';

/** Exercise the same first-party browser build on the normal dev and static routes. */
export async function verifyFullQuill(page, base) {
  await page.goto(new URL('#/apps/quill', base).href);
  const frame = page.frameLocator('iframe[title="WordCraft document editor"]');
  await frame.locator('#wordcraft_canvas').waitFor();
  const runtime = page.frames().find(candidate => candidate !== page.mainFrame() &&
    new URL(candidate.url()).pathname.includes('/engines/wordcraft/'));
  assert.ok(runtime, 'Quill must open its packaged WordCraft editor');
  assert.equal(new URL(runtime.url()).origin, new URL(base).origin);
  await runtime.waitForFunction(() => typeof window.wordcraft?.execute === 'function', undefined, { timeout: 90_000 });
  if (page.viewportSize()?.width < 800) {
    const tabs = page.getByRole('button', { name: 'Ribbon tabs' });
    await tabs.press('ArrowUp');
    const help = page.getByRole('menuitem', { name: 'Help', exact: true });
    assert.equal(await help.evaluate(item => item === document.activeElement), true);
    await page.keyboard.press('Escape');
    await page.getByRole('menu').waitFor({ state: 'hidden' });
    assert.equal(await tabs.evaluate(item => item === document.activeElement), true);

    await runtime.evaluate(() => window.wordcraft.execute('file.new', {}));
    await tabs.click();
    await page.getByRole('menuitem', { name: 'Review', exact: true }).press('Enter');
    await runtime.waitForFunction(async () => {
      const { ui } = await window.wordcraft.uiInspect({});
      return ui.tab === 'Review' && !ui.backstage;
    });
    // No extra canvas click: keyboard input must follow the user's menu action.
    await page.keyboard.type('Keyboard draft');
    await runtime.waitForFunction(async () => (await window.wordcraft.docInspect({})).blocks
      .some(block => block.text === 'Keyboard draft'));
    await page.getByRole('button', { name: 'Document tools' }).click();
    await page.getByRole('menuitem', { name: 'Insert table' }).click();
    await runtime.waitForFunction(async () => (await window.wordcraft.uiInspect({})).dialogs.length > 0);
    await page.keyboard.press('Enter');
    await runtime.waitForFunction(async () => (await window.wordcraft.docInspect({})).blocks
      .some(block => block.type === 'table' && block.rows === 2 && block.cols === 5));
  } else {
    await page.getByRole('button', { name: 'Show inspector' }).click();
    const size = page.getByRole('combobox', { name: 'Font size' });
    const style = page.getByRole('combobox', { name: 'Paragraph style' });
    assert.ok(await size.isDisabled());
    await runtime.evaluate(async () => {
      const editor = window.wordcraft;
      await editor.execute('file.new', {});
      await editor.execute('ui.tab', { tab: 'Home' });
      await editor.execute('text.insert', { text: 'Inspector selection' });
      await editor.execute('select.all', {});
      await editor.execute('format.size', { size: 13.5 });
    });
    await frame.locator('canvas').press('Shift');
    await size.getByText('13.5 pt').waitFor();
    await size.press('Enter');
    await size.press('ArrowDown');
    await size.press('Escape');
    assert.equal(await size.innerText(), '13.5 pt');
    await size.press('Enter');
    await size.press('ArrowDown');
    await size.press('Enter');
    await size.getByText('14 pt').waitFor();
    assert.ok(await size.evaluate(element => element === document.activeElement));
    assert.equal(await runtime.evaluate(async () => (await window.wordcraft.execute('format.state', {})).size), 14);
    await size.click();
    await page.getByRole('option', { name: '24 pt', exact: true }).click();
    await runtime.waitForFunction(async () => (await window.wordcraft.execute('format.state', {})).size === 24);
    await style.click();
    await page.getByRole('option', { name: 'Heading 1', exact: true }).click();
    await runtime.waitForFunction(async () => (await window.wordcraft.execute('format.state', {})).style === 'Heading1');
    await page.getByRole('button', { name: 'Hide inspector' }).click();
  }
  const doc = await runtime.evaluate(async () => {
    const editor = window.wordcraft;
    await editor.execute('file.new', {});
    await editor.execute('text.insert', { text: 'Meeting notes' });
    await editor.execute('layout.orientation', { value: 'landscape' });
    await editor.execute('review.newComment', { text: 'Confirm the agenda' });
    await editor.execute('review.trackChanges', { value: true });
    await editor.execute('text.insert', { text: ' (revised)' });
    await editor.execute('insert.table', { rows: 2, cols: 3 });
    return editor.docInspect({});
  });
  assert.ok(doc.blocks.some(block => block.type === 'table' && block.rows === 2 && block.cols === 3));
  assert.ok(doc.parts.some(part => part.text === 'Confirm the agenda'));
  assert.ok(doc.blocks.some(block => block.runs?.some(run => Object.hasOwn(run.props, 'ins'))));
}

/** Runs against the Vite development server and its Rust nf-cli bridge. */
export async function verifyQuillWriting(base) {
  const browser = await chromium.launch({
    executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
  });
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({ viewport: { width, height: 900 }, acceptDownloads: true });
      try {
        await verifyFullQuill(page, base);
        await page.getByRole('link', { name: 'Forge manuscript' }).click();
        const input = page.getByRole('textbox', { name: 'Document text' });
        await input.fill('Section One\nHello 😀 world');
        await page.getByRole('button', { name: 'Apply document text' }).click();
        await page.getByText(/Up to date/).first().waitFor();

        const format = page.getByRole('button', { name: 'Formatting tools' });
        if (await format.isVisible()) {
          assert.equal(await page.getByRole('combobox', { name: 'Paragraph style' }).count(), 0);
          await format.click();
        }
        await input.focus();
        await input.press('Control+Home');
        await input.press('Shift+End');
        await page.getByRole('combobox', { name: 'Paragraph style' }).click();
        await page.getByRole('option', { name: 'Heading 1', exact: true }).click();
        await page.getByRole('button', { name: 'Document outline' }).waitFor();

        await input.focus();
        await input.press('Control+End');
        await input.press('Home');
        for (const _letter of 'Hello 😀') await input.press('Shift+ArrowRight');
        await page.getByRole('button', { name: 'Bold', exact: true }).click();
        await page.getByRole('radio', { name: 'Preview', exact: true }).click();
        const bold = page.getByText('Hello 😀', { exact: true });
        assert.equal(await bold.evaluate(node => getComputedStyle(node).fontWeight), '700');

        const downloading = page.waitForEvent('download');
        await page.getByRole('button', { name: 'Export Word document' }).click();
        const download = await downloading;
        assert.equal(download.suggestedFilename(), 'Untitled document.docx');
        const stream = await download.createReadStream();
        const bytes = await Array.fromAsync(stream);
        const choosing = page.waitForEvent('filechooser');
        await page.getByRole('button', { name: 'Open', exact: true }).click();
        await (await choosing).setFiles({
          name: 'roundtrip.docx',
          mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          buffer: Buffer.concat(bytes),
        });
        await page.getByText('Opened roundtrip.docx', { exact: true }).waitFor();
        assert.equal(await bold.evaluate(node => getComputedStyle(node).fontWeight), '700');

        await page.getByRole('radio', { name: 'Write', exact: true }).click();
        await page.getByRole('button', { name: 'Document outline' }).click();
        await page.getByRole('link', { name: 'Heading 1, Section One' }).click();
        assert.deepEqual(await input.evaluate(node =>
          [node.selectionStart, node.selectionEnd, node === document.activeElement]), [0, 11, true]);
        console.log(`Quill formatting, outline and DOCX round-trip passed at ${width}px`);
      } finally {
        await page.close();
      }
    }
  } finally {
    await browser.close();
  }
}
