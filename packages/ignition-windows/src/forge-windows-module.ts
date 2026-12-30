import type { NativeForgeWindows } from "./native-transport";

/**
 * Look up the registered ForgeWindows native module.
 *
 * Metro resolves `forge-windows-module.windows.ts` for the React Native
 * Windows platform. Every other platform and plain Node get this file, where
 * the module cannot exist.
 *
 * @throws Always outside a React Native Windows app.
 */
export function getForgeWindowsModule(): NativeForgeWindows {
  throw new Error(
    "ForgeWindows is available only in a React Native Windows app whose package provider calls nitroforge::windows::RegisterForgeWindows. " +
      "Use @nitro-forge/ignition's Nitro or CLI host on other platforms.",
  );
}
