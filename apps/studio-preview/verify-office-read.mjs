import assert from 'node:assert/strict';
import { editors, frame, openEditor, until } from './verify-office-safety.mjs';

/** Chromium has no voices on a build machine, so these speak on a timer and keep a list of what was said. */
function voices() {
  const list = [{ name: 'Test One', voiceURI: 'one', lang: 'en-US', default: true, localService: true }, { name: 'Test Two', voiceURI: 'two', lang: 'en-GB', default: false, localService: true }];
  window.spoken = [];
  let timer;
  let now;
  const speech = Object.assign(new EventTarget(), {
    getVoices: () => list,
    speak(utterance) {
      now = utterance;
      window.spoken.push({ text: utterance.text, rate: utterance.rate, voice: utterance.voice?.voiceURI });
      timer = setTimeout(() => { now = undefined; utterance.onend?.({}); }, window.hold ? 1e6 : 250);
    },
    cancel() { clearTimeout(timer); const last = now; now = undefined; last?.onerror?.({ error: 'canceled' }); },
  });
  Object.defineProperty(window, 'speechSynthesis', { value: speech });
  window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
}

export async function verifyReadAloud(browser, base, id) {
  const errors = [];
  const silent = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  try {
    const page = await openEditor(silent, base, id, errors);
    await editors[id].start?.(page);
    const button = page.getByRole('button', { name: 'Read aloud', exact: true });
    await button.waitFor();
    await page.waitForTimeout(1000);
    assert.ok(await button.isDisabled());
    assert.match(await button.getAttribute('title'), /no reading voices/, 'the button says why it is off');
  } finally { await silent.close(); }

  const context = await browser.newContext({ viewport: { width: 1280, height: 800 }, acceptDownloads: true });
  await context.addInitScript(voices);
  try {
    const page = await openEditor(context, base, id, errors);
    await editors[id].start?.(page);
    const { execute, request } = editors[id];
    const button = name => page.getByRole('button', { name, exact: true });
    const spoken = () => page.evaluate(() => window.spoken.map(entry => entry.text));
    const said = text => until(page, async () => (await spoken()).includes(text), `${id} says "${text}"`);
    const bar = page.getByRole('region', { name: 'Read aloud' });
    const stopped = () => bar.waitFor({ state: 'detached', timeout: 60_000 });
    if (id === 'quill') {
      await execute(page, 'text.insert', { text: 'Café opens at nine. Bring a cup.\nThe last line.', paragraphs: true });
      await execute(page, 'select.range', { anchor: { story: 'body', path: [0], off: 24 }, focus: { story: 'body', path: [0], off: 24 } });
      await page.evaluate(() => { window.hold = true; });
      await button('Read aloud').click();
      await said('Bring a cup.');
      assert.deepEqual(await spoken(), ['Bring a cup.'], 'reading starts at the caret');
      await until(page, async () => (await execute(page, 'document.selection')).text === 'Bring a cup.', 'the sentence is marked in the document');
      await page.evaluate(() => { window.hold = false; });
      await bar.getByRole('button', { name: 'Previous sentence' }).click();
      await said('Café opens at nine.');
      await said('The last line.');
      await stopped();
      // Typing while it reads must not replace the marked sentence.
      await page.evaluate(() => { window.hold = true; });
      await execute(page, 'select.range', { anchor: { story: 'body', path: [0], off: 0 }, focus: { story: 'body', path: [0], off: 0 } });
      await button('Read aloud').click();
      await until(page, async () => (await execute(page, 'document.selection')).text === 'Café opens at nine.', 'the first sentence is marked');
      await frame(page).locator('canvas').first().focus();
      await page.keyboard.press('x');
      await button('Continue reading').waitFor();
      assert.match((await execute(page, 'document.text')).text, /^Café opens at nine\. Bring/, 'a key pauses and changes nothing');
      await bar.getByRole('button', { name: 'Stop reading' }).click();
    } else if (id === 'folio') {
      await page.evaluate(() => { window.hold = true; });
      await button('Read aloud').click();
      await bar.getByRole('button', { name: 'Next sentence' }).click({ timeout: 60_000 });
      await said('High Country');
      await page.waitForTimeout(1200);
      const box = await page.locator('.nf-said').first().boundingBox();
      const stage = await page.locator('.nf-stage').boundingBox();
      assert.ok(box.width > 300 && box.y > stage.y && box.y + box.height < stage.y + stage.height, 'the title is marked where it is on screen');
      await page.evaluate(() => { window.hold = false; });
      await bar.getByRole('button', { name: 'Next sentence' }).click();
      for (const title of ['Blue Hour', 'Last Light']) await said(title);
      await stopped();
      assert.equal((await request(page, 'ui.state')).active.page, 3, 'the page follows the reading');
      assert.equal(await page.locator('.nf-said').count(), 0);
    } else {
      await page.getByRole('button', { name: 'Pitch files' }).click();
      await page.getByRole('button', { name: 'Open example' }).click();
      await until(page, async () => (await execute(page, 'document.inspect')).slides.length === 3, 'the example opens');
      await button('Read aloud').click();
      await said('How contrast directs the eye');
      await said('Size shifts');
      await until(page, async () => (await execute(page, 'document.inspect')).selection.slide === 2, 'the slide follows the reading');
      await stopped();
      await execute(page, 'slide.go', { index: 0 });
      await page.evaluate(() => { window.hold = true; });
      await button('Read aloud').click();
      await bar.waitFor();
      await page.evaluate(() => { window.hold = false; });
      await bar.getByRole('combobox', { name: 'Read', exact: true }).selectOption('Speaker notes');
      await said('Which shape caught your eye first?');
      await bar.getByRole('combobox', { name: 'Speed' }).selectOption('1.5');
      await bar.getByRole('combobox', { name: 'Voice' }).selectOption('two');
      await said('The same color now fills the slide.');
      const last = await page.evaluate(() => window.spoken.at(-1));
      assert.equal(last.rate, 1.5);
      assert.equal(last.voice, 'two');
      await stopped();
    }
    assert.deepEqual(errors, [], 'no uncaught errors in ' + id);
  } finally { await context.close(); }
  console.log(id + ' read aloud passed');
}
