import type { EngineHost } from "@nitro-forge/ignition";
import { getForgeWindowsModule } from "./forge-windows-module";
import { WindowsHost } from "./windows-host";

/**
 * Create a Windows transport for the existing Ignition {@link EngineHost} API.
 * The application's native package provider must register ForgeWindows first.
 * Dispose the returned host when its documents are no longer needed.
 *
 * @throws If the ForgeWindows native module is not registered.
 * @see EngineHost.dispose
 */
export function createWindowsHost(): EngineHost {
  return new WindowsHost(getForgeWindowsModule());
}
