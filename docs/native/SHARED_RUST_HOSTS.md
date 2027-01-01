# Shared Rust engine hosts: Windows and QNX

## Scope and base

This slice exposes the existing Ignition engine library to additional native
hosts. It was first developed on draft PR #57, stacked on PR #10. PR #10's native
stack (`nf_v1.h`, the session registry, `ForgeRustSession`, the serial queue)
reached `master` separately, so this port reuses the copies in
`packages/ignition/cpp` and `rust/nf-sys` instead of the lab package #57 used.

The source path is:

`host adapter → ForgeRustSession → nf_v1_* C ABI → existing Rust engine`

QNX reuses the header-only `NitroForgeV1/SerialQueue.hpp` at the asynchronous
host boundary. Windows uses one owned FIFO worker for all document operations.
Rust keeps its existing per-document locks, error boundaries, undo journal and
NFD1 snapshot format. The shared CMake package compiles
`packages/ignition/cpp/ForgeRustSession.cpp` directly; it does not copy or move
the mobile implementation.

This is reuse of Forge's current Rust engines. It does not assert that every
ArtCraft subsystem, media backend, native view or Expo module is already portable.
Native UI, GPU surfaces, file pickers, playback devices and other OS services
still belong to their platform hosts. The Windows renderer and the QNX
Fabric/Hermes/Qt host remain separate from the document engine.

## Owned changes

