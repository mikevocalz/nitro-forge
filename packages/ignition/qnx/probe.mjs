// Run in the Marathon development app with createNitroHost() from Ignition.
// The caller retains ownership of the host.
export async function probeForgeQnx(host) {
  const passed = [];
  for (const kind of ["quill", "tally", "pitch", "folio", "prism"]) {
    const first = await host.open(kind);
    let bytes;
    let before;
    try {
      before = (await host.apply(first, { op: "describe" })).data;
      bytes = await host.snapshot(first);
      if (!(bytes instanceof Uint8Array) || bytes.length < 4 ||
          String.fromCharCode(...bytes.subarray(0, 4)) !== "NFD1") {
        throw new Error(kind + " returned an invalid snapshot");
      }
    } finally {
      await host.close(first);
    }
    const second = await host.open(kind);
    try {
      await host.restore(second, bytes);
      const after = (await host.apply(second, { op: "describe" })).data;
      if (before === undefined || JSON.stringify(before) !== JSON.stringify(after)) {
        throw new Error(kind + " changed after restore");
      }
      passed.push(kind);
    } finally {
      await host.close(second);
    }
  }
  return passed;
}
