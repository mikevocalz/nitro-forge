import { Android, type HybridObject } from "nitro-core";
import type { BleDevice } from "./BleDevice";
export * from "#nitro/ForgeBluetooth";

/**
 * Android BLE GATT central. It links to a peripheral and nothing more: no
 * Logitech Muse services, pressure or 6DoF protocol is assumed. The host app
 * requests the Bluetooth runtime permissions before calling any method.
 */
@Android({ language: "kotlin", implementation: { className: "HybridForgeBluetooth", package: ["ble"] } })
export declare class ForgeBluetooth extends HybridObject {
  /** True on Android 8+ devices that report the BLE hardware feature. */
  static readonly isAvailable: boolean;
  /** Creates an idle central: not scanning, no link. */
  constructor();
  /** Whether the Bluetooth radio is on. Throws without BLUETOOTH_CONNECT. */
  isEnabled(): boolean;
  /** Opens system Bluetooth Settings. Does not report whether the user turned the radio on. */
  openBluetoothSettings(): void;
  /** Starts a low-latency scan that stops itself after 30 seconds. Clears the previous results. */
  startScan(): void;
  /** Stops the running scan, if any. Keeps its results. */
  stopScan(): void;
  /** Named devices from the latest scan, strongest signal first, at most 50. */
  getDevices(): BleDevice[];
  /** The scanner's failure message for the latest scan, or `undefined` if it has not failed. */
  getScanError(): string | undefined;
  /**
   * Opens a GATT link to a device from the latest scan. Resolves `true` once
   * Android reports STATE_CONNECTED; rejects on failure, on a 15 second
   * timeout, or when a newer `connect` or `disconnect` supersedes it.
   */
  connect(deviceId: string): Promise<boolean>;
  /** Stops scanning, cancels a pending connect and closes the GATT link. */
  disconnect(): void;
  /** Whether a GATT link is currently up. */
  isConnected(): boolean;
}