| Area | Files | Responsibility |
| --- | --- | --- |
| Shared native build | `packages/ignition-native/` | Consume an explicitly built target archive; export `forge_rust_session` and the header-only `forge_serial_queue` |
| Native acceptance probe | `tooling/native/shared_engine_roundtrip.cpp` | Tally edit, formula recomputation, undo/redo, XLSX export/import through `applyBinary`, binary save and reopen in another process |
| Symbol gate | `tooling/native/nf_v1_symbols.txt`, `tooling/native/verify_nf_v1_host_link.py` | Verify the shared ABI in the Rust archive and linked executable; check Windows machine type and release CRT |
| CI | `.github/workflows/shared-rust-native-hosts.yml` | Linux x64, Windows MSVC x64/ARM64, worker/codec tests, TypeScript contract, and cross-target document interchange |
| Windows integration | `packages/ignition-windows/`, `WINDOWS_RUST_HOST.md` | RNW host boundary and integration instructions |
| QNX integration | [react-native-qnx PR #42](https://github.com/mikevocalz/react-native-qnx/pull/42) | Opt-in native owner and Linux host fixture; actual QNX build remains gated |

## Engineering skills applied

The required sequence was read from
[`margelo/react-native-skills` at `1e9e17be6f41c838db472d6a4b943fc26355a3be`](https://github.com/margelo/react-native-skills/tree/1e9e17be6f41c838db472d6a4b943fc26355a3be).

| Skill | Decision in this slice |
| --- | --- |
| `api-design` | Preserve the existing document contract, explicit readiness/disposal and observable errors; no platform-only engine API |
| `build-nitro-modules` | Reuse the real native implementation and generated contract where supported; do not claim upstream Nitro or Expo support for an unimplemented target |
| `cpp` | Reuse RAII ownership and FIFO queue; require an explicit target library; keep build logic separate from engine logic |
| `build-nitro-modules/references/repo-structure-and-workflow.md` | Isolated branch/draft PR, package-scoped build, executable evidence and CI; existing repository naming/tooling retained |

No new HybridObject or mobile scaffold is needed for the shared build target.
The existing v1 bridge keeps master's Nitro pin
(`1.0.0-nightly.145.g8bde43445887`). No npm dependency upgrade or
generated-file edit is part of the shared native build.

## Acceptance evidence

### Port onto master (2026-12-23)

Local machine: macOS arm64, Rust/Cargo 1.99.1, Apple clang 21.0.0, CMake 4.4.5.

- `cargo test --workspace --locked`: 1483 passed, 0 failed. The port changes no
  Rust source.
- `packages/ignition-native` in Release with `NF_BUILD_TESTS=ON`: 3/3 CTest
  cases pass (Tally write, reopen in a new process, serial queue). Test targets
  compile with `-UNDEBUG`, so `assert()` in `serial_queue_test.cpp` stays live.
- `verify_nf_v1_host_link.py` (nm path): the archive and the linked executable
  define all 10 symbols in `nf_v1_symbols.txt`.
- `packages/ignition-windows` worker on the host compiler: `windows_worker_real_rust`
  passes. The Crypt32 codec test builds only on Windows.
- `@nitro-forge/ignition-windows`: typecheck passes, 10/10 vitest cases pass.

The Windows MSVC x64/ARM64 and cross-target interchange results for the port
come from this branch's `Shared Rust native hosts` workflow run.

### Earlier evidence from the #57 branch

These runs predate the port and used the lab copy of the session wrapper.

- [CI run 42121532215](https://github.com/mikevocalz/nitro-forge/actions/runs/42121532215)
  at `88ef06e2a5d0977d3de643fbaf368f32dbcacdb6`: Linux x64, Windows x64 and
  Windows ARM64 native jobs plus all three document interchange jobs passed.
- [CI run 42123987667](https://github.com/mikevocalz/nitro-forge/actions/runs/42123987667)
  at `45039126`: all seven jobs passed, including the TypeScript contract and
  Windows x64/ARM64 worker and codec.
- [CI run 42119257282](https://github.com/mikevocalz/nitro-forge/actions/runs/42119257282):
  a Windows-created NFD1 file reopened with the Linux reader. Windows and Linux
  produced identical 145-byte files with SHA-256
  `4b3521173c19799e3636d4ef2e12afcad0f9eccb34ba21a23ab8eef8dd312304`.

The inherited serial queue does not guarantee recovery when a scheduler fails
concurrently with another submission, or when a throwing task is followed by a
scheduling failure. Adapters must own a live executor and catch task failures.

## QNX Rust dependency compatibility

The installed Rust 1.99.1 target list includes `aarch64-unknown-qnx` and
`x86_64-pc-qnx`. Running `rustc --print cfg --target aarch64-unknown-qnx`
reports `target_os="qnx"`. This query does not require QNX standard libraries
or an SDP and is not a cross-compilation result.

On master's lockfile `nf-sys` reaches two `getrandom` versions through Folio:
`folio-engine → rand 0.9.5 → rand_core 0.9.5 → getrandom 0.3.4` and
`folio-engine → lopdf 0.47.0 → getrandom 0.4.3` (`cargo tree -i`). Both
select their QNX backend, errno helper and libc dependency only for
`target_os="nto"`, not `target_os="qnx"`.

This is a source-level compatibility blocker for that newer target and the
current full-engine lockfile, in addition to the unavailable SDP/target standard
library. It needs a reviewed compatible toolchain/dependency selection and an
actual QNX build. No crate patch, unsafe random fallback or forced target cfg is
introduced here. Sources inspected: the locked crate's
[`backends.rs`](https://github.com/rust-random/getrandom/blob/v0.3.4/src/backends.rs),
[`util_libc.rs`](https://github.com/rust-random/getrandom/blob/v0.3.4/src/util_libc.rs)
and [`Cargo.toml`](https://github.com/rust-random/getrandom/blob/v0.3.4/Cargo.toml),
getrandom 0.4.3's [`backends.rs`](https://github.com/rust-random/getrandom/blob/v0.4.3/src/backends.rs),
plus the installed compiler's target configuration and Cargo dependency tree.

## Target gates still required

1. Build the RNW integration inside a supported Windows application and exercise
   JS calls, reload/teardown, disposal, file handling and rendering there.
2. Resolve the QNX target/dependency mismatch above, build `nf-sys` with the exact
   QNX Rust/SDP toolchain, and link the QNX adapter.
   Run the same native writer/reader on the target, then exercise the existing
   React Native QNX runtime and lifecycle.
3. Extend the verified Windows-to-Linux document transfer to the QNX target.
4. Measure latency, memory and UI responsiveness on actual hardware before making
   performance claims or turning the optional QNX integration on by default.

No QNX compiler or device is available locally. Passing the desktop host tests
does not clear either QNX or RNW runtime gates. This slice adds no third-party
engine dependency and changes no engine serialization or external data service.
Rollback consists of removing the optional host integration; the prerequisite
mobile bridge and existing engines remain independent.
