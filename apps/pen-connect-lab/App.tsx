import { create } from "zustand";
import { Button } from "@nyc-tron/ui/components/Button";
import { Card } from "@nyc-tron/ui/components/Card";
import { createPenConnectionController, type PenConnectionState } from "@nitro-forge/pen-connect";
import { PenConnectionDialog } from "@nitro-forge/pen-connect/native";
import { fixtureDevices } from "./src/fixture-port";
import { openBluetoothSettings, penPort } from "./src/pen-port";

/**
 * Review surface for the pen pairing dialog. Android drives the real BLE
 * central; web and iOS use a fixture transport. `?state=` on web picks the
 * controller state to review.
 */
const pen = fixtureDevices[0];
const states: Record<string, PenConnectionState> = {
  idle: { kind: "idle" },
  scanning: { kind: "scanning" },
  found: { kind: "found", devices: fixtureDevices },
  empty: { kind: "found", devices: [] },
  connecting: { kind: "connecting", device: pen },
  linked: { kind: "linked", device: pen, detail: "awaiting-native-input" },
  ready: { kind: "ready", device: pen, evidence: "verified-pen-protocol" },
  permission: { kind: "error", code: "permission", message: "Bluetooth permission was not granted." },
  disabled: { kind: "error", code: "disabled", message: "Bluetooth is switched off or enabling was declined." },
  disconnected: { kind: "error", code: "disconnected", message: "The pen disconnected." },
};

function initialState(): PenConnectionState {
  const key = typeof location === "undefined" ? undefined : new URLSearchParams(location.search).get("state");
  return (key !== null && key !== undefined && states[key]) || { kind: "idle" };
}

const controller = createPenConnectionController(penPort);
controller.state.setState(initialState(), true);

const useDialog = create<{ readonly visible: boolean }>(() => ({ visible: true }));
const setVisible = (visible: boolean) => useDialog.setState({ visible });

export default function App() {
  const visible = useDialog((s) => s.visible);
  return (
    <Card surface="sunken" style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
      {visible ? null : <Button title="Connect your pen" onPress={() => setVisible(true)} />}
      <PenConnectionDialog
        visible={visible}
        controller={controller}
        onClose={() => setVisible(false)}
        onOpenBluetoothSettings={openBluetoothSettings}
      />
    </Card>
  );
}
