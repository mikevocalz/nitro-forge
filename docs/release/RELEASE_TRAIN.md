# NitroForge SDK release train: GitHub Release tarballs and npm dependency freshness

**Status:** specification plus scripts; no release tarballs, ABI binaries or platform-specific editor renderers have been published from this PR. Existing Ignition Rust/`nf-cli` test evidence is recorded separately in `docs/ROSTER.md`.

## Invariants
- **Distribution is GitHub Release tarballs only**, the same model as NYC-Tron UI `v0.1.0-alpha.1`: each release attaches one `pnpm pack` tarball per package (built and verified by `pnpm run check:packages`) plus `SHA256SUMS`. Forge never publishes to npm. In this document npm is read-only: the registry is where third-party dependency freshness is checked.
- NitroForge owns a **standalone SDK repo**, public API and release train. Moyo, NYC-MON, DVNT, Pa'Casa, Harlem Might and outside consumers install pinned release tarballs by URL and verify them against `SHA256SUMS`. No consumer source copies.
- The seven `@nitro-forge/{prism,cadence,splice,folio,pitch,tally,quill}` engine packages and `@nitro-forge/ignition` remain headless. A future `@nitro-forge/renderer-skia`, `native-ui`, `adaptive-layout`, `editor-ui` are independently installable optional dependencies. A headless consumer does not pay for Skia, Expo or bundled editors.
- Native renderer requires **`react-native-skia` v3 Graphite**, `react-native-webgpu` compatible matching Dawn; never `@shopify/react-native-skia` v2. Keep Expo SDK and RN versions as an admitted, tested family.
- “Latest npm” has two meanings: `npm dist-tag latest` (available) and **latest admitted compatible** with Expo/RN/Nitro/Dawn (safe to install). Check both; a new registry tag is not a blank check to break a working app.

## Present scope

| Package/class | Current repo state | Release-ready? | Main blocker |
| --- | --- | --- | --- |
| `@nitro-forge/ignition` | TypeScript host + HybridObject spec | NO | Nitrogen/native bridge, tarball content/exports |
| Seven typed Rust engine APIs | Existing Rust/`nf-cli` tests recorded | NO | published artifacts/native/iOS/Android/web WASM |
| Expo sample | SDK54 originally on master; PR #1 targets SDK58/Skia3 | NO | regenerate lock, native linkage, iOS/Android/Web runtime |
| `@nitro-forge/renderer-skia` | planned | NO | Skia3 implementation/device proof |
| `@nitro-forge/native-ui` / adaptive layout | planned | NO | extracted shared Moyo/Expo UI and styling |
| `@nitro-forge/editor-ui` | planned design | NO | dock/inspector/editor work across platforms |
| ArtCraft adapters | observed candidate sources only | NO | license, source-admission, commands/native/WASM tests |

