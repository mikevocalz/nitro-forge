import { TurboModuleRegistry, type TurboModule } from "react-native";
import type { NativeForgeWindows } from "./native-transport";

// Keeps native-transport.ts free of React Native types for Node tests.
interface ForgeWindowsTurboModule extends TurboModule, NativeForgeWindows {}

/**
 * Look up the ForgeWindows module that the app's native package provider
 * registered.
 *
 * @throws If ForgeWindows is not registered.
 */
export function getForgeWindowsModule(): NativeForgeWindows {
  return TurboModuleRegistry.getEnforcing<ForgeWindowsTurboModule>("ForgeWindows");
}
