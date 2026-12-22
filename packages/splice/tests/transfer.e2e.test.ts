import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { CliHost } from "@nitro-forge/ignition/cli";
import { runExport, runImport, importFormatFor, describeFormat } from "@nitro-forge/ignition/transfer";

let host: CliHost;
beforeAll(() => {
  host = new CliHost();
});
afterAll(async () => {
  await host.dispose();
});

import { SpliceDocument } from "../src/index";
import { DocumentHandle, base64ToBytes } from "@nitro-forge/ignition";
import { spliceMotionPlan, SPLICE_EXPORT_FORMATS } from "../src/transfer";

describe("splice render-plan export (real Rust via nf-cli)", () => {
  it("exports the engine render plan as JSON", async () => {
    const s = await SpliceDocument.open(host);
    const src = (await s.addSource(10, "clip")).data.source_id;
    const tr = (await s.addTrack("video")).data.track_id;
    await s.addClip({ track: tr, source: src, in_s: 0, out_s: 4 });
    const out = await runExport(s.handle, SPLICE_EXPORT_FORMATS, { formatId: "render-plan", filename: "cut" });
    expect(out.filename).toBe("cut.json");
    const body = JSON.parse(new TextDecoder().decode(out.bytes));
    expect(body.format).toBe("nitro-forge.render-plan");
    expect(body.plan.tracks).toHaveLength(1);
    expect(body.version).toBe(1);
    expect(body.overlay).toBeUndefined();
    expect(() => spliceMotionPlan(s.handle)).toThrow(/Motion/);
    const motion = await DocumentHandle.openInitialized(host, "motion", doc => doc.apply("new", {}));
    await motion.apply("addShapeLayer", { name: "Title plate", shape: { kind: "ellipse", x: 4, y: 8, w: 40, h: 30, fill: [106, 155, 247, 255] } });
    const paired = spliceMotionPlan(motion);
    const both = await runExport(s.handle, [paired], { formatId: paired.id, filename: "paired" });
    const project = JSON.parse(new TextDecoder().decode(both.bytes));
    expect(project.version).toBe(2);
    expect(project.plan).toEqual(body.plan);
    expect(project.overlay.start_s).toBe(0);
    const restored = await DocumentHandle.openSnapshot(host, "motion", base64ToBytes(project.overlay.nfd_base64));
    expect((await restored.apply("describe", {})).data).toEqual((await motion.apply("describe", {})).data);
    await restored.close();
    await motion.close();
    await s.close();
  });
});