## Actual scripts in this PR
- `tooling/release/audit.mjs --offline`: list every package app/workspace manifest and version-auditable dependencies without network.
- `tooling/release/audit.mjs --registry`: compare direct package declarations against live npm **latest** tags, write a human review report. No npm dependency is installed, changed or auto-updated.
- `tooling/release/audit.test.mjs`: four Node built-in tests for spec parsing, latest comparison, numeric semver order and workspace distinction.
- `tooling/release/check-package-boundaries.mjs`: fail closed if headless engine production dependencies import Expo, Skia, React or Moyo packages; requires original engine names and ignition contracts. Reject old Shopify Skia dependency and non-v3 when a renderer package declares Skia.
- `pnpm run check:packages` (`tooling/release/pack-packages.mjs`): builds `lib/` (with the workspace packages each one depends on), typechecks and `pnpm pack`s `@nitro-forge/ignition` and the seven engines into `dist/release/`, writes `SHA256SUMS`, and checks each tarball: members match `files`, every `main`/`types`/`exports`/`imports` target is present and typed, no `workspace:` specifier is left, internal `@nitro-forge/*` dependencies are the release tarball URLs of the packed versions (it packs through `pack-tarballs.mjs`, below), and every relative, `#` and bare import resolves inside the tarball or to a declared dependency. It also runs the boundary check before the build and again after it, when the built `lib/` entries are covered too. `photo`, `motion`, `design`, `draft`, `scene` and `telemetry` are public in the workspace but deferred from the release set; any other new non-private package fails the check until it is classified. `tooling/release/package-verify.test.mjs` covers the verifier.
- The Ignition tarball does not yet carry the Rust static libraries that `android/CMakeLists.txt` and the config plugin expect under `native/`. Producing them needs the Apple and Android Rust builds, which `check:packages` does not run, so native builds from these tarballs are not verified.
- `tooling/release/consumer-smoke.mjs --app <dir outside the checkout>`: creates an Expo SDK 59 app (`ios.useCocoaPods: false` for SwiftPM), installs the tarballs by file path with pnpm overrides, adds the `@nitro-forge/ignition` config plugin, typechecks an import of every package, then runs `expo prebuild --no-install --clean` twice per platform and requires identical trees, no pre-existing `android/`/`ios/` and an unchanged dependency graph. iOS prebuild needs macOS. Opening and editing documents on a simulator or device is outside the script.
- `tooling/release/pack-tarballs.mjs`: `pnpm pack` the release set (Ignition and the seven engines) into `dist/release`, then rewrite the `package.json` inside each tarball so every `@nitro-forge/*` dependency, peer dependency and optional dependency is the GitHub Release asset URL for that package's version (`https://github.com/mikevocalz/nitro-forge/releases/download/v<version>/nitro-forge-<name>-<version>.tgz`, the shape `@nyc-tron/ui` uses), and drop `@nitro-forge/*` devDependencies. Source manifests keep `workspace:*`. The pack fails, and deletes the tarball, if any `workspace:`/`link:` spec, `@nitro-forge/*` registry range or other URL, or dependency on a private Forge package survives, or if a package with a build script has no `lib/`. Only `package/package.json` changes inside the tarball; every other member keeps its bytes. `tooling/release/tarball-deps.test.mjs` tests the rewrite and, end to end, packs Ignition, Prism and Cadence and installs them by file path into a clean project outside the checkout: one Ignition copy, both engines resolve it, `pnpm peers check` reports only Ignition's Nitro runtime peers, and every export with a Node condition imports in Node ESM. It compares release URLs as strings and never fetches them.
- `.github/workflows/sdk-release-readiness.yml`: Node-only PR checks, weekly/manual npm report with artifact. It does **not** publish releases or auto-merge package updates.

### npm audit nuances
- `--registry` reports versions from npm's latest dist-tag; pre-release tags and unusual ranges require human investigation. npm `latest` cannot prove Expo SDK compatibility, native Autolinking, iOS deployment support or exact Dawn binary parity.
- `.github/dependabot.yml` opens dependency update **proposals** only: npm for the root pnpm workspace (weekly), Cargo (weekly) and GitHub Actions (monthly, SHA pins kept). It merges nothing. The `skia-webgpu` group keeps `react-native-skia` and `react-native-webgpu` in one PR; `nitro-v1` and `metro` group the other families that move as one. Both Skia and WebGPU are patched in `pnpm-workspace.yaml`, so a proposal that bumps them fails `pnpm install --frozen-lockfile` until the patch is moved and `pnpm-lock.yaml` regenerated; that is the review point, not a bug. Whether Dependabot handles the pnpm 12 lockfile is unverified until its first run. Don't create a parallel unattended npm update bot here.
- Explicitly reject v2 `@shopify/react-native-skia` coinstallation; Skia v3 uses new `react-native-skia` import/Graphite. Expo Go includes v2 and cannot be the proof environment.
- Do not pin latest package versions in this doc without a registry query and compatibility test. Repeat audit before each release and attach report.

## Required CI check

`.github/workflows/ci.yml` ("CI") is the one workflow with no path filters. It runs on every pull request and on every push to `master`, so each merged commit gets a full post-merge run. Branch protection on `master` should require exactly one check, **`ci-required`**. That job needs every other CI job and fails if any of them failed, was cancelled or was skipped, so adding a job to `needs` is the only change a new required job needs.

| Job | What it runs |
| --- | --- |
| `rust` | `cargo test --locked --workspace`, then `cargo test --locked -p nf-raw -p raw-decode -- --ignored` (the LibRaw fixture tests) |
| `typescript` | Node 24.19.0, pnpm 12.18.0 via corepack, `pnpm install --frozen-lockfile`; `cargo build --locked -p nf-cli -p folio-render -p raw-decode`; `editor-controls` build; `turbo run typecheck` and `turbo run test` (two packages at a time) across every package and app with those scripts, including `packages/scene` and `apps/console`; then a check that the folio-render and raw-decode e2e suites ran with no test skipped |
| `ci-required` | the gate above |

