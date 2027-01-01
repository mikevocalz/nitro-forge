import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { EngineError } from "@nitro-forge/ignition";
import { CliHost } from "@nitro-forge/ignition/cli";
import { SpliceDocument } from "../src/index";

let host: CliHost;
beforeAll(() => { host = new CliHost(); });
afterAll(async () => { await host.dispose(); });

describe("frame-aligned Splice cuts", () => {
  it("passes the opt-in frame grid through the host and keeps exact cuts available", async () => {
    const fps = 24000 / 1001;
    const doc = await SpliceDocument.open(host, fps);
    try {
      const source = (await doc.addSource(10)).data.source_id;
      const track = (await doc.addTrack("video")).data.track_id;
      const clip = (await doc.addClip({ track, source, in_s: 2, out_s: 10, speed: 2, start_s: 1 })).data.clip_id;
      await doc.splitClip(clip, 3.5, { snapToFrame: true });
      let clips = (await doc.timeline<{ tracks: { clips: { timeline_start_s: number; in_s: number }[] }[] }>()).data.tracks[0]!.clips;
      expect(clips[1]!.timeline_start_s).toBeCloseTo(84 / fps, 9);
      expect(clips[1]!.in_s).toBeCloseTo(2 + (84 / fps - 1) * 2, 9);
      expect(await doc.undo()).toBe(true);
      await doc.splitClip(clip, 3.5);
      clips = (await doc.timeline<{ tracks: { clips: { timeline_start_s: number; in_s: number }[] }[] }>()).data.tracks[0]!.clips;
      expect(clips[1]!.timeline_start_s).toBe(3.5);
      const before = await doc.timeline();
      await expect(doc.handle.apply("splitClip", { id: clip, at_s: 0.9999, snap_to_frame: true })).rejects.toBeInstanceOf(EngineError);
      expect(await doc.timeline()).toEqual(before);
    } finally { await doc.close(); }
  });
});
