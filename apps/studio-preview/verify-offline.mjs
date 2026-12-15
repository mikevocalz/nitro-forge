import assert from 'node:assert/strict';

// Decode the actual download. Fractional cuts should share one 30 fps clock,
// with the source-trimmed Motion layer and delayed audio intact.
export async function verifyOffline(browser, base, route) {
  const context = await browser.newContext({ acceptDownloads: true });
  const page = await context.newPage();
  page.setDefaultTimeout(60000);
  try {
    await page.goto(base);
    await page.evaluate(async () => {
      const wave = new ArrayBuffer(44 + 96000);
      const view = new DataView(wave);
      const tag = (at, str) => [...str].forEach((c, i) => view.setUint8(at + i, c.charCodeAt(0)));
      tag(0, 'RIFF');
      view.setUint32(4, wave.byteLength - 8, true);
      tag(8, 'WAVEfmt ');
      view.setUint32(16, 16, true);
      view.setUint16(20, 1, true);
      view.setUint16(22, 1, true);
      view.setUint32(24, 48000, true);
      view.setUint32(28, 96000, true);
      view.setUint16(32, 2, true);
      view.setUint16(34, 16, true);
      tag(36, 'data');
      view.setUint32(40, 96000, true);
      for (let i = 0; i < 48000; i++) view.setInt16(44 + i * 2, Math.sin(i / 15) * 15000, true);
      const soundtrack = { source: new File([wave], 'tone.wav', { type: 'audio/wav' }), duration: 1,
        offset: 0.3, start: 0.1, end: 0.7, mute: false, gain: 0.75, fade: 0.05 };
      const base = { x: 20, y: 50, scale: 100, opacity: 100, glow: 0, reveal: 100, rotation: 0 };
      const motion = [{ kind: 'Disc', text: '', color: '#00ff00', hidden: false, base,
        easing: { id: 'linear', label: 'Linear', value: { kind: 'linear' } },
        keys: [{at: 1, pose: base}, {at: 1.4, pose: {...base, x: 80}}] }];
      const shot = { name: 'Offline', source: 0, duration: 2, start: 1, end: 1.51, title: '',
        gain: 1, exposure: 1, saturation: 1, motion };
      const shots = [shot, { ...shot, name: 'Cut', source: 2, end: 1.69 }];
      await new Promise((resolve, reject) => {
        const req = indexedDB.open('nf.splice.reel.v1', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('projects');
        req.onsuccess = () => {
          const tx = req.result.transaction('projects', 'readwrite');
          tx.objectStore('projects').put({shots, soundtrack}, 'current');
          tx.oncomplete = () => { req.result.close(); resolve(); };
          tx.onabort = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });
    await page.goto(base + route + 'splice');
    await page.reload();
    await page.getByRole('tab', { name: 'Deliver', exact: true }).click();
    const render = async () => (await Promise.all([
      page.waitForEvent('download'),
      page.getByRole('button', { name: 'Render offline' }).click(),
    ]))[0];
    const file = await render();
    assert.equal(file.suggestedFilename(), 'Splice.webm');
    const load = async file => {
      await page.evaluate(() => {
        const input = document.createElement('input');
        input.type = 'file';
        input.id = 'offline-output';
        input.hidden = true;
        document.body.append(input);
      });
      const output = page.locator('#offline-output');
      await output.setInputFiles(await file.path());
      return output;
    };
    const inspect = async output => output.evaluate(async input => {
      const file = input.files[0];
      const mix = await new OfflineAudioContext(2, 1, 48000).decodeAudioData(await file.arrayBuffer());
      const peak = i => Math.max(...mix.getChannelData(0).slice(i, i + 2400));
      const video = document.createElement('video');
      video.muted = true;
      video.src = URL.createObjectURL(file);
      const ctx = document.createElement('canvas').getContext('2d');
      const green = async (time, x) => {
        await new Promise((resolve, reject) => {
          video.onseeked = resolve;
          video.onerror = () => reject(video.error);
          video.currentTime = time;
        });
        ctx.drawImage(video, x, 360, 1, 1, 0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        // Missing WebM Colour turns saturated green into 215 then 182 on re-import.
        return g > 240 && r < 20 && b < 20;
      };
      try {
        await new Promise((resolve, reject) => {
          video.onloadeddata = resolve;
          video.onerror = () => reject(video.error);
        });
        return { width: video.videoWidth, height: video.videoHeight, duration: video.duration,
          music: [peak(5000), peak(26000), peak(48000)],
          frames: [await green(0.01, 256), await green(0.45, 1024), await green(0.54, 256), await green(1.1, 1024)] };
      } finally { URL.revokeObjectURL(video.src); }
    });
    const output = await load(file);
    const result = await inspect(output);
    assert.deepEqual([result.width, result.height], [1280, 720]);
    assert.ok(Math.abs(result.duration - 1.2) < 0.002);
    assert.ok(result.music[0] < 0.01 && result.music[1] > 0.15 && result.music[2] < 0.01);
    assert.deepEqual(result.frames, [true, true, true, true]);

    // Render that WebM again as a real source. No soundtrack or graphics
    // are added on this pass. Both must survive decode, seeking and gain.
    await output.evaluate(input => new Promise((resolve, reject) => {
      const req = indexedDB.open('nf.splice.reel.v1', 1);
      req.onsuccess = () => {
        const tx = req.result.transaction('projects', 'readwrite');
        const shots = [{ name: 'Second pass', source: input.files[0], duration: 1.2,
          start: 0, end: 1.2, gain: 0.5, exposure: 1, saturation: 1, title: '' }];
        tx.objectStore('projects').put({shots, soundtrack: null}, 'current');
        tx.oncomplete = () => { req.result.close(); resolve(); };
        tx.onabort = () => reject(tx.error);
      };
      req.onerror = () => reject(req.error);
    }));
    await page.reload();
    await page.getByRole('tab', { name: 'Deliver', exact: true }).click();
    const again = await inspect(await load(await render()));
    assert.deepEqual(again.frames, result.frames);
    assert.ok(Math.abs(again.music[1] / result.music[1] - 0.5) < 0.1);
  } finally { await context.close(); }
}