Third-party inputs the repository does not commit are fetched by `tooling/ci/pinned-sources.sh`, checked against SHA-256 pins, and cached under a key derived from the pins, so a warm cache needs no network:

- LibRaw 0.22.3 (pin in `tooling/raw-prototype/manifest.json`, cross-checked against `rust/nf-raw/build.rs`). It is unpacked into `target/ci-libraw` and passed as `NF_RAW_LIBRAW_DIR`, so `nf-raw`'s build script builds that tree instead of downloading from libraw.org. `build.rs` only checks the version header on that path, so the script verifies the tarball hash first.
- pdfium chromium/8138 `pdfium-linux-x64.tgz` (the release `rust/folio-render/README.md` pins for macOS), passed as `FOLIO_PDFIUM_LIBRARY`.
- The CC0 Pentax K-7 DNG fixture (pin in the same manifest), passed as `NF_RAW_TEST_FIXTURE`.

Cargo and pnpm caches are restored on every run and saved only from pushes to `master`. Pull requests cancel their own superseded runs; master runs never cancel each other. The path-filtered workflows remain as focused extra checks and are not required.

Verified before the first run: `cargo test --locked --workspace` (except `nf-raw` and `raw-decode`) and the folio-render Rust and TypeScript e2e suites pass on Linux x64 against that pdfium build; every package typecheck and test passes. Not yet run on Linux: the LibRaw build from `NF_RAW_LIBRAW_DIR`, the `nf-raw`/`raw-decode` fixture tests and the photo `raw.e2e` suite (libraw.org and raw.pixls.us were unreachable from the authoring host). The first CI run is their first Linux run.

## Role roster and ownership

| ID | Role | Artifact/deliverable | Required proof | Status |
| --- | --- | --- | --- | --- |
| REL-01 | Dependency manager | npm latest inventory, coherent Expo/RN/Skia3/WebGPU/Nitro group, fresh lock | full review report, frozen install | CHECK TOOL PROPOSED; install NOT RUN |
| REL-02 | Native ABI maintainer | Nitrogen-generated C++/Swift/Kotlin binding to `nf-sys`, stable source/binary ABI | iOS/Android app tests | PLANNED |
| REL-03 | Rust formats owner | correct Ignition `NFD1` and native source version migrations | fixture corpus, undo/snapshot parity | PLANNED |
| REL-04 | Web WASM maintainer | headless Rust WASM/worker runtime with real browser import/export | browser demo + performance | PLANNED |
| REL-05 | GPU lead | Skia v3 Graphite renderer, Dawn compatibility, bounds/CPU parity | real Metal/Vulkan logs, pixel diff | PLANNED |
| REL-06 | UI lead | native Expo UI, shared Tailwind v4, adaptive panes, Mobbin-reviewed original suite | iOS/Android/web Storybook + device | PLANNED |
| REL-07 | Licensing/security | crate and upstream notices, source provenance, archive/image bounds and sandbox | SBOM, risk disposition, malformed-file tests | PLANNED |
| REL-08 | Packaging | tarball exports/types/source maps/d.ts, native binaries, Podspec/Gradle config, web assets | `pnpm pack` tarballs attached to a GitHub Release, installed by URL in clean external apps | PLANNED |
| REL-09 | Versioning | semver, changelog, ABI/feature manifest, rollback and signing | release candidate checks and provenance | PLANNED |
| REL-10 | Moyo integrator | Moyo Business native/Next.js import of same SDK/UI | cross-app offline/file/permissions suite | PLANNED |
| REL-11 | Second app integrator | NYC-MON or DVNT use same release without importing Moyo code | separate app build/device evidence | PLANNED |
| REL-12 | QA/release manager | staged rollout, upgrade/rollback, performance and customer data lifecycle | real release checklist and archived artifacts | PLANNED |

