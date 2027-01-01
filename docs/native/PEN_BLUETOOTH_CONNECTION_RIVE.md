# Forge Pen Bluetooth + Rive connection experience

Status: DRAFT. Android BLE GATT source, Nitro nightly 145 codegen and the dialog are in CI (TypeScript, Vitest, web export, Android `assembleDebug`). Physical hardware and Rive CLI animation playback are NOT VERIFIED; see the device checks below.

## Decisions and source of truth

The existing Muse/Viro Vision Pro bridge (Forge PR #15) remains the ONLY Logitech Muse input source on visionOS. Logitech Muse pairing is system-owned: hold Muse top and primary buttons for 3 seconds, then open Apple Vision Pro Settings > Bluetooth and pair. A Viro native spatial-stylus tracking event is required before Forge reports READY.

On Android, the new first-party Nitro v1 BLE package requests user permission through React Native PermissionsAndroid, discovers nearby actual BLE devices and connects only to a selected scanned device. Kotlin uses Android BluetoothLeScanner and BluetoothGattCallback. GATT connected means only a Bluetooth link, NOT a Muse pressure/6DoF protocol. Muse on Quest/PICO/Android XR is NOT implemented or verified.

Munum/munim-bluetooth 0.10.2 and react-native-ble-nitro are useful upstream API references, but use Nitro 0.x. Do not co-install these runtimes into the Nitro v1 app. Forge owns this narrowly scoped v1 transport instead.

## Four stages of the UI

1. Native Connect pen dialog describes what the app needs.
2. Explicit Connect button triggers the OS Bluetooth permission popup, then scans and displays real discovered devices.
3. User selects a device; the app shows Bluetooth linked, awaiting native pen input only after actual GATT connection callback.
4. Only a trusted native Vision Pro spatial tracking sample or a separately verified vendor protocol can transition to READY, showing a green confirmation, optional Rive artboard and Start drawing.

There is no invented headset compatibility, fake spinner-to-success timeout, auto-connect, invented UUID, or unconsented device scan. Permission denial, disabled Bluetooth, errors, disconnects, stale scans and cancellation all remain explicit.

## Dialog: editor-controls DevicePairingDialog

`PenConnectionDialog` renders `@nitro-forge/editor-controls/devices/DevicePairingDialog`,
the same pairing dialog the rest of Forge uses. The controller stays in
`packages/pen-connect`; `src/pairing-state.ts` maps its states onto the
dialog's `PairingState`:

| Controller | Dialog | Why |
| --- | --- | --- |
| idle, explaining-permission | idle | The intro says how this platform connects (`controller.mode`). |
| requesting-permission, scanning | scanning | No waiting-for-permission state; the scan follows the grant. |
| found | found | `rssi` becomes `signalDbm` only when finite (`signalLabel` throws on NaN). |
| connecting | connecting | |
| linked | awaiting-input | Linked, waiting for pen input. Never reads as connected. |
| system-pairing | system-pairing | Shows the visionOS pairing steps; no spinner. |
| ready | connected | The only success state. |
| error permission / disabled / connection | permission-denied / radio-off / connection-failed | The dialog's own guidance copy. |
| error disconnected | connection-failed + controller message | |
| error scan / unsupported | unknown + controller message | |

"Stop searching" and "Cancel" call `controller.cancel()` and leave the dialog
open. Closing before a link exists cancels and closes. Closing a linked or
verified pen only closes the window; it does not disconnect.

`apps/pen-connect-lab` renders every state on web with a fixture transport for
review (`?state=found`, `?state=linked`, ...). On Android the lab drives the real
`@nitro-forge/bluetooth-v1` central, so the permission prompt, scan and GATT link
run against the radio.

## Rive CLI design

Source: assets/pen-connection/rive.yaml and scene.rml. Artboards: Searching, Pairing, Linked, Connected, Error. The PenConnectionDialog renderAnimation slot lets the app use its existing compatible Rive-native panels. The green Connected artboard is reserved for verified READY; an unverified GATT link shows amber Linked.

To verify and build with the official Rive CLI once installed:

    cd assets
    rive pen-connection --verify
    rive pen-connection

Rive CLI source and tests were authored, but CLI execution, binary .riv compilation, published asset, real-device view rendering and reduced-motion playback were NOT RUN. Without `renderAnimation`, the dialog shows a spinner while busy and no art otherwise. Do not install a second Nitro 0.x Rive runtime in an app built against Nitro v1.

## Consumer wiring

- Vision Pro: createPenConnectionController(visionOSMusePort) and forward real Viro subscribeSpatialStylus input to verifyNativeInput({tracked:true,evidence:"visionos-spatial-stream"}).
- Android: `const native = getForgeBluetooth()` (from `@nitro-forge/bluetooth-v1`; `undefined` without BLE hardware or the linked package), then `createPenConnectionController(createAndroidBlePenPort(native))`. `apps/pen-connect-lab/src/pen-port.android.ts` is the reference wiring.
- The pen controller never owns QuickDraw edits. Feed real strokes through the existing BoardInputRouter; only one Muse subscription per board.

## Review roster

- [x] Controller with explicit connected vs ready states and cancellation.
- [x] Accessible native React Native modal, OS permission route, device list and error states.
- [x] First-party Android Nitro v1 BLE scanner/GATT connection source and teardown.
- [x] Rive CLI RML animation scene source.
- [x] TypeScript, Vitest, Nitro v1 codegen freshness and Android Gradle native build in CI.
- [ ] Actual Android Bluetooth permission dialog, denial, reconnect and connect timeout on a device.
- [ ] Muse on Vision Pro headset connected and tracking verified.
- [ ] Rive CLI --verify, compiled asset and Rive playback on actual devices.
- [ ] Generic BLE pen service discovery, pressure protocol and haptics, if supported.
- [ ] Quest/PICO Muse direct transport AND 6DoF tracking before compatibility claim.

## Skill roster

Margelo pinned API design, build-nitro-modules, Swift, Kotlin, C++; Expo overview; Callstack RN performance; No AI Slop. Exact pinned roots match Forge PRs #8-#10:
https://github.com/margelo/react-native-skills/tree/main/skills
https://github.com/expo/skills
https://github.com/callstackincubator/agent-skills
https://github.com/petergyang/no-ai-slop

References:
https://support.apple.com/guide/apple-vision-pro/connect-spatial-accessories-tan7a3f2c9d3/visionos
https://rive.app/docs/cli/getting-started
https://github.com/munimtechnologies/munim-bluetooth
