import assert from 'node:assert/strict';

export const studios = ['prism', 'cadence', 'splice', 'folio', 'quill', 'tally', 'pitch'];
const modes = {
  desktop: { header: 52, control: 24, options: { viewport: { width: 1440, height: 900 } } },
  tablet: { header: 56, control: 40, options: { viewport: { width: 1180, height: 820 }, hasTouch: true, isMobile: true } },
};
const HEADER = '.nf-head,.ps-studio-bar,.qr-title,.qe-header';

/** Opens a studio on a document, past any start page. */
export async function openStudio(page, base, id) {
  await page.goto(base + '#/apps/' + id);
  if (id === 'quill') await page.getByRole('button', { name: 'New blank document' }).first().click();
  const head = page.locator(HEADER).first();
  await head.waitFor({ timeout: 90_000 });
  await head.locator('button[aria-label^=Export]:enabled').first().waitFor({ timeout: 90_000 });
  return head;
}

/** One rule set for every studio: bar, title, primary action, text sizes and touch targets. */
export async function measure(page) {
  return page.evaluate(selector => {
    const seen = e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(e).visibility !== 'hidden' ? r : null; };
    const head = [...document.querySelectorAll(selector)].find(seen), h = head.getBoundingClientRect();
    const buttons = [...head.querySelectorAll('button')].filter(seen), last = buttons.at(-1), exports = head.querySelector('button[aria-label^=Export]');
    const title = [...head.querySelectorAll('.nf-title,.ps-title,.qr-name,.qe-name')].find(seen)?.getBoundingClientRect();
    const page = head.closest('.nf-desk,.nf-office,.ps-studio,.qf') ?? document.body;
    const own = [...page.querySelectorAll('button,select,[role=tab],[role=radio]')].filter(seen);
    const texts = [...page.querySelectorAll('*')].filter(e => seen(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim()));
    return {
      bar: Math.round(h.height), color: getComputedStyle(head).backgroundColor,
      first: buttons[0].getAttribute('aria-label'), last: last.getAttribute('aria-label'), lastText: last.textContent.trim(),
      filled: getComputedStyle(exports).backgroundColor !== 'rgba(0, 0, 0, 0)' && getComputedStyle(exports).color,
      crowded: title && [...head.querySelectorAll('button,[role=tablist],.qr-brand,.nf-brand')].filter(e => seen(e) && !e.closest('.nf-title,.ps-title,.qr-name')).filter(e => { const r = e.getBoundingClientRect(); return r.left < title.right - 1 && r.right > title.left + 1; }).map(e => e.getAttribute('aria-label') ?? e.className),
      cut: [...page.querySelectorAll('[class*=rail],[class*=toolbar]')].filter(e => { const r = seen(e); return r && [...e.children].some(c => { const b = c.getBoundingClientRect(); return b.width && r.height > r.width && (b.right > r.right + 1 || b.left < r.left - 1); }); }).map(e => e.className),
      center: title && Math.round(title.x + title.width / 2 - innerWidth / 2),
      small: own.filter(e => e.getBoundingClientRect().height < (innerWidth === 1180 ? 40 : 20) && getComputedStyle(e, '::after').content === 'none').map(e => e.getAttribute('aria-label') ?? e.textContent).slice(0, 8),
      tiny: [...new Set(texts.filter(e => parseFloat(getComputedStyle(e).fontSize) > 0 && parseFloat(getComputedStyle(e).fontSize) < 11 && !e.closest('svg,canvas,.sp-view,.ps-canvas,[aria-hidden=true]')).map(e => e.textContent.trim().slice(0, 20)))].slice(0, 8),
      wide: innerWidth !== 1180 ? [] : [...page.querySelectorAll('aside,[class*=panel],[class*=inspector]')].map(e => [e.className, seen(e)]).filter(([, r]) => r && r.height > innerHeight * .5 && r.width > innerWidth * .28).map(([c, r]) => c + ' ' + Math.round(r.width)),
    };
  }, HEADER);
}

export async function verifyConsistency(browser, base) {
  const problems = [];
  for (const [mode, { header, options }] of Object.entries(modes)) for (const id of studios) {
    const context = await browser.newContext(options);
    try {
      const page = await context.newPage();
      await openStudio(page, base, id);
      await page.waitForTimeout(800);
      const m = await measure(page);
      const say = text => problems.push(`${id} on ${mode}: ${text}`);
      if (Math.abs(m.bar - header) > 1) say(`the bar is ${m.bar}px, not ${header}`);
      if (m.color !== 'rgb(40, 41, 45)') say(`the bar is ${m.color}`);
      if (!/^All apps|^Documents|^Quill/.test(m.first)) say(`the bar starts with "${m.first}"`);
      if (!/^Export/.test(m.last) || m.lastText !== 'Export') say(`the bar ends with "${m.last}" reading "${m.lastText}"`);
      if (!m.filled) say('Export is not filled');
      // Cadence keeps its transport in the middle of the bar on a tablet.
      if (!(id === 'cadence' && mode === 'tablet') && (m.center === undefined || Math.abs(m.center) > 24)) say(`the title sits ${m.center}px off center`);
      if (m.crowded?.length) say(`the title runs into ${m.crowded.join(', ')}`);
      if (m.cut.length) say(`cut off at the side: ${m.cut.join(', ')}`);
      if (m.small.length) say(`too small to press: ${m.small.join(', ')}`);
      if (m.tiny.length) say(`text under 11px: ${m.tiny.join(', ')}`);
      if (m.wide.length) say(`side panels too wide: ${m.wide.join(', ')}`);
      console.log('consistency', mode, id, JSON.stringify(m));
    } catch (error) { problems.push(`${id} on ${mode}: ${error.message.split('\n')[0]}`); } finally { await context.close(); }
  }
  assert.deepEqual(problems, []);
}
