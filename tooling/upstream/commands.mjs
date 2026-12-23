import { strict as assert } from 'node:assert';
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';

// Snapshot the actual bridge in Chromium. An ID describes what the engine
// offers. It is never interpreted as a command to run or a safe UI default.
export async function verifyCommands(frame, studio) {
  if (process.env.FORGE_VERIFY_EDITOR !== studio) return;
  const source = { quill: 'wordcraft', tally: 'gridcraft', pitch: 'deckcraft', folio: 'pdfcraft' }[studio];
  assert.ok(source);
  const rows = await frame.evaluate(async name => {
    if (name === 'pdfcraft') {
      // An idle page answers on its next frame, and this makes it draw one.
      const wake = setInterval(() => dispatchEvent(new Event('hashchange')), 40);
      try { return (await document.getElementById(name).request('ui.commands')).commands.map(entry => entry.id); }
      finally { clearInterval(wake); }
    }
    const entries = name === 'wordcraft' ? await window.wordcraft.commands({}) : await window[name].commands();
    return entries.map(entry => entry.id);
  }, source);
  const current = [...new Set(rows)].sort();
  for (const id of current) assert.match(id, /^[a-zA-Z0-9_.:-]{1,160}$/);
  for (const id of ['edit.undo', 'edit.redo', 'file.open', 'file.save', studio === 'folio' ? 'file.save_as' : 'file.saveAs']) {
    assert.ok(current.includes(id), source + ' no longer exposes ' + id);
  }
  const path = new URL('./commands/' + studio + '.txt', import.meta.url);
  const previous = readFileSync(path, 'utf8').trim().split('\n');
  const added = current.filter(id => !previous.includes(id));
  const removed = previous.filter(id => !current.includes(id));
  const details = ['## ' + source + ' browser commands (' + current.length + ')',
    '', 'Added (' + added.length + ') ' + added.join(', '),
    '', 'Removed (' + removed.length + ') ' + removed.join(', '), ''].join('\n');
  if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, details);
  console.log(details);
  if (process.env.FORGE_RECORD_COMMANDS === '1') {
    writeFileSync(path, current.join('\n') + '\n');
  } else {
    assert.deepEqual(current, previous, 'Unexpected command drift. Review changes to the host and the command list.');
  }
}
