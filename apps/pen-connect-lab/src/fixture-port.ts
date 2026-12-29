import type { BlePenPort } from "@nitro-forge/pen-connect";

/** Devices the fixture transport reports. No radio is involved. */
export const fixtureDevices = [
  { id: "C4:7F:51:02:9A:10", name: "Logitech Muse", rssi: -52 },
  { id: "E8:2A:EA:11:04:7B", name: "Pixel Buds Pro", rssi: -71 },
  { id: "F0:99:B6:3C:22:01", name: "Desk speaker", rssi: -84 },
] as const;

/** Fixture transport: no Bluetooth radio, permission prompt or pen protocol runs. */
export const fixturePort: BlePenPort = {
  mode: "bluetooth-le",
  requestAccess: async () => true,
  ensureEnabled: async () => true,
  scan: async () => fixtureDevices,
  cancelScan: () => undefined,
  connect: async () => ({ disconnect: async () => undefined }),
};