## Release procedure (not yet executed)
1. Run npm registry audit; classify new stable versions and native graph changes. Handle security updates quickly but not without tests.
2. Commit audited package manifest and `pnpm-lock.yaml` together. `pnpm install --frozen-lockfile` must pass without ignored peer errors or dual Dawn.
3. Confirm `ci-required` passed on the release commit (Rust workspace tests, every package typecheck and test). Then run `turbo run build` (each public package compiles `src/` to ESM JS, `.d.ts` and source maps in `lib/`, dependencies first), `node tooling/release/check-package-boundaries.mjs --built`, source license/SBOM and native codegen. Besides the manifest rules, the boundary check fails if any package's `react-native` or `default` export entry, from `src/` or the built `lib/`, reaches a Node builtin or an ES-module `require()`. Node-only subpaths (`@nitro-forge/ignition/cli`, `@nitro-forge/folio/render`, `@nitro-forge/photo/raw`) are exported only under the `node` condition. Exports lead with a `@nitro-forge/source` condition that only this repo's tsconfig, Vitest, Vite and Metro configs set, so workspace tools read `src/` without a build and tarball consumers always get `lib/`.
4. For each selected engine, verify opening, mutation, undo/redo, NFD1 snapshot, reopen, export and corrupt-source handling through the **release tarball**, not a workspace path.
5. Validate iOS/Android native development builds on actual hardware, plus web WASM and Skia CanvasKit as appropriate. Verify device availability and list unsupported environments.
6. Pack with `pnpm run check:packages`, which builds, packs through `pack-tarballs.mjs`, verifies each tarball and writes `SHA256SUMS` in `dist/release`. Inside the tarballs, `@nitro-forge/*` dependencies are release asset URLs, never `workspace:*` or an npm version: the `@nitro-forge` npm scope is not Forge's, so a version would 404 or resolve to someone else's package. Every engine takes `@nitro-forge/ignition` as a **peer dependency** (a `workspace:*` devDependency inside the repo), so an app lists Ignition's URL itself and installs one copy of its native module however many engines it adds. Then install `@nitro-forge/ignition`, one engine and optional UI/render packages into two clean example apps with no monorepo aliases. Confirm host auth/storage remain external dependencies.
7. Tag a semver GitHub Release `v<version>`, the tag the packed URLs name, with changelog, upstream source SHA provenance, build receipts, compatibility feature manifest and rollback steps. Attach the tarballs and `SHA256SUMS` only after approval. Never `npm publish`.
8. Each consumer moves its pinned tarball URLs and hashes in its own PR (Dependabot and Renovate do not track URL tarballs), canaries a safe app, then rolls out across Moyo, NYC-MON, DVNT and others after independent CI/device checks. No mandatory same-day upgrade on incompatible apps.

## Expo SDK 59 migration, 2026-12-22

