import { getForgeBluetooth } from "@nitro-forge/bluetooth-v1";
import { createAndroidBlePenPort } from "@nitro-forge/pen-connect/native";
import { fixturePort } from "./fixture-port";

// Android uses the real Nitro BLE central, so the permission prompt, scan and
// GATT link run against the radio. Devices without BLE get the fixture.
const native = getForgeBluetooth();

export const penPort = native ? createAndroidBlePenPort(native) : fixturePort;
export const openBluetoothSettings = (): void => native?.openBluetoothSettings();
