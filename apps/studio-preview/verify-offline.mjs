import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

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
      await output.setInputFiles({ name: file.suggestedFilename(), mimeType: 'video/webm', buffer: await readFile(await file.path()) });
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

    // A movie with no audio track is valid media, not a failed audio decode.
    // Keep it silent instead of requiring the user to mute it before export.
    await page.evaluate(async () => {
      const canvas = document.createElement('canvas');
      canvas.width = 320;
      canvas.height = 180;
      const paint = canvas.getContext('2d');
      paint.fillStyle = '#ff00ff';
      paint.fillRect(0, 0, canvas.width, canvas.height);
      const stream = canvas.captureStream(30);
      const recorder = new MediaRecorder(stream, { mimeType: 'video/webm;codecs=vp8' });
      const chunks = [];
      recorder.ondataavailable = event => chunks.push(event.data);
      const stopped = new Promise(resolve => { recorder.onstop = resolve; });
      recorder.start();
      for (let frame = 0; frame < 11; frame++) {
        await new Promise(resolve => setTimeout(resolve, 34));
        paint.fillRect(frame, 0, 1, canvas.height);
      }
      recorder.stop();
      await stopped;
      stream.getTracks().forEach(track => track.stop());
      const source = new File(chunks, 'silent-video.webm', { type: 'video/webm' });
      await new Promise((resolve, reject) => {
        const req = indexedDB.open('nf.splice.reel.v1', 1);
        req.onsuccess = () => {
          const tx = req.result.transaction('projects', 'readwrite');
          const shots = [{ name: 'Silent movie', source, duration: 0.2, start: 0, end: 0.2,
            gain: 1, exposure: 1, saturation: 1, title: '' }];
          tx.objectStore('projects').put({shots, soundtrack: null}, 'current');
          tx.oncomplete = () => { req.result.close(); resolve(); };
          tx.onabort = () => reject(tx.error);
        };
        req.onerror = () => reject(req.error);
      });
    });
    await page.reload();
    await page.getByRole('tab', { name: 'Deliver', exact: true }).click();
    const silentFile = await render();
    const silent = await load(silentFile);
    const silentResult = await silent.evaluate(async input => {
      const video = document.createElement('video');
      video.muted = true;
      const url = URL.createObjectURL(input.files[0]);
      try {
        await new Promise((resolve, reject) => {
          video.onloadeddata = resolve;
          video.onerror = () => reject(video.error);
          video.src = url;
        });
        const bytes = new Uint8Array(await input.files[0].arrayBuffer());
        const text = new TextDecoder('latin1').decode(bytes);
        return { duration: video.duration, hasOpus: text.includes('A_OPUS') };
      } finally { URL.revokeObjectURL(url); }
    });
    assert.ok(silentResult.duration > 0.1);
    assert.equal(silentResult.hasOpus, false);

    // Older drafts can retain a cut beyond the available source media.
    const cut = (name, replace = false) => page.evaluate(({ name, replace }) =>
      new Promise((resolve, reject) => {
        const open = indexedDB.open('nf.splice.reel.v1', 1);
        open.onerror = () => reject(open.error);
        open.onsuccess = () => {
          const db = open.result;
          const tx = db.transaction('projects', name ? 'readwrite' : 'readonly');
          const store = tx.objectStore('projects');
          const current = store.get('current');
          const revision = store.get('revision');
          current.onsuccess = () => {
            if (!name) return;
            const shot = current.result.shots[0];
            const source = replace ? document.querySelector('#offline-output').files[0] : shot.source;
            store.put({ shots: [{ ...shot, name, source, duration: 3, end: 3 }], soundtrack: null }, 'current');
          };
          tx.onabort = () => reject(tx.error);
          tx.oncomplete = () => {
            const shot = current.result.shots[0];
            resolve({ name: shot.name, end: shot.end, bytes: shot.source.size, revision: revision.result });
          };
          db.close();
        };
      }), { name, replace });
    const rejectedDownload = async (action, name) => {
      await page.reload();
      await page.bringToFront();
      await page.getByRole('tab', { name: 'Deliver', exact: true }).click();
      const before = await cut(null);
      assert.equal(before.name, name);
      let downloads = 0;
      const downloaded = () => { downloads++; };
      page.on('download', downloaded);
      try {
        const button = page.getByRole('button', { name: action, exact: true });
        await button.click();
        await page.getByRole('alert').filter({ hasText: `${name} ends before its saved Out point.` }).waitFor();
        assert.equal(await button.isEnabled(), true);
        assert.equal(downloads, 0);
        assert.deepEqual(await cut(null), before);
      } finally { page.off('download', downloaded); }
    };
    await cut('Short sequence cut');
    await rejectedDownload('Render sequence', 'Short sequence cut');
    await load(silentFile);
    await cut('Short offline cut', true);
    await rejectedDownload('Render offline', 'Short offline cut');
  } finally { await context.close(); }
}
