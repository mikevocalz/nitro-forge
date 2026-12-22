// Records the WordCraft page API responses the selection classifier and the
// config seeding read, from a running Quill web build, into
// tests/fixtures/wordcraft-host.json. The unit tests replay that file.
//
// Usage: node packages/quill/tests/record-wordcraft-selection.mjs [studio URL]
// Default URL: the preview's /wordcraft route. Needs the Playwright install of
// apps/studio-preview and a Chromium (PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH, or
// PLAYWRIGHT_CHANNEL=chrome for an installed Google Chrome).
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';

const { chromium } = createRequire(new URL('../../../apps/studio-preview/package.json', import.meta.url))('playwright');
const url = process.argv[2] ?? 'https://nitro-quill-studio-preview.vercel.app/wordcraft';
const out = new URL('./fixtures/wordcraft-host.json', import.meta.url);
const browser = await chromium.launch({
  ...(process.env.PLAYWRIGHT_CHANNEL ? { channel: process.env.PLAYWRIGHT_CHANNEL } : {}),
  executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH,
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});

async function openEditor(seed) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 1024 } });
  if (seed) {
    await context.addInitScript(text => {
      if (location.pathname.includes('/engines/wordcraft/') && !localStorage.getItem('wordcraft/config.toml'))
        localStorage.setItem('wordcraft/config.toml', text);
    }, seed);
  }
  const page = await context.newPage();
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120_000 });
  let runtime;
  for (let i = 0; i < 600 && !runtime; i++) {
    runtime = page.frames().find(frame => frame !== page.mainFrame() && frame.url().includes('/engines/wordcraft/'));
    if (!runtime) await page.waitForTimeout(200);
  }
  if (!runtime) throw new Error('The page has no WordCraft frame.');
  await runtime.waitForFunction(() => typeof window.wordcraft?.execute === 'function', undefined, { timeout: 120_000 });
  return { context, page, runtime };
}

const fixture = { recordedAt: new Date().toISOString(), source: url, config: {}, selection: {} };

// 1. Config: what a fresh profile writes, and what a partial seed produces.
{
  const { context, page, runtime } = await openEditor();
  await page.waitForTimeout(1500);
  fixture.config.freshProfile = await runtime.evaluate(() => localStorage.getItem('wordcraft/config.toml'));
  await context.close();
}
{
  const seed = 'schema_version = 1\nribbonCollapsed = true\nquickAccessToolbar = false\nshowDiscord = false\n';
  const { context, page, runtime } = await openEditor(seed);
  await page.waitForTimeout(1500);
  fixture.config.partialSeed = {
    seed,
    written: await runtime.evaluate(() => localStorage.getItem('wordcraft/config.toml')),
    ui: await runtime.evaluate(async () => {
      const { ui } = await window.wordcraft.uiInspect({});
      return { ribbonCollapsed: ui.ribbonCollapsed, quickAccessToolbar: ui.quickAccessToolbar, showDiscord: ui.showDiscord };
    }),
  };
  await context.close();
}

// 2. Selection: the responses the classifier reads, per selection state.
const { page, runtime } = await openEditor();
const run = (id, params = {}) => runtime.evaluate(([id, params]) => window.wordcraft.execute(id, params), [id, params]);
async function record(name) {
  await page.waitForTimeout(400);
  fixture.selection[name] = await runtime.evaluate(async () => {
    const w = window.wordcraft;
    const attempt = async call => { try { return { ok: await call() }; } catch (error) { return { error: String(error?.message ?? error) }; } };
    const inspect = await w.uiInspect({});
    const selection = await attempt(() => w.execute('document.selection', {}));
    const anchorPath = selection.ok?.anchor?.path;
    return {
      uiInspect: {
        canvasRect: inspect.canvasRect, window: inspect.window, ui: { backstage: inspect.ui.backstage },
        dialogs: inspect.dialogs, status: inspect.status, caret: inspect.caret, title: inspect.title,
        dirty: inspect.dirty, focused: inspect.focused,
      },
      documentSelection: selection.ok ? { anchor: selection.ok.anchor, focus: selection.ok.focus, text: selection.ok.text } : selection,
      paragraph: anchorPath ? await attempt(() => w.execute('document.paragraph', { path: anchorPath }).then(r => ({ paragraph: r.paragraph }))) : null,
      reviewChanges: await attempt(() => w.execute('review.changes', {})),
      drawMode: await attempt(() => w.execute('view.state', {}).then(v => v.draw.mode)),
      // `search` also matches labels, so keep the exact id only, as the hooks do.
      commands: await attempt(() => w.commands({ search: 'table.insertRowBelow' })
        .then(list => list.filter(({ id }) => id === 'table.insertRowBelow').map(({ id, enabled }) => ({ id, enabled })))),
    };
  });
}
await record('startScreen');
await run('file.new');
await run('ui.tab', { tab: 'Home' });
await run('text.insert', { text: 'Alpha beta gamma' });
await record('textCaret');
await run('select.text', { text: 'gamma' });
await record('textRange');
await run('select.text', { text: 'beta' });
await run('review.newComment', { text: 'Check this' });
await run('select.text', { text: 'beta' });
await record('commentRange');
await run('select.text', { text: 'Alpha' });
await record('textRangeOutsideComment');
await run('review.trackChanges', { value: true });
await run('select.text', { text: 'gamma' });
await run('select.collapse');
await run('text.insert', { text: 'new ' });
await run('review.trackChanges', { value: false });
await run('select.text', { text: 'new' });
await record('trackedInsertion');
await run('select.all');
await run('select.collapse');
await run('insert.table', { rows: 2, cols: 2 });
await record('tableCell');
await run('draw.pen');
await record('penMode');
await run('draw.stroke', { page: 0, points: [[100, 100], [150, 120], [200, 160]] });
await run('draw.select');
await run('select.objects', { index: 0 });
await record('inkObject');
await run('ui.tab', { tab: 'File' });
await record('backstage');
writeFileSync(out, JSON.stringify(fixture, null, 1) + '\n');
console.log('Recorded', Object.keys(fixture.selection).join(', '), 'to', out.pathname);
await browser.close();
