import { useStore } from "zustand";
import type { ReactElement, ReactNode } from "react";
import { DevicePairingDialog } from "@nitro-forge/editor-controls/devices/DevicePairingDialog";
import type { PenConnectionController } from "./controller";
import { penArtPhase, toPairingState, type PenConnectionArtPhase } from "./pairing-state";
import type { PenConnectMode } from "./types";

const intros: Record<PenConnectMode, string> = {
  "bluetooth-le": "Search asks for Bluetooth access first, then lists nearby devices.",
  "system-spatial": "Your pen pairs in system Bluetooth settings. This window confirms it once the app sees the pen move.",
};

/**
 * Props for {@linkcode PenConnectionDialog}. The dialog UI is editor-controls'
 * `DevicePairingDialog`; this component only binds it to a
 * {@linkcode PenConnectionController}.
 */
export interface PenConnectionDialogProps {
  readonly visible: boolean;
  readonly controller: PenConnectionController;
  /** Called when the dialog closes or finishes. Closing a linked pen does not disconnect it. */
  readonly onClose: () => void;
  /** @default "Connect your pen" */
  readonly title?: string;
  /** Opens system Bluetooth settings; offered for permission and radio-off errors. */
  readonly onOpenBluetoothSettings?: () => void;
  /**
   * Status art, e.g. the compiled Rive artboards. `connected` plays only for a
   * verified pen; an unverified Bluetooth link gets `linked`.
   */
  readonly renderAnimation?: (phase: PenConnectionArtPhase) => ReactNode;
}

/**
 * Pen pairing dialog. "Stop searching" and "Cancel" stop the controller and
 * keep the dialog open. Closing before a link exists also cancels; closing a
 * linked or verified pen only closes the window.
 */
export function PenConnectionDialog({
  visible, controller, onClose, title = "Connect your pen", onOpenBluetoothSettings, renderAnimation,
}: PenConnectionDialogProps): ReactElement {
  const state = useStore(controller.state, (s) => s);
  const isLinked = state.kind === "linked" || state.kind === "ready";
  const close = () => {
    if (!isLinked) void controller.cancel();
    onClose();
  };
  return (
    <DevicePairingDialog
      visible={visible}
      state={toPairingState(state)}
      title={title}
      deviceNoun="pen"
      intro={intros[controller.mode]}
      onScan={() => void (state.kind === "found" ? controller.rescan() : controller.begin())}
      onSelect={(id) => void controller.connect(id)}
      onStopSearch={() => void controller.cancel()}
      onClose={close}
      onRetry={() => void controller.begin()}
      onDone={onClose}
      {...(onOpenBluetoothSettings ? { onOpenSettings: onOpenBluetoothSettings } : {})}
      {...(renderAnimation ? { renderStatusArt: () => renderAnimation(penArtPhase(state)) } : {})}
    />
  );
}
