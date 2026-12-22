// assets.cjs prepends the pinned core and English data. The worker owns one
// search session and receives only a single raster at a time, never PDF bytes.
const ready = TesseractCore().then(core => {
  const bytes = Uint8Array.from(atob(englishModel), char => char.charCodeAt(0));
  core.FS.writeFile('/eng.traineddata', bytes);
  const api = new core.TessBaseAPI();
  if (api.Init('/', 'eng', 1) !== 0) throw new Error('English OCR unavailable');
  api.SetPageSegMode(3); // Automatic layout without the optional orientation model.
  return { core, api };
});

self.onmessage = async ({ data: { width, height, pixels } }) => {
  try {
    const { core, api } = await ready;
    const ptr = core._malloc(pixels.byteLength);
    if (!ptr) throw new Error('Insufficient memory for OCR');
    try {
      core.HEAPU8.set(pixels, ptr);
      api.SetImage(ptr, width, height, 4, width * 4);
      self.postMessage(api.GetUTF8Text());
    } finally {
      api.Clear();
      core._free(ptr);
    }
  } catch {
    self.postMessage(null);
  }
};
