import { NitroModules } from "react-native-nitro-modules";
import { ForgeBluetooth } from "./specs/ForgeBluetooth.nitro";

/**
 * Returns an instance of the native BLE central, or `undefined` when this
 * build does not link it (iOS, web, a host without the Android package) or the
 * device has no BLE hardware.
 */
export function getForgeBluetooth(): ForgeBluetooth | undefined {
  if (!NitroModules.hasHybridClass("forgebluetooth.ForgeBluetooth")) return undefined;
  if (!ForgeBluetooth.isAvailable) return undefined;
  return new ForgeBluetooth();
}
