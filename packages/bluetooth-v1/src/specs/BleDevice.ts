/**
 * A named BLE peripheral seen by the most recent scan. Returned by
 * {@linkcode ForgeBluetooth.getDevices}; pass `id` to
 * {@linkcode ForgeBluetooth.connect}.
 */
export interface BleDevice {
  /** Android Bluetooth address. Valid only for the scan that reported it. */
  readonly id: string;
  /** Cached remote name, or the advertised local name when none is cached. */
  readonly name: string;
  /** Received signal strength in dBm from the latest advertisement. */
  readonly rssi: number;
}
