import { verifyCommands } from '../../tooling/upstream/commands.mjs';
import assert from 'node:assert/strict';
import { chromium } from 'playwright';

/** The branded Expo route and the studio hash route use the same Quill workspace. */
export async function verifyFullQuill(page, base, url = new URL('#/apps/quill', base).href) {
  // Exercise both save paths. Mobile uses the browser download. Desktop supplies
  // an OS picker handle and records the exact bytes WordCraft writes to it.
  const desktop = page.viewportSize().width >= 1024;
  const usePicker = page.viewportSize().width >= 800;
  await page.addInitScript(nativePicker => {
    if (!nativePicker) { delete window.showSaveFilePicker; return; }
    window.showSaveFilePicker = async ({ suggestedName }) => {
      let bytes;
      return { name: suggestedName, kind: 'file', createWritable: async () => ({
        write: async data => { bytes = new Uint8Array(await new Blob([data]).arrayBuffer()); },
        close: async () => { window.quillTestSave = { name: suggestedName, bytes: Array.from(bytes) }; },
      }) };
    };
  }, usePicker);
  const library = page.getByRole('region', { name: 'Document library' });
  const fileActions = library.getByRole('button', { name: 'File actions', exact: true });
  // Hold the engine at startup so even a fast machine exercises the interval
  // when its canvas could steal focus from a menu with no available actions.
  const startup = Promise.withResolvers();
  await page.route('**/engines/wordcraft/index.html*', async route => {
    await startup.promise;
    await route.continue();
  }, { times: 1 });
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
    await fileActions.waitFor();
    assert.ok(await fileActions.isDisabled(), 'File actions must wait for WordCraft to be ready');
  } finally { startup.resolve(); }
  const button = name => page.getByRole('button', { name, exact: true });
  const newDocument = library.getByRole('button', { name: 'New blank document', exact: true });
  await newDocument.waitFor();
  await library.getByRole('button', { name: 'New Studio handbook document', exact: true }).waitFor();
  assert.ok(await library.evaluate(element => element.scrollWidth <= element.clientWidth + 1),
    'the document library must fit the viewport');
  await fileActions.click({ timeout: 90_000 });
  const menu = page.getByRole('menu', { name: 'File actions' });
  await menu.getByRole('menuitem', { name: 'Options', exact: true }).and(page.locator(':focus')).waitFor();
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  await fileActions.and(page.locator(':focus')).waitFor();
  const frameHandle = await page.locator('iframe').elementHandle();
  const runtime = await frameHandle.contentFrame();
  assert.ok(runtime, 'Quill must open its packaged WordCraft editor');
  await runtime.waitForURL(target => target.pathname.includes('/engines/wordcraft/'));
  assert.equal(new URL(runtime.url()).origin, new URL(base).origin);
  await runtime.waitForFunction(() => typeof window.wordcraft?.execute === 'function', undefined, { timeout: 90_000 });

  await verifyCommands(runtime, 'quill');

  async function exportCopy(pdf = false) {
    await button('Export').click();
    const format = button(pdf ? 'PDF' : 'Word document (.docx)');
    let saved;
    let filename;
    if (usePicker) {
      await runtime.evaluate(() => { delete window.quillTestSave; });
      await format.click();
      await runtime.waitForFunction(() => !!window.quillTestSave);
      const file = await runtime.evaluate(() => window.quillTestSave);
      filename = file.name;
      saved = Buffer.from(file.bytes);
    } else {
      const [download] = await Promise.all([page.waitForEvent('download'), format.click()]);
      filename = download.suggestedFilename();
      saved = Buffer.concat(await Array.fromAsync(await download.createReadStream()));
    }
    assert.equal(saved.subarray(0, pdf ? 5 : 2).toString(), pdf ? '%PDF-' : 'PK');
    assert.match(filename, pdf ? /\.pdf$/i : /\.docx$/i);
    return { bytes: saved, filename };
  }
  if (page.viewportSize().width < 600) {
    await button('New Studio handbook document').click();
    await runtime.waitForFunction(async () => (await window.wordcraft.uiInspect({})).view.mode === 'web');
    const pageTop = () => runtime.evaluate(async () => (await window.wordcraft.uiInspect({})).pages[0][1]);
    // Wait for the host to finish resizing the iframe from print to reflow.
    const margin = page.locator('.qe-scroll-margin');
    await margin.waitFor({ state: 'attached' });
    const initial = await pageTop();
    if (await page.evaluate(() => matchMedia('(pointer:coarse)').matches)) {
      await margin.waitFor();
      const box = await margin.boundingBox();
      await page.mouse.move(box.x + 10, box.y + 50);
      await page.mouse.down();
      await page.mouse.move(box.x + 10, box.y + 260, { steps: 8 });
      await page.mouse.up();
    } else {
      await page.mouse.move(180, 360);
      await page.mouse.wheel(0, 450);
    }
    await runtime.waitForFunction(async top => (await window.wordcraft.uiInspect({})).pages[0][1] < top - 200, initial);
    // Cross the 1500 ms idle poll. A review.changes read used to reset this scroll position.
    await page.waitForTimeout(2000);
    assert.ok(await pageTop() < initial - 200, 'the editor must stay at the reading position');
    await button('Documents').click();
  }
  const opening = page.waitForEvent('filechooser');
  await library.getByRole('button', { name: 'Open a file from this device', exact: true }).click();
  await (await opening).setFiles({
    name: 'quill-check.md', mimeType: 'text/markdown', buffer: Buffer.from('# Notes\n\nOpened from the file picker.'),
  });
  await library.waitFor({ state: 'hidden' });
  await runtime.waitForFunction(async () => (await window.wordcraft.docInspect({})).blocks
    .some(block => block.text === 'Opened from the file picker.'));
  await button('Documents').click();
  await library.getByRole('button', { name: 'Back to document' }).click();
  await library.waitFor({ state: 'hidden' });
  assert.ok((await runtime.evaluate(() => window.wordcraft.docInspect({}))).blocks
    .some(block => block.text === 'Opened from the file picker.'));
  await runtime.evaluate(() => window.wordcraft.execute('text.insert', { text: 'Draft ' }));
  const imported = await runtime.evaluate(() => window.wordcraft.uiInspect({}));
  assert.equal(imported.dirty, true);
  const markdownCopy = await exportCopy();
  assert.match(markdownCopy.filename, /^quill-check\.docx$/i);
  const afterCopy = await runtime.evaluate(() => window.wordcraft.uiInspect({}));
  assert.equal(afterCopy.title, imported.title, 'exporting a Word copy keeps the open Markdown file');
  assert.equal(afterCopy.dirty, true, 'exporting a copy leaves the source draft unsaved');
  await button('Documents').click();
  await newDocument.click();
  await library.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement === document.querySelector('iframe'));
  await page.keyboard.type('Quill keyboard draft');
  await runtime.waitForFunction(async () =>
    (await window.wordcraft.docInspect({})).blocks.some(block => block.text === 'Quill keyboard draft'));
  await button('Documents').click();
  const opened = library.getByRole('region', { name: 'Open documents' });
  const activeRow = opened.locator('button[aria-current=true]');
  await activeRow.waitFor();
  assert.ok(await activeRow.evaluate(row => row.clientHeight <= 100 && row.scrollWidth <= row.clientWidth),
    'the current-document icon must leave room for the name and save status');
  await opened.getByRole('button', { name: /quill-check.md.*Unsaved changes/ }).click();
  await library.waitFor({ state: 'hidden' });
  await runtime.waitForFunction(async () => (await window.wordcraft.docInspect({})).blocks
    .some(block => block.text.includes('Opened from the file picker.')));
  await button('Documents').click();
  await opened.getByRole('button', { name: /Document.*Unsaved changes/ }).click();
  await library.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement === document.querySelector('iframe'));
  await page.keyboard.press('Control+a');
  if (desktop) {
    await button('Inspector').waitFor();
    const tab = name => page.getByRole('tab', { name, exact: true });
    await tab('Home').waitFor();
    const tabs = page.getByRole('tablist', { name: 'WordCraft ribbon' });
    assert.deepEqual(await tabs.getByRole('tab').allTextContents(), [
      'File', 'Home', 'Insert', 'Draw', 'Design', 'Layout', 'References',
      'Mailings', 'Review', 'View', 'Developer', 'Citations', 'Help',
    ]);
    assert.ok(await tabs.evaluate(node => node.scrollWidth <= node.clientWidth + 1), 'all tabs fit');
    await page.waitForFunction(() => {
      const frame = document.querySelector('iframe').getBoundingClientRect();
      const header = document.querySelector('.qr-header').getBoundingClientRect();
      return Math.abs(frame.y + 64 - header.bottom) < 1 && Math.abs(frame.bottom - innerHeight) < 1;
    });
    await runtime.waitForFunction(async () => {
      const { ui, canvasRect } = await window.wordcraft.uiInspect({});
      return ui.tab === 'Home' && !ui.ribbonCollapsed && canvasRect[1] === 158;
    });
    for (const name of ['Insert', 'Layout', 'Review', 'Home']) {
      await tab(name).click();
      await runtime.waitForFunction(async name => (await window.wordcraft.uiInspect({})).ui.tab === name, name);
      await page.getByRole('tab', { name, exact: true, selected: true }).waitFor();
    }
    await button('Simplify ribbon').click();
    await page.getByRole('combobox', { name: 'Font size' }).waitFor();
    await button('Comment on selection').click();
    const draft = page.getByRole('textbox', { name: 'Comment', exact: true });
    await draft.fill('Keep this comment');
    await button('Expand ribbon').click();
    assert.equal(await page.getByRole('button', { name: /classic/i }).count(), 0);
    await tab('Insert').click();
    await page.getByRole('tab', { name: 'Insert', selected: true }).waitFor();
    await tab('Home').click();
    await page.getByRole('tab', { name: 'Home', selected: true }).waitFor();
    await tab('Home').waitFor();
    await button('Simplify ribbon').click();
    await button('Comment on selection').click();
    assert.equal(await draft.inputValue(), 'Keep this comment');
    await draft.press('Escape');
    await button('Expand ribbon').click();
    assert.ok(await frameHandle.evaluate(node => node.isConnected), 'ribbon changes keep the document');
    await button('Draw').click();
    await runtime.waitForFunction(async () => (await window.wordcraft.uiInspect({})).ui.tab === 'Draw');
    await page.locator('button[aria-label="Draw"][aria-pressed=true]').click();
    await runtime.waitForFunction(async () => (await window.wordcraft.uiInspect({})).ui.tab === 'Home');
    const dock = page.getByRole('complementary', { name: 'Inspector' });
    if (!(await dock.isVisible())) await button('Inspector').click();
    await dock.getByRole('button', { name: 'Bold', exact: true }).click();
    await page.waitForFunction(() => document.activeElement === document.querySelector('iframe'));
    await runtime.waitForFunction(async () => (await window.wordcraft.execute('format.state', {})).bold);
    await dock.locator('button[aria-label="Bold"][aria-pressed=true]').waitFor();
    await page.keyboard.press('Control+b');
    await dock.locator('button[aria-label="Bold"][aria-pressed=false]').waitFor();
    await button('Close inspector').click();
    await button('Compact toolbar').click();
    await button('Show ribbon').click();
    await button('Compact toolbar').click();
    assert.ok(await frameHandle.evaluate(node => node.isConnected), 'changing the layout keeps the document');
  }
  // The compact toolbar mounts before the live selection has been read from WordCraft.
  const formatting = page.getByRole('toolbar', { name: 'Formatting', exact: true });
  const { styleName } = await runtime.evaluate(() => window.wordcraft.execute('format.state', {}));
  await formatting.getByRole('button', { name: `Paragraph style: ${styleName}. Open styles`, exact: true }).waitFor();
  await formatting.getByRole('button', { name: 'Comment on selection', exact: true }).click();
  const composer = formatting.getByRole('textbox', { name: 'Comment', exact: true });
  await composer.and(page.locator(':focus')).waitFor();
  assert.equal(await composer.inputValue(), '', 'cancelled drafts stay cleared across layout changes');
  await composer.fill('Temporary comment');
  await composer.press('Escape');
  await composer.waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement === document.querySelector('iframe'));
  await button('Bold').click();
  await runtime.waitForFunction(async () => (await window.wordcraft.execute('format.state', {})).bold === true);
  await button('Styles').click();
  await button('Heading 1').click();
  await runtime.waitForFunction(async () => (await window.wordcraft.execute('format.state', {})).style === 'Heading1');

  await button('Commands').click();
  const search = page.getByRole('searchbox', { name: 'Search commands' });
  await search.fill('bold');
  await page.locator('.qe-command-directory').getByRole('button', { name: 'Bold', exact: true }).waitFor();
  await button('Clear search').click();
  await button('Close panel').click();
  assert.equal(await frameHandle.evaluate(node => node.isConnected), true, 'search keeps the document open');
  assert.ok((await runtime.evaluate(() => window.wordcraft.docInspect({}))).blocks
    .some(block => block.text === 'Quill keyboard draft'), 'unsaved text survives command search');

  if (desktop) await button('Show ribbon').click();
  const { bytes: saved } = await exportCopy();
  await button('Documents').click();
  const reopen = page.waitForEvent('filechooser');
  await library.getByRole('button', { name: 'Open a file from this device', exact: true }).click();
  await (await reopen).setFiles({
    name: 'roundtrip.docx', mimeType: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    buffer: saved,
  });
  await library.waitFor({ state: 'hidden' });
  await runtime.waitForFunction(async () => (await window.wordcraft.docInspect({})).blocks
    .some(block => block.text === 'Quill keyboard draft'));
  const pdfCopy = await exportCopy(true);
  assert.equal(pdfCopy.filename, 'roundtrip.pdf');
  const docxCopy = await exportCopy();
  assert.equal(docxCopy.filename, 'roundtrip copy.docx', 'a Word copy must have a different name from its source');
  if (desktop) await button('Compact toolbar').click();
  for (const name of ['Type', 'Page', 'Review', 'Commands']) {
    await button(name).click();
    await button('Close panel').click();
    await button('Close panel').waitFor({ state: 'hidden' });
  }
  if (desktop) await button('Show ribbon').click();
  await button('Insert').click();
  await button('Insert table').click();
  await runtime.waitForFunction(async () => (await window.wordcraft.uiInspect({})).dialogs.length > 0);
  await page.keyboard.press('Enter');
  await runtime.waitForFunction(async () => (await window.wordcraft.docInspect({})).blocks
    .some(block => block.type === 'table' && block.rows === 2 && block.cols === 5));
  if (desktop) {
    for (const name of ['Table Layout', 'Table Design']) {
      await page.getByRole('tab', { name, exact: true }).click();
      await runtime.waitForFunction(async tab => (await window.wordcraft.uiInspect({})).ui.tab === tab, name);
    }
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
  await button('Documents').click();
  await library.evaluate(node => {
    const dataTransfer = new DataTransfer();
    dataTransfer.items.add(new File(['A dropped document'], 'drop.md', { type: 'text/markdown' }));
    node.dispatchEvent(new DragEvent('drop', { dataTransfer, bubbles: true, cancelable: true }));
  });
  await library.waitFor({ state: 'hidden' });
  await runtime.waitForFunction(async () => (await window.wordcraft.docInspect({})).blocks
    .some(block => block.text === 'A dropped document'));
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
        await page.getByRole('button', { name: 'Documents', exact: true }).click();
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