Checked against npm on 2026-12-22. Expo SDK 59 is in beta (npm dist-tag `next`; `latest` is still 58.1.4); Expo plans the stable release for early January ([SDK 59 beta notes](https://expo.dev/changelog/sdk-59-beta)). This replaces Dependabot #115 (`expo` alone) and #138 (`expo-dev-client` alone), which cannot install by themselves.

| Dependency | From | To | Notes |
| --- | --- | --- | --- |
| expo | 58.0.24 | 59.0.6 | Every `expo-*` and `@expo/*` package moves to its latest 59.x (`bundledNativeModules.json` of 59.0.6). Peer ranges `^58.0.0` become `^59.0.0`. |
| react-native | 0.88.1 | 0.89.1 | [React Native 0.89](https://reactnative.dev/blog/2026/12/09/react-native-0.89). Ignition's plugin, `package-inventory.json` and the consumer smokes require 0.89.1. Android: compile/target SDK 37, Kotlin 2.3.21, NDK 28.2.13676358 from `gradle/libs.versions.toml`. |
| Metro family (14 packages) | 0.87.2 (local port) | 0.88.2 | Expo's own pin through `@expo/metro` 58.1.1. The file-map port is replaced by a smaller hardening patch, see `docs/native/METRO_FILE_MAP_PORT.md`. |
| react, react-dom | 19.3.1 | 19.3.1 | npm latest. SDK 59 bundles 19.3.0; 19.3.1 satisfies React Native's `^19.3.0` peer. |
| @types/react | 19.3.3 | 19.3.4 | |
| react-native-web | 0.21.4 | 0.22.0 | Requires React 19 and ships its own types. Metro 0.88 logs that its `package.json` exports are invalid; the web export still passes. |
| react-native-gesture-handler | 3.5.0 | 3.5.1 | Now inside SDK 59's `~3.5.1`; the SDK 58 deviation in `verify-native-host.cjs` is gone. |
| react-native-reanimated / react-native-worklets | 4.8.0 / 0.14.1 | 4.8.1 / 0.14.2 | Worklets 0.14.2 is npm latest, one patch past SDK 59's 0.14.1, inside Reanimated 4.8's `0.14.x`. |
| react-native-screens | 4.30.1 | 4.31.0 | Ships its own `Package.swift`; local patch dropped. |
| react-native-svg | 15.16.0 | 15.16.2 | Ships its own `Package.swift` (with `RCT_NEW_ARCH_ENABLED`); local patch dropped. Releases the "Held" row below. |
| react-native-webview | 14.0.1 | 17.1.0 | SDK 59's bundled version (npm `next`). The old architecture is gone upstream; the SwiftPM patch is regenerated for 17.1.0. |
| @react-native-community/cli (+ platform-android, platform-ios) | 20.2.0 | 21.1.2 | React Native 0.89 template version (`examples/native-cadence`). |

Patches: `@expo/ui`, `expo-router`, `react-native-screens` and `react-native-svg` ship SwiftPM manifests upstream, so their patches are deleted (root and `examples/native-cadence`). `react-native-webview` is regenerated for 17.1.0 with the same manifest. `@expo/metro-file-map` is regenerated for 59.0.0 as lifecycle hardening only. `@react-native-masked-view/masked-view` 0.3.2, `react-native-pulsar` 1.7.0, `react-native-safe-area-context` 5.11.1, `react-native-skia` 3.9.1 and `react-native-webgpu` 0.21.0 keep their versions and patches.

New patch: `react-native-nitro-modules` 1.0.0-nightly.145 (`patches/`, applied in the root and `examples/native-cadence` workspaces and by the clean tarball consumer). The first `Expo 59 Android consumer compile` failed in `react-native-nitro-modules:buildCMakeDebug[arm64-v8a]` with `'folly/folly-config.h' file not found`. React Native 0.89 changed `ReactCommon/BindingsInstallerHolder.h` to include the `<React/NativeModuleCore.h>` umbrella, which reaches folly through `react/bridging/Dynamic.h`; React Native's prefab ships folly without `folly-config.h`, so every native consumer must compile with the flags in `ReactAndroid/cmake-utils/folly-flags.cmake`. Nitrogen's generated `<Module>+autolinking.cmake` adds them, but Nitro's own `android/CMakeLists.txt` does not (nightly.145 and Nitro `main` on 2026-12-23). The patch adds the same definitions Nitrogen emits. Drop it once a Nitro release builds its core with those flags.

Breaking changes handled: `experiments.swiftPackageManager` is removed in SDK 59, so the apps, the consumer fixture, the smoke script and the Ignition plugin use `ios.useCocoaPods: false` (the plugin names the replacement when it sees the old flag); `expo-modules-autolinking` 59 reports Apple module classes as `Module::Class`; `@expo/metro-file-map` 59 needs `additionalFiles` on `Watcher`. React Native Web 0.22 (editor-controls browser suite): `accessibilityState.disabled` now becomes `aria-disabled` on a `Pressable`, so controls that stay pressable while unavailable (their name ends in ", unavailable") keep the native state only (`unavailableState` in `packages/editor-controls/src/press-a11y.ts`); `Pressable` presses checkbox roles on Space, so the multi-selection rows ignore the keyboard press their own key handler already ran; a `Modal` is a dialog from its first layout rather than after its fade. Not used here: `blurOnSubmit`, `unstable_batchedUpdates`, the removed Metro resolver context fields, `expo-file-system/legacy`, `android.kotlinVersion`, `useHermesV1`.

Not changed: the `@nyc-tron/*` 1.0.0-rc.3 pin. Its packages still peer `expo ^58.0.0` / `@expo/ui ^58.0.0` / `expo-file-system ^58.0.0`, which `pnpm peers check` reports; that needs an NYC-Tron release.

## Dependency baseline, 2026-11-11 (gate F1)

Checked against npm and crates.io on 2026-11-11. Every row is either bumped in this branch or held with its reason. React Native stays on 0.88.1; 0.89 is a release candidate only and is held.

### Bumped

| Dependency | From | To | Notes |
| --- | --- | --- | --- |
| Nitro v1 trio (`react-native-nitro-modules`, `nitro-core`, `nitrogen`) | nightly.120 (`g33ef045b96c0`) | nightly.136 (`gdb81de61bd32`, `alpha-nightly`) | Upstream diff is 8 commits: Kotlin struct equality without boxing, Swift enum cases starting with a digit, `open` Android view managers, release tooling. No runtime source change in `react-native-nitro-modules` or `nitro-core`. Regenerated `packages/ignition` and `native/persona/nitro` bindings are byte-identical to the committed nightly.120 output. |
| Nitro v1 trio, 2026-11-28 (scheduled `nitro-v1-latest` check failed on the new release) | nightly.136 (`gdb81de61bd32`) | nightly.138 (`g43e09c161101`, `alpha-nightly`, published 2026-11-26; nightly.137 `gd4793c40b8b8` skipped) | GitHub compare was not reachable from the bump session, so the diff is of the published npm tarballs (136 vs 138). `react-native-nitro-modules`: `Package.swift` raises the `simdutf-swift` SwiftPM floor from 1.0.1 to 1.1.0 (the podspec is unchanged); everything else is the version string in `NitroDefines.hpp`/`package.json` and lint-script paths. `nitro-core`: version string only. `nitrogen`: `lib/` output identical apart from `tsconfig.tsbuildinfo`. Regenerated `packages/ignition` (49 files) and `native/persona/nitro` (28 files) from a deleted `nitrogen/generated`; both are byte-identical to the committed nightly.136 output. Root, `examples/native-cadence` and `native/persona/nitro` lockfiles re-resolved with pnpm 12.18.0; the root change beyond the trio is the peer hash of `react-native-vision-camera`/`-worklets` 5.2.4. Native iOS/Android builds are left to CI; the SwiftPM `simdutf-swift` floor is the one item they need to confirm. |
| Nitro v1, 2026-12-20 | nightly.138 | [nightly.145](https://github.com/margelo/nitro/releases/tag/v1.0.0-nightly.145.g8bde43445887) | The three npm packages moved to the `nightly` channel. Both hosts use React Native 0.88.1, which satisfies the runtime’s 0.88.0 minimum. Fresh Nitrogen output matched all 49 Ignition and 28 Persona files. All three upstream license files matched the existing MIT notice. Native compilation and device checks remain separate. |
| pnpm | 12.16.1 (root), 10.32.1 (`examples/native-cadence`) | 12.18.0 everywhere | The standalone native-cadence lockfile was re-resolved because pnpm 12 rejects the pnpm 10 lockfile (tarball entries without `integrity`). |
| expo / expo-router / @expo/ui | 58.0.23 / 58.0.30 / 58.0.27 | 58.0.24 / 58.0.31 / 58.0.28 | Patches renamed unchanged; `@expo/metro-file-map` moved 58.0.5 to 58.0.6 with it (see `docs/native/METRO_FILE_MAP_PORT.md`). |
| expo-constants, expo-linking | 58.0.15, 58.0.16 | 58.0.16, 58.0.17 | Peer floors of expo-router 58.0.31. |
| expo-asset, expo-dev-client, expo-haptics, expo-linear-gradient, expo-sensors, expo-status-bar | SDK 58 patch releases | latest 58.x | |
| react, react-dom | 19.3.0 and 19.3.1 mixed | 19.3.1 | |
| uniwind | 1.13.1 and 1.13.2 mixed | 1.13.2 | |
| react-native-gesture-handler | 3.4.0 | 3.5.0 | Still a deliberate deviation from SDK 58's bundled ~3.3.0; `verify-native-host.cjs` now names 3.5.0. Peer range `>=3.4.0 <4` unchanged. |
| turbo | 2.11.10 | 2.11.11 | |
| typescript | 5.9.3 (spatial-ink), 6.0.3 (adaptive-layout, labs, native-cadence) | 7.0.2 | Matches the root. |
| vitest | 3.2.7 (agpl-speed-curve, audio-ui, media-ui, spatial-ink) | 5.1.0 | Matches the root. |
| tailwindcss, @tailwindcss/vite, vite, @babel/parser, zustand, @webgpu/types | 4.3.4, 4.3.4, 8.3.5, 8.1.0, 5.0.16, 0.1.21 | 4.3.5, 4.3.5, 8.3.8, 8.1.2, 5.1.0, 0.1.74 | |
| Rust lockfile | | `cargo update` | 25 semver-compatible updates (cc, flate2, libc, syn, the wasm-bindgen family, zip 2.4.2 to 2.6.1 and others) and 5 removed transitive crates (bitflags 1, defmt x3, displaydoc). |

### Expo 58.0.24 iOS consumer compile (debug record)

- Symptom: `Expo 58 iOS consumer compile` failed in run 43156219593 with `Unable to resolve module dependency: 'SwiftSyntax'` (also `SwiftDiagnostics`, `SwiftSyntaxMacros`, `SwiftSyntaxBuilder`, `SwiftCompilerPluginMessageHandling`) in target `ExpoModulesMacrosCore`, compiled for `arm64-apple-ios15.0-simulator` and `x86_64-apple-ios15.0-simulator`. Each error follows `swiftlang-6.4.0.34.1-macosx27.0-MacroSupport/.../arm64-apple-macos.swiftmodule is incompatible with this Swift compiler: built for incompatible target`.
- Cause: expo 58.0.24 requires expo-modules-core ~58.1.0, which pins expo-modules-macros 0.33.0 (master had 58.0.30 and 0.29.0). Upstream PR expo/expo-modules-macros#144 moved the `ExpoModulesMacrosPlugin` product onto a plain target that depends on the macro target. With Xcode 27.1, `ExpoModulesMacrosCore` is then also built for the iOS Simulator, and SwiftPM's swift-syntax prebuilt ships macOS slices only. 0.34.0 and 0.35.0 have the same `Package.swift`.
- Isolation: a one-target Swift package depending on `ExpoModulesMacrosPlugin` from the 0.33.0 tarball, built with `xcodebuild -sdk iphonesimulator` on Xcode 27.1 (27A9269), fails with the same five errors. The same build with `-IDEPackageEnablePrebuilts=NO` succeeds (swift-syntax builds from source for host and simulator).
- Fix: `cadence-native-consumer.yml` passes `-IDEPackageEnablePrebuilts=NO` to the iOS `xcodebuild`. Consumers building in the Xcode app need the same default (see `examples/native-cadence/README.md`). Remove the flag once an expo-modules-macros release keeps `ExpoModulesMacrosCore` host-only on Xcode 27.1.

### Held

| Dependency | Held at | Latest | Reason |
| --- | --- | --- | --- |
| react-native | 0.88.1 | 0.89 RC | Release candidate only. |
| react-native-skia + react-native-webgpu | 3.9.1 + 0.21.0 | 3.10.0 + 0.21.3 | Both move Dawn 157.1.0 to 158.0.0 together; the Graphite/Dawn family needs an iOS and Android build of `apps/example` and NYC-Tron's T1 result on 3.10.0 before it moves. |
| react-native-svg | 15.16.0 | 15.16.1 | 15.16.1 ships its own `Package.swift`, which collides with the local SwiftPM patch; adopting it needs an iOS SwiftPM build. |
| react-native-video (vendored `experimental-build-v1.tgz`) | generated with nightly.120 | n/a | Third-party artifact with recorded provenance. A workspace override keeps it on the repository Nitro v1 runtime (nightly.145 since 2026-12-20); regenerating it needs the upstream checkout in `tooling/react-native-video-v1/README.md`. |
| chrono (transitive) | 0.4.45 | 0.4.45 | Added 2026-11-28. RUSTSEC-2026-0543 (unmaintained, warning; no fixed version). `pdfium-render` (`folio-render`) depends on chrono with no feature to turn it off, in 0.9.5 and in the latest 0.9.6. `folio-engine` no longer pulls it (lopdf 0.47 with default features off). Ignored in `.cargo/audit.toml` until pdfium-render stops pulling chrono or a maintained release clears the advisory. |
| harfrust, moxcms, skrifa, rand, sha2, md-5 | current majors | newer majors | Semver-major crate releases; outside `cargo update` and not flagged by `cargo audit`. |

### Released from Held, 2026-11-28

The weekly `Cargo audit` run 45235149877 failed on two new zip 2.6.1 advisories, RUSTSEC-2026-0545 (AES entries read without the authentication check; fixed in 9.0.0) and RUSTSEC-2026-0548 (`ZipStreamReader` trusts local-header names; fixed in 9.0.5), and on the chrono warning above. The zip and quick-xml migrations that were held for an engine PR landed together on `fix/cargo-audit-zip9`. `cargo update -p zip -p quick-xml` was the only lockfile change.

| Dependency | From | To | Notes |
| --- | --- | --- | --- |
| zip (`tally-engine`, `quill-engine`) | 2.6.1 | 9.9.0 | Clears RUSTSEC-2026-0367, -0368, -0369, -0429, -0545 and -0548. Default features stay off; only `deflate-flate2-zlib-rs` is enabled, so zopfli leaves the tree. `ZipFile::name()` now returns a `Result`. zip 9 refuses to inflate an entry past its declared size, so a forged central directory now fails the Tally import with `Serialization` instead of reaching the byte cap. |
| quick-xml (`tally-engine`, `quill-engine`) | 0.37.5 | 0.42.0 | Clears RUSTSEC-2026-0194 and -0195. Names, attribute values and text are `str`; references arrive as `Event::GeneralRef`. The readers rejoin each text run, unescape attribute values with `escape::unescape` (no attribute whitespace normalization, as before), and keep their 0.37 rejection rules. |

### Released from Held: lopdf, 2026-11-28 (`security/v1-importer-fuzzing`)

| Dependency | From | To | Notes |
| --- | --- | --- | --- |
| lopdf (`folio-engine`) | 0.36.0 | 0.47.0 | Clears RUSTSEC-2026-0187 (fixed in 0.42). Default features off, so chrono and rayon leave `folio-engine`'s tree. The 8 failing tests and the compile errors had five causes, each fixed in the engine: (1) `get_page_content` no longer returns a `Result`; Folio calls `get_page_content_with_limit` with lopdf's 256 MiB bound. (2) New documents default to an xref stream, and saving one raises the header to 1.5; `new` documents now use a classic xref table, so `markup::shape_version` still owns the header. (3) Concatenated page content now ends each stream with a newline; `has_contents` means "holds a non-whitespace byte". (4) A page-tree kid that is not a typed dictionary is now yielded as a stand-in page, so the structural-op guard also rejects any yielded id that is not a `/Type /Page` dictionary. (5) An encrypted file whose user password is not empty now loads with no objects until it is decrypted; `load::load_pdf` rebuilds the ciphertext object model from the file's own objects, so `open` without a password and `restore` of an encrypted snapshot behave as on 0.36. All 149 folio-engine tests pass. |

## Skills and standards
- [No AI Slop](https://github.com/petergyang/no-ai-slop/blob/000650b156983f5159695b441477f4e63b25dc85/skills/no-ai-slop/SKILL.md) + [Everything Claude Code verification loop](https://github.com/WorldFlowAI/everything-claude-code/blob/432485ba6b92c14fb357276a98957f348bcff9ee/skills/verification-loop/SKILL.md).
- [Expo overview/upgrade](https://github.com/expo/skills/tree/a9e5bd3fa00b4e61f632e43f85da73aee1942582/plugins/expo/skills) and [Callstack upgrading RN](https://github.com/callstackincubator/agent-skills/blob/59e9d17446a248b21d86f078fcd0bd2d36db1ca4/skills/upgrading-react-native/SKILL.md).
- [Margelo build Nitro Modules](https://github.com/margelo/react-native-skills/blob/1e9e17be6f41c838db472d6a4b943fc26355a3be/skills/build-nitro-modules/SKILL.md); [React Native Skia v3 migration](https://wcandillon.github.io/react-native-skia/docs/getting-started/migration/) and [WebGPU Dawn compatibility](https://wcandillon.github.io/react-native-webgpu/docs/integrations/react-native-skia).
- [Moyo shared UI source and foldable skill](https://github.com/mikevocalz/universal-spatial-starter/blob/256a97b132803fd2fb8049f7a120cef9cb641f41/.agents/skills/mikevocalz-foldable-layouts/SKILL.md), [Argent device testing](https://github.com/software-mansion/argent/blob/1a17fd5755247b540b3f812e7e4b736c33c74c40/packages/skills/skills/argent-device-interact/SKILL.md).

### Status and limitations
Only manifest inspection and npm audit scripts are included here. They do not upgrade any package, rebuild Nitro, create native binaries, or cut a release. Need CI to verify the offline tests, then additional implementation PRs for packaging and native execution.
