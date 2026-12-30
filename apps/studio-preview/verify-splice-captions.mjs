import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

/** Mono 16-bit WAV. `at` gives the sample for a time in seconds. */
function wav(seconds, at, rate = 16000) {
  const count = Math.round(seconds * rate), bytes = Buffer.alloc(44 + count * 2);
  bytes.write('RIFF');
  bytes.writeUInt32LE(bytes.length - 8, 4);
  bytes.write('WAVEfmt ', 8);
  bytes.writeUInt32LE(16, 16);
  bytes.writeUInt16LE(1, 20);
  bytes.writeUInt16LE(1, 22);
  bytes.writeUInt32LE(rate, 24);
  bytes.writeUInt32LE(rate * 2, 28);
  bytes.writeUInt16LE(2, 32);
  bytes.writeUInt16LE(16, 34);
  bytes.write('data', 36);
  bytes.writeUInt32LE(count * 2, 40);
  for (let i = 0; i < count; i++) bytes.writeInt16LE(Math.round(at(i / rate) * 32000), 44 + i * 2);
  return bytes;
}

/** Captions, hidden shots, frame shapes, guides, scrubbing, beats and clip volume, on screen and in exported files. */
export async function verifySpliceCaptions(browser, base, route) {
  const context = await browser.newContext({ viewport: { width: 1366, height: 860 }, acceptDownloads: true });
  const page = await context.newPage();
  const errors = [];
  page.setDefaultTimeout(60000);
  page.on('pageerror', e => errors.push(e.message));
  const button = name => page.getByRole('button', { name, exact: true });
  const click = name => button(name).click();
  const tab = name => page.getByRole('tab', { name, exact: true }).click();
  const radio = name => page.getByRole('radio', { name, exact: true }).click();
  const slider = name => page.getByRole('slider', { name, exact: true });
  const near = (a, b, by, what) => assert.ok(Math.abs(a - b) <= by, `${what}: ${a} is not ${b}`);
  const saved = () => page.getByText(/^Saved( \d|$)/).waitFor();
  const playhead = slider('Playhead');
  const time = async () => Number(await playhead.inputValue());
  const length = async () => Number(await playhead.getAttribute('max'));
  const go = async t => {
    await playhead.fill(String(t));
    near(await time(), t, 0.001, 'playhead');
  };
  const choose = async (name, file) => {
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), click(name)]);
    await chooser.setFiles(file);
  };
  const download = async name => {
    const [file] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), click(name)]);
    return { name: file.suggestedFilename(), bytes: await readFile(await file.path()), path: await file.path() };
  };
  const cues = () => page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.sp-cue')];
    const lane = document.querySelector('.sp-cues')?.getBoundingClientRect();
    const total = Number(document.querySelector('[aria-label=Playhead]').max);
    return nodes.map(n => {
      const box = n.getBoundingClientRect();
      return { text: n.textContent, start: (box.left - lane.left) / lane.width * total, end: (box.right - lane.left) / lane.width * total };
    });
  });
  const same = async (expected, what) => {
    const got = await cues();
    assert.deepEqual(got.map(c => c.text), expected.map(c => c[0]), what);
    got.forEach((c, i) => {
      near(c.start, expected[i][1], 0.02, `${what}: start of ${c.text}`);
      near(c.end, expected[i][2], 0.02, `${what}: end of ${c.text}`);
    });
  };
  // Opens an export the way a player would and samples pixels and sound at given times.
  const inspect = async (path, times, sounds = []) => {
    await page.evaluate(() => {
      document.querySelector('#spl-output')?.remove();
      document.body.append(Object.assign(document.createElement('input'), { type: 'file', id: 'spl-output', hidden: true }));
    });
    const input = page.locator('#spl-output');
    await input.setInputFiles(path);
    return input.evaluate(async (input, { times, sounds }) => {
      const file = input.files[0], video = document.createElement('video'), url = URL.createObjectURL(file);
      video.muted = true;
      const wait = (event, act) => new Promise((resolve, reject) => {
        video['on' + event] = resolve;
        video.onerror = () => reject(video.error);
        act();
      });
      await wait('loadeddata', () => { video.src = url; });
      if (video.duration === Infinity) await wait('seeked', () => { video.currentTime = Number.MAX_SAFE_INTEGER; });
      const canvas = Object.assign(document.createElement('canvas'), { width: video.videoWidth, height: video.videoHeight });
      const c = canvas.getContext('2d', { willReadFrequently: true });
      const pixels = [];
      for (const [t, x, y] of times) {
        await wait('seeked', () => { video.currentTime = t; });
        c.drawImage(video, 0, 0);
        pixels.push([...c.getImageData(x * canvas.width, y * canvas.height, 1, 1).data].slice(0, 3));
      }
      let levels = [];
      if (sounds.length) {
        const mix = await new OfflineAudioContext(1, 1, 48000).decodeAudioData(await file.arrayBuffer());
        const data = mix.getChannelData(0);
        levels = sounds.map(t => data.slice(t * 48000 - 1200, t * 48000 + 1200).reduce((a, b) => Math.max(a, Math.abs(b)), 0));
      }
      URL.revokeObjectURL(url);
      return { size: [video.videoWidth, video.videoHeight], duration: video.duration, pixels, levels };
    }, { times, sounds });
  };
  const magenta = ([r, g, b]) => r > 200 && g < 90 && b > 200;
  const srt = '1\n00:00:01,000 --> 00:00:02,000\nmmmm mmmm\n\n2\n00:00:05,000 --> 00:00:07,000\ncrosses the cut\n\n3\n00:00:11,000 --> 00:00:12,500\nlast words here\n';
  const start = [['mmmm mmmm', 1, 2], ['crosses the cut', 5, 7], ['last words here', 11, 12.5]];

  try {
    await page.goto(base + route + 'splice');
    await page.locator('[aria-label="Import video"]:enabled').waitFor();
    assert.equal(await page.locator('.nf-title [role=status]').textContent(), '', 'an unedited reel reports nothing');
    assert.deepEqual(await page.locator('.nf-panel').evaluateAll(nodes => nodes.map(n => n.offsetWidth)), [264, 280]);
    await tab('Captions');

    // --- Editing and the timeline
    await choose('Import subtitles', { name: 'a.srt', mimeType: 'text/plain', buffer: Buffer.from(srt) });
    await page.getByText('3 captions imported.').waitFor();
    await same(start, 'imported SRT');
    await go(8);
    await click('Add caption at playhead');
    const text = page.getByLabel('Caption text', { exact: true });
    assert.equal(await text.evaluate(el => el === document.activeElement), true, 'the new caption takes the keyboard');
    await page.keyboard.type('typed in');
    await same([start[0], start[1], ['typed in', 8, 10], start[2]], 'added at the playhead');
    await text.blur();
    await click('Undo');
    assert.equal((await cues())[2].text, 'New caption', 'typing is one undo step');
    await click('Undo');
    await same(start, 'undo of add');

    await page.getByRole('button', { name: /^Caption 1:/ }).focus();
    await page.keyboard.press('Shift+ArrowRight');
    await page.keyboard.press('Alt+ArrowRight');
    await same([['mmmm mmmm', 1 + 1 / 3, 2 + 1 / 3 + 1 / 30], start[1], start[2]], 'nudged by keyboard');
    await click('Undo');
    await click('Undo');
    await click('Select caption 1');
    const drag = async (locator, seconds) => {
      const box = await locator.boundingBox();
      const lane = await page.locator('.sp-cues').boundingBox();
      const x = box.x + box.width / 2, y = box.y + box.height / 2;
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.mouse.move(x + seconds / await length() * lane.width, y, { steps: 8 });
      await page.mouse.up();
    };
    await drag(page.locator('.sp-cue').first().getByRole('button'), 1.5);
    await same([['mmmm mmmm', 2.5, 3.5], start[1], start[2]], 'dragged');
    await drag(page.locator('.sp-cue i[data-edge=end]'), 4);
    await same([['mmmm mmmm', 2.5, 5], start[1], start[2]], 'an edge stops at the next caption');
    await click('Undo');
    await click('Undo');
    await same(start, 'each drag is one undo step');

    await click('Select caption 3');
    await go(11.8);
    await click('Split caption at playhead');
    assert.deepEqual((await cues()).slice(2).map(c => c.text).join(' '), 'last words here');
    assert.equal((await cues()).length, 4);
    await click('Select caption 3');
    await click('Merge with next caption');
    await same(start, 'split then merged');
    await page.getByRole('button', { name: /^Caption 3:/ }).focus();
    await page.keyboard.press('Delete');
    await same(start.slice(0, 2), 'deleted');
    await click('Undo');

    // --- Following shots
    await go(1.5);
    await click('Split at playhead');
    await same(start, 'a split under a caption changes nothing');
    await tab('Edit');
    await go(3);
    await slider('Out').fill('5.5');
    await same([start[0], ['crosses the cut', 5, 6.5], ['last words here', 10.5, 12]], 'trim carries later captions');
    await click('Undo');
    await click('Undo');
    await click('Go to shot 1');
    await click('Move later');
    await same([['mmmm mmmm', 5, 6], ['crosses the cut', 9, 11], ['last words here', 11, 12.5]], 'captions follow a moved shot');
    await click('Undo');
    await same(start, 'undo of a move');

    // --- Hidden shots
    assert.equal(await length(), 15);
    await click('Go to shot 1');
    await click('Hide shot');
    assert.equal(await length(), 9);
    await same([['last words here', 5, 6.5]], 'hidden shots hide their captions');
    await saved();
    await page.reload();
    await saved();
    assert.equal(await length(), 9);
    await click('Show shot 1');
    assert.equal(await length(), 15);
    await same(start, 'shown again after a reload');
    await click('Go to shot 3');
    await click('Hide shot');
    await go(9.9);
    await click('Play');
    await button('Play').waitFor();
    near(await time(), 10, 0.001, 'playback ends before a hidden last shot');
    await click('Undo');

    // --- Versions
    await click('Reel versions');
    await click('Save version');
    await page.getByText('Version saved in this browser.').waitFor();
    await click('Close versions');
    await tab('Captions');
    await click('Select caption 1');
    await click('Delete caption');
    await saved();
    await click('Reel versions');
    await click('Restore version 1');
    await page.getByRole('dialog', { name: 'Reel versions' }).waitFor({ state: 'hidden' });
    await same(start, 'restored with a version');

    // --- Subtitle files
    const out = await download('Export SRT');
    assert.equal(out.name, 'Splice.srt');
    assert.equal(out.bytes.toString(), srt);
    const vtt = await download('Export VTT');
    assert.ok(vtt.bytes.toString().startsWith('WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nmmmm mmmm\n'));
    await choose('Import subtitles', { name: 'a.vtt', mimeType: 'text/vtt', buffer: vtt.bytes });
    await page.getByText('3 captions imported.').waitFor();
    await same(start, 'imported WebVTT');

    // --- Style, in the monitor and in stills
    await click('Plate caption style');
    await page.getByLabel('Caption background colour').fill('#ff00ff');
    await slider('Caption size').fill('100');
    await slider('Caption position').fill('50');
    await go(1.5);
    // Just left of the text, inside the plate.
    const spot = await page.locator('canvas[data-captions]').evaluate(canvas => {
      const { data, width } = canvas.getContext('2d').getImageData(0, 360, canvas.width, 1);
      for (let x = 0; x < width; x++) if (data[x * 4 + 3] === 255) return (x + 8) / width;
    });
    assert.ok(spot > 0.1 && spot < 0.5, 'the monitor draws the plate');
    const still = async () => {
      const { bytes } = await download('Save frame as PNG');
      const pixel = await page.evaluate(async ({ bytes, spot }) => {
        const image = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
        const c = Object.assign(document.createElement('canvas'), { width: image.width, height: image.height }).getContext('2d');
        c.drawImage(image, 0, 0);
        return [...c.getImageData(spot * image.width, image.height / 2, 1, 1).data].slice(0, 3);
      }, { bytes: [...bytes], spot });
      return { bytes, pixel };
    };
    const burnt = await still();
    assert.ok(magenta(burnt.pixel), 'burned into the still: ' + burnt.pixel);

    // --- Guides stay on the monitor
    for (const guide of ['title', '9:16', '1:1', '4:5']) {
      await page.getByLabel('Safe area guides').selectOption(guide);
      assert.equal(await page.locator('.sp-guides').getAttribute('data-guide'), guide);
    }
    const frame = await page.locator('.sp-guides rect').first().evaluate(el => el.getBoundingClientRect().width / el.getBoundingClientRect().height);
    near(frame, 4 / 5, 0.03, 'the 4:5 guide');
    assert.ok((await still()).bytes.equals(burnt.bytes), 'a guide changes no pixel of the export');

    await page.getByRole('switch', { name: 'Burn in' }).uncheck();
    assert.ok(!magenta((await still()).pixel), 'left out of the still');
    await page.getByRole('switch', { name: 'Burn in' }).check();

    // --- Hold to scrub
    await go(2);
    const view = await page.locator('.sp-view').boundingBox();
    const x = view.x + view.width / 2, y = view.y + view.height / 3;
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(x + 60, y, { steps: 3 });
    await page.mouse.up();
    assert.equal(await time(), 2, 'a quick drag does not scrub');
    const scrub = async (by, shift) => {
      await go(2);
      await page.mouse.move(x, y);
      await page.mouse.down();
      await page.locator('.sp-scrub').waitFor();
      if (shift) await page.keyboard.down('Shift');
      await page.mouse.move(x + by, y, { steps: 2 });
      const at = await time();
      if (shift) await page.keyboard.up('Shift');
      await page.mouse.up();
      await page.locator('.sp-scrub').waitFor({ state: 'hidden' });
      assert.equal(await time(), at, 'releasing keeps the frame');
      near(at * 30, Math.round(at * 30), 1e-6, 'whole frames');
      return at;
    };
    const fine = await scrub(96, true);
    near(fine, 2 + 8 / 30, 1e-6, 'Shift moves one frame per 12 px');
    assert.ok(await scrub(96, false) > fine, 'a fast drag goes further');

    // --- A clip with sound, in every frame shape. Red left half, green right half.
    const clip = Buffer.from(await page.evaluate(async () => {
      const canvas = Object.assign(document.createElement('canvas'), { width: 640, height: 360 });
      const c = canvas.getContext('2d');
      const audio = new AudioContext(), to = audio.createMediaStreamDestination(), tone = audio.createOscillator(), level = audio.createGain();
      await audio.resume();
      tone.connect(level).connect(to);
      level.gain.value = 0.5;
      tone.start();
      const stream = canvas.captureStream(30);
      stream.addTrack(to.stream.getAudioTracks()[0]);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8,opus' }), chunks = [];
      recorder.ondataavailable = e => chunks.push(e.data);
      const done = new Promise(resolve => { recorder.onstop = resolve; });
      const timer = setInterval(() => {
        c.fillStyle = '#ff0000';
        c.fillRect(0, 0, 320, 360);
        c.fillStyle = '#00ff00';
        c.fillRect(320, 0, 320, 360);
      }, 30);
      recorder.start();
      await new Promise(resolve => setTimeout(resolve, 2600));
      recorder.stop();
      await done;
      clearInterval(timer);
      stream.getTracks().forEach(t => t.stop());
      await audio.close();
      return [...new Uint8Array(await new Blob(chunks).arrayBuffer())];
    }));
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), click('Import video')]);
    await picker.setFiles({ name: 'clip.webm', mimeType: 'video/webm', buffer: clip });
    await button('Go to shot 4').waitFor();
    for (let i = 0; i < 3; i++) {
      await click('Go to shot 1');
      await click('Delete shot');
    }
    await page.waitForFunction(() => document.querySelector('.sp-view video')?.readyState >= 2);
    await tab('Edit');
    await slider('Out').fill('2');
    near(await length(), 2, 0.001, 'clip trimmed to two seconds');
    await tab('Captions');
    assert.equal((await cues()).length, 0, 'captions left with their shots');
    await choose('Import subtitles', { name: 'b.srt', mimeType: 'text/plain', buffer: Buffer.from('1\n00:00:01,000 --> 00:00:01,800\nmmmm mmmm\n') });
    await page.getByText('1 caption imported.').waitFor();

    await tab('Audio');
    await slider('Clip fade in').fill('0.8');
    await go(1);
    await click('Add volume key');
    await go(1.6);
    await slider('Clip volume').fill('0.25');
    assert.equal(await page.locator('.sp-marker').count(), 2);
    await go(0.4);
    near(await page.locator('.sp-view video').evaluate(v => v.volume), 0.5, 0.03, 'the monitor plays the fade');

    await tab('Deliver');
    const portrait = [[0.3, 0.5, 0.1], [0.3, 0.25, 0.5], [0.3, 0.75, 0.5]];
    await radio('9:16');
    const fit = await download('Render offline');
    const fitted = await inspect(fit.path, portrait, [0.1, 0.4, 0.9, 1.7]);
    assert.deepEqual(fitted.size, [720, 1280]);
    near(fitted.duration, 2, 0.05, 'offline length');
    assert.ok(Math.max(...fitted.pixels[0]) < 30, 'fit leaves bars: ' + fitted.pixels[0]);
    assert.ok(fitted.pixels[1][0] > 200 && fitted.pixels[2][1] > 200, 'fit keeps both halves');
    const [a, b, full, low] = fitted.levels;
    assert.ok(a < b && b < full, 'fade in is in the file: ' + fitted.levels);
    near(b / full, 0.5, 0.12, 'half way through the fade');
    near(low / full, 0.25, 0.1, 'volume keys are in the file');

    await click('Fill the frame with every shot');
    const filled = await inspect((await download('Render offline')).path, portrait);
    assert.ok(filled.pixels[0].some(v => v > 100), 'fill covers the frame: ' + filled.pixels[0]);
    await tab('Edit');
    await slider('Crop left to right').fill('1');
    await tab('Deliver');
    const right = await inspect((await download('Render offline')).path, portrait);
    assert.ok(right.pixels[1][1] > 200 && right.pixels[1][0] < 60, 'the crop can move to the right half: ' + right.pixels[1]);
    for (const [shape, size] of [['1:1', [720, 720]], ['4:5', [720, 900]], ['16:9', [1280, 720]]]) {
      await radio(shape);
      const { bytes } = await download('Download still');
      assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], size);
    }

    // --- Burn-in and hidden shots in both exports
    await go(1.4);
    const box = await page.locator('canvas[data-captions]').evaluate(canvas => {
      const { data, width } = canvas.getContext('2d').getImageData(0, 360, canvas.width, 1);
      for (let x = 0; x < width; x++) if (data[x * 4 + 3] === 255) return (x + 8) / width;
    });
    await click('Duplicate shot');
    await click('Hide shot');
    near(await length(), 2, 0.001, 'the hidden copy takes no time');
    const across = [0.1, 0.4, 0.8, 1.2, 1.4, 1.6].map(t => [t, box, 0.5]);
    const offline = await inspect((await download('Render offline')).path, across);
    near(offline.duration, 2, 0.05, 'offline length');
    assert.deepEqual(offline.pixels.map(magenta), across.map(([t]) => t >= 1), 'the caption shows only in its own time');
    // A busy machine drops most real-time frames, so this caption covers the whole movie.
    await tab('Captions');
    await choose('Import subtitles', { name: 'c.srt', mimeType: 'text/plain', buffer: Buffer.from('1\n00:00:00,000 --> 00:00:02,000\nmmmm mmmm\n') });
    await page.getByText('1 caption imported.').waitFor();
    await tab('Deliver');
    const live = await inspect((await download('Render sequence')).path, across);
    near(live.duration, 2, 0.6, 'real-time length');
    assert.ok(live.pixels.every(magenta), 'real-time render burns the caption in: ' + live.pixels.join(' / '));
    await tab('Captions');
    await page.getByRole('switch', { name: 'Burn in' }).uncheck();
    await tab('Deliver');
    for (const render of ['Render offline', 'Render sequence'])
      assert.ok(!(await inspect((await download(render)).path, across)).pixels.some(magenta), render + ' leaves captions out');

    // --- Beats and timing a script, on the demo reel
    await page.goto(base);
    await page.evaluate(() => new Promise(resolve => {
      const open = indexedDB.open('nf.splice.reel.v1', 1);
      open.onsuccess = () => {
        const tx = open.result.transaction('projects', 'readwrite');
        tx.objectStore('projects').clear();
        tx.oncomplete = () => { open.result.close(); resolve(); };
      };
    }));
    await page.goto(base + route + 'splice');
    await page.reload();
    await page.locator('[aria-label="Import video"]:enabled').waitFor();
    await tab('Audio');
    const pulse = wav(15, t => Math.exp(-(t % 0.6) * 25) * Math.sin(t * 2 * Math.PI * 160) * 0.8);
    await choose('Choose audio file', { name: 'pulse.wav', mimeType: 'audio/wav', buffer: pulse });
    await page.getByText('100 BPM estimated').waitFor();
    const marks = await page.locator('.sp-beats u').evaluateAll(nodes => nodes.map(n => parseFloat(n.style.left)));
    near((marks[5] - marks[4]) / 100 * 15, 0.6, 0.001, 'beat marks');
    await page.getByRole('switch', { name: 'Snap to beats' }).check();
    const first = marks[0] / 100 * 15;
    const onBeat = t => { const off = (t - first) / 0.6; return Math.abs(off - Math.round(off)) * 0.6; };
    const ruler = await page.locator('.sp-ruler').boundingBox();
    await page.mouse.click(ruler.x + ruler.width * 0.31, ruler.y + 10);
    assert.ok(onBeat(await time()) < 0.002, 'the playhead lands on a beat: ' + await time());
    near(await time(), 0.31 * 15, 0.35, 'the nearest beat');
    await playhead.press('ArrowRight');
    await playhead.press('ArrowRight');
    assert.ok(onBeat(await time()) < 0.002 && await time() > 5, 'arrows step by beats');
    const cuts = () => page.locator('.sp-reel > div').evaluateAll(nodes => {
      let at = 0;
      return nodes.map(n => at += parseFloat(n.style.flexGrow));
    });
    await go(3.13);
    await click('Split at playhead');
    assert.ok(onBeat((await cuts())[0]) < 0.002, 'the split lands on a beat');
    await click('Undo');
    const before = await cuts();
    await click('Trim shots to beat');
    assert.ok((await cuts()).every(t => onBeat(t) < 0.002), 'every cut is on a beat: ' + await cuts());
    assert.notDeepEqual(await cuts(), before);
    await click('Undo');
    assert.deepEqual(await cuts(), before, 'trimming to beats is one undo step');

    const talk = [[1, 3], [4.5, 6.5]];
    const voice = wav(8, t => talk.some(([a, b]) => t > a && t < b) ? Math.sin(t * 1400) * (0.5 + 0.3 * Math.sin(t * 30)) : Math.sin(t * 90) * 0.001);
    await choose('Replace soundtrack', { name: 'voice.wav', mimeType: 'audio/wav', buffer: voice });
    await page.getByText('voice.wav').first().waitFor();
    await tab('Captions');
    await page.getByLabel('Script', { exact: true }).fill('This is the first sentence.\nThis is the other sentence.');
    await click('Time script');
    await page.getByText('2 captions placed over 2 stretches of sound. Check each one.').waitFor();
    const timed = await cues();
    [[1, 3], [4.5, 6.5]].forEach(([a, b], i) => {
      near(timed[i].start, a, 0.15, 'speech start');
      near(timed[i].end, b, 0.2, 'speech end');
    });
    await tab('Audio');
    await slider('Offset').fill('2');
    near((await cues())[0].start, timed[0].start + 2, 0.03, 'captions move with the soundtrack');
    await click('Delete soundtrack');
    near((await cues())[0].start, timed[0].start + 2, 0.03, 'captions stay when the soundtrack goes');

    // --- Cadence supplies its own tempo
    await page.goto(base + route + 'cadence');
    const tempo = page.getByLabel('Project tempo');
    await tempo.fill('96');
    await tempo.press('Enter');
    // Splice stays mounted behind Cadence, so look for the status that shows.
    await page.getByText(/^Saved (locally|\d)/).filter({ visible: true }).waitFor();
    await page.goto(base + route + 'splice');
    await tab('Audio');
    await click('Use Cadence mix');
    await page.getByText('96 BPM from Cadence').waitFor();
    assert.deepEqual(errors, []);

    // --- The same hold with a finger on a sideways iPad
    const size = { width: 1180, height: 820 };
    const touch = await browser.newContext({ viewport: size, screen: size, hasTouch: true, isMobile: true });
    try {
      const pad = await touch.newPage();
      await pad.goto(base + route + 'splice');
      await pad.locator('[aria-label="Import video"]:enabled').waitFor();
      const session = await touch.newCDPSession(pad);
      const finger = (type, x) => session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: 260 }] });
      await finger('touchStart', 400);
      await pad.locator('.sp-scrub').waitFor();
      for (let x = 410; x <= 520; x += 10) await finger('touchMove', x);
      const reached = Number(await pad.getByLabel('Playhead', { exact: true }).inputValue());
      assert.ok(reached > 0.2, 'a held finger scrubs: ' + reached);
      await finger('touchEnd');
      await pad.locator('.sp-scrub').waitFor({ state: 'hidden' });
      // Chromium ignores a tap straight after an instant synthetic flick, on any page.
      await pad.waitForTimeout(1500);
      await pad.getByRole('tab', { name: 'Captions', exact: true }).tap();
      await pad.getByRole('button', { name: 'Add caption at playhead', exact: true }).tap();
      const small = await pad.locator('.sp button, .sp select, .sp-inspect textarea').evaluateAll(nodes => nodes
        .map(n => [n.getAttribute('aria-label') ?? n.textContent, n.getBoundingClientRect()])
        .filter(([, box]) => box.width && box.height < 43.5).map(([name, box]) => name + ' ' + box.height));
      assert.deepEqual(small, [], 'touch targets under 44 px');
      assert.deepEqual(await pad.locator('.sp-inspect').evaluateAll(n => n.map(e => e.offsetWidth)), [300]);
    } finally { await touch.close(); }
    console.log('splice captions, frames, beats and clip sound passed');
  } finally {
    await context.close();
  }
}
