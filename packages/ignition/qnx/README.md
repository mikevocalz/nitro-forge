# Marathon on QNX 8 ARM64

Experimental integration for Quill, Tally, Pitch, Folio and Prism. The platform baseline comes from [React Native QNX](https://github.com/mikevocalz/react-native-qnx). No device result is implied by matching pins.

| Foundation | Status |
| --- | --- |
| React Native Fabric on QNX | ✅ Implemented |
| Hermes and Yoga | ✅ Implemented |
| Qt Quick rendering | ✅ Implemented |
| Nitro Modules on Pi 400 | ✅ Earlier nightly tested (105) |
| Matching Nitro v1 dependency pins | ✅ Confirmed (nightly 145) |
| Shared Rust document engines | ✅ Implemented |
| Ignition native bridge | 🟡 Existing C++ and generated bindings, QNX integration unfinished |
| Forge Rust cross-compilation for QNX | ⚪ Unverified |
| Forge integration with Marathon | ⚪ Unverified |
| Full editor rendering on QNX | ⚪ Unverified |

## QNX dependency check

Run `bash packages/ignition/qnx/build.sh --check-ports` with Rust 1.101.0 and Git access before loading the SDP. Folio needs both getrandom versions. Quill and Tally also need 0.4.3 via zip. The two QNX revisions are scoped to this command. The build uses the same locked resolution and builds std from source.

When refreshing the workspace lock, start the adjacent QNX Cargo.lock from the new root lock, run the same cargo tree command without --locked using the two configs in build.sh, and review the diff. Only the two getrandom sources and checksums should differ. Recheck both locked graphs before committing.

## Build and test

1. Source the QNX SDP 8 environment. Install the pinned compiler with `rustup toolchain install 1.101.0 --profile minimal --component rust-src` and check the [Rust target documentation](https://doc.rust-lang.org/rustc/platform-support/nto-qnx.html). From the repository root run `bash packages/ignition/qnx/build.sh`. Only the five engine features are requested.
2. Copy the resulting forge-smoke to the board and run it. Require five PASS lines and exit zero. It exercises C++ and Rust independently of JS. It uses fresh documents and compares serialized describe output, so investigate ordering differences before diagnosing corruption.
3. From the QNX host CMake project, include ForgeQnx.cmake and call `forge_link_qnx(my_app my_nitro_target "${archive}")` with the absolute archive path and actual targets. The host supplies Nitro v1, JSI and React Native. Regenerate bindings if pins change and verify the reused descriptor files remain free of JNI dependencies.
4. In the application startup translation unit include `<NitroForgeV1/private/NitroForgeV1OnLoad.hpp>`. After Nitro initialization and before loading the JS bundle call `margelo::nitro::nitroforge::ignitionv1::registerAllNatives();` once per process. Do not also autolink a second copy.
5. Resolve the React Native entry of Ignition in Metro. Run this in a development build from a module beside probe.mjs.

```js
import { createNitroHost } from "@nitro-forge/ignition";
import { probeForgeQnx } from "./probe.mjs";

export async function checkMarathonBridge() {
  const host = createNitroHost();
  try {
    return await probeForgeQnx(host);
  } finally {
    await host.dispose();
  }
}
```

Run `node --test packages/ignition/qnx/probe.node.mjs packages/ignition/qnx/build.node.mjs` for host fixture tests only.

## Device acceptance still required

Record the Forge, runtime and shell commits, SDK, board, Nitro pin, logs, peak RSS and frame timings. Start with Pi 400 and repeat on Pi 5. Preserve existing platform acceptance records.

- Register five launchers in the QNX shell. Restrict each process to authorized documents and its private recovery directory. Check file associations, denied access, atomic save, autosave and crash recovery.
- Open a DOCX in Quill, edit, undo, redo, save and reopen after process restart. Repeat with a Tally formula, a Pitch slide edit, a Folio annotation and a Prism layer/brush stroke. Compare exported files separately from NFD1 checkpoints.
- Verify NYC Tron UI, Qt rendering, clipboard, focus, keyboard, pointer and stylus. Test Prism zoom, compositing and memory pressure. Check low-memory recovery and repeated open/close cycles.
- Track audio and video services separately before expanding to Cadence, Splice and Motion.
