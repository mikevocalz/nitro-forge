import { verifyConsistency } from './verify-consistency.mjs';
import { verifyPrismGestures } from './verify-prism-gestures.mjs';
import { verifyHelp } from './verify-help.mjs';
import { verifyCadenceSound } from './verify-cadence-sound.mjs';
import { verifyProduction } from './verify-production.mjs';
import { verifyTablet } from './verify-tablet.mjs';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { verifyQuillRecovery } from './verify-quill-recovery.mjs';
import { verifyFolio } from './verify-folio.mjs';
import { verifyOffice } from './verify-office.mjs';
import { verifySafety } from './verify-office-safety.mjs';
import { verifyTemplates } from './verify-office-templates.mjs';
import { verifyImport } from './verify-office-import.mjs';
import { verifyRehearsal } from './verify-office-rehearse.mjs';
import { verifyWindows } from './verify-office-windows.mjs';
import { verifyReadAloud } from './verify-office-read.mjs';
import { verifyOfficeTablet } from './verify-office-tablet.mjs';
import { verifyPrismStudio } from './verify-prism-studio.mjs';
import { verifyFullQuill } from './verify-quill-writing.mjs';

// Loads the Studio in Chromium and fails when the shell does not render.
// `dev` serves through Vite's dependency pre-bundling; `preview` serves the
// output of `vite build`, so run the build first.
const mode = process.argv[2] ?? 'dev';
assert.ok(mode === 'dev' || mode === 'preview', `Unknown mode ${mode}; use dev or preview`);

const only = process.env.FORGE_VERIFY_EDITOR;
assert.ok(!only || (mode === 'preview' && ['prism', 'quill', 'tally', 'pitch', 'folio', 'production', 'consistency'].includes(only)));
const root = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
const vite = resolve(dirname(require.resolve('vite/package.json')), 'bin/vite.js');
const port = mode === 'dev' ? 4187 : 4188;
const base = `http://127.0.0.1:${port}/`;
const args = mode === 'dev' ? ['--host', '127.0.0.1', '--port', String(port), '--strictPort']
  : ['preview', '--host', '127.0.0.1', '--port', String(port), '--strictPort'];
const server = spawn(process.execPath, [vite, ...args], { cwd: root, stdio: 'inherit' });
let serverExited = false;
const serverExit = new Promise(done => server.once('exit', () => { serverExited = true; done(); }));
let browser;

try {
  const deadline = Date.now() + 60_000;
  for (;;) {
    if (serverExited) throw new Error('Studio server exited before readiness');
    try { if ((await fetch(base, { signal: AbortSignal.timeout(1000) })).ok) break; } catch { /* not listening yet */ }
    if (Date.now() > deadline) throw new Error('Studio server did not become ready in 60 seconds');
    await new Promise(done => setTimeout(done, 200));
  }

  const executablePath = process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE_PATH || undefined;
  browser = await chromium.launch({ executablePath, args: only === 'production' ? ['--disable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const pageErrors = [];
  page.on('pageerror', error => pageErrors.push(error.stack ?? String(error)));

  await page.goto(base, { waitUntil: 'load' });
  // The first dev load pre-bundles dependencies; give it time, then require the launcher.
  // An uncaught error before the launcher appears fails at once instead of at the timeout.
  try {
    await Promise.race([
      page.getByRole('heading', { name: 'All applications' }).waitFor({ timeout: 90_000 }),
      new Promise((_, reject) => page.once('pageerror', reject)),
    ]);
  } catch (error) {
    const html = await page.locator('#root').innerHTML();
    throw new Error(`Studio shell did not render (${mode}). #root holds ${html.length} characters.\n`
      + `Uncaught page errors:\n${pageErrors.join('\n') || '(none)'}`, { cause: error });
  }
  for (const name of ['Quill', 'Prism', 'Tally', 'Pitch', 'Folio', 'Splice', 'Cadence'])
    assert.ok(await page.getByRole('link', { name: `Open ${name} ` }).isVisible(), `launcher offers ${name}`);
  assert.deepEqual(pageErrors, [], 'no uncaught errors while the shell renders');
  if (mode === 'preview') {
    if (!only || only === 'quill') {
      await verifyFullQuill(page, base);
      const recovery = await browser.newPage({ viewport: { width: 1160, height: 800 }, acceptDownloads: true });
      recovery.on('pageerror', error => pageErrors.push(error.message));
      try { await verifyQuillRecovery(recovery, base); } finally { await recovery.close(); }
      assert.deepEqual(pageErrors, [], 'no uncaught errors while editing in the production Quill build');
    }
    await page.close();
    if (!only || only === 'consistency') await verifyConsistency(browser, base);
    if (!only || only === 'production') {
      await verifyTablet(browser, base, ['splice', 'cadence']);
      await verifyProduction(browser, base);
      await verifyCadenceSound(browser, base);
      await verifyHelp(browser, base);
    }
    if (!only || only === 'prism') {
      await verifyTablet(browser, base, ['prism']);
      await verifyPrismGestures(browser, base);
      const prism = await browser.newPage({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
      prism.on('pageerror', error => pageErrors.push(error.message));
      try { await verifyPrismStudio(prism, base); } finally { await prism.close(); }
      assert.deepEqual(pageErrors, [], 'no uncaught errors in Prism');
    }
    if (!only || only === 'folio') {
      const pdf = await browser.newPage({ viewport: { width: 1280, height: 860 }, acceptDownloads: true });
      pdf.setDefaultTimeout(60000);
      pdf.on('pageerror', error => pageErrors.push(error.message));
      try { await verifyFolio(pdf, base); } finally { await pdf.close(); }
      assert.deepEqual(pageErrors, [], 'no uncaught errors in Folio');
    }
    for (const id of ['quill', 'folio', 'tally', 'pitch']) {
      if (only && only !== id) continue;
      await verifySafety(browser, base, id);
      await verifyOfficeTablet(browser, base, id);
      if (id !== 'tally') await verifyReadAloud(browser, base, id);
      if (id !== 'folio') await verifyTemplates(browser, base, id);
      if (id === 'folio' || id === 'pitch') await verifyImport(browser, base, id);
      if (id === 'pitch') { await verifyRehearsal(browser, base); await verifyWindows(browser, base); }
    }
    for (const id of ['tally', 'pitch']) {
      if (only && id !== only) continue;
      const sheet = await browser.newPage({ viewport: { width: 850, height: 600 }, acceptDownloads: true });
      sheet.setDefaultTimeout(60000);
      sheet.on('pageerror', error => pageErrors.push(error.message));
      try { await verifyOffice(sheet, base, id); } finally { await sheet.close(); }
      assert.deepEqual(pageErrors, [], 'no uncaught errors in ' + id);
    }
  }
  console.log(`Studio shell rendered in Chromium (${mode})`);
} finally {
  await browser?.close();
  if (!serverExited) {
    server.kill('SIGTERM');
    let graceTimer;
    await Promise.race([serverExit, new Promise(done => { graceTimer = setTimeout(done, 5000); })]);
    clearTimeout(graceTimer);
    if (!serverExited) { server.kill('SIGKILL'); await serverExit; }
  }
}
