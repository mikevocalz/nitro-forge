import { fixturePort } from "./fixture-port";

/** Web and iOS review the dialog against the fixture transport. */
export const penPort = fixturePort;
/** No system Bluetooth settings to open from the fixture. */
export const openBluetoothSettings = (): void => undefined;
