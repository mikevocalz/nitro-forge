import assert from "node:assert/strict";
import test from "node:test";
import { probeForgeQnx } from "./probe.mjs";

function fixture() {
  const live = new Map();
  let next = 0;
  return {
    live,
    async open(kind) { live.set(++next, kind); return next; },
    async apply(id) { return { data: { kind: live.get(id) } }; },
    async snapshot() { return Uint8Array.of(78, 70, 68, 49, 0); },
    async restore(id, bytes) { assert.ok(live.has(id)); assert.equal(bytes.length, 5); },
    async close(id) { return live.delete(id); },
  };
}

test("reopens all five engines and releases documents", async () => {
  const host = fixture();
  assert.deepEqual(await probeForgeQnx(host), ["quill", "tally", "pitch", "folio", "prism"]);
  assert.equal(host.live.size, 0);
});

for (const method of ["snapshot", "restore"]) {
  test("closes document on " + method + " failure", async () => {
    const host = fixture();
    host[method] = async () => { throw new Error(method); };
    await assert.rejects(probeForgeQnx(host), new RegExp(method));
    assert.equal(host.live.size, 0);
  });
}
