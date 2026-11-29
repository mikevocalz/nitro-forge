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
- `tooling/release/consumer-smoke.mjs --app <dir outside the checkout>`: creates an Expo SDK 58 app, installs the tarballs by file path with pnpm overrides, adds the `@nitro-forge/ignition` config plugin, typechecks an import of every package, then runs `expo prebuild --no-install --clean` twice per platform and requires identical trees, no pre-existing `android/`/`ios/` and an unchanged dependency graph. iOS prebuild needs macOS. Opening and editing documents on a simulator or device is outside the script.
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

## Dependency baseline, 2026-11-11 (gate F1)

Checked against npm and crates.io on 2026-11-11. Every row is either bumped in this branch or held with its reason. React Native stays on 0.88.1; 0.89 is a release candidate only and is held.

### Bumped

| Dependency | From | To | Notes |
| --- | --- | --- | --- |
| Nitro v1 trio (`react-native-nitro-modules`, `nitro-core`, `nitrogen`) | nightly.120 (`g33ef045b96c0`) | nightly.136 (`gdb81de61bd32`, `alpha-nightly`) | Upstream diff is 8 commits: Kotlin struct equality without boxing, Swift enum cases starting with a digit, `open` Android view managers, release tooling. No runtime source change in `react-native-nitro-modules` or `nitro-core`. Regenerated `packages/ignition` and `native/persona/nitro` bindings are byte-identical to the committed nightly.120 output. |
| Nitro v1 trio, 2026-11-28 (scheduled `nitro-v1-latest` check failed on the new release) | nightly.136 (`gdb81de61bd32`) | nightly.138 (`g43e09c161101`, `alpha-nightly`, published 2026-11-26; nightly.137 `gd4793c40b8b8` skipped) | GitHub compare was not reachable from the bump session, so the diff is of the published npm tarballs (136 vs 138). `react-native-nitro-modules`: `Package.swift` raises the `simdutf-swift` SwiftPM floor from 1.0.1 to 1.1.0 (the podspec is unchanged); everything else is the version string in `NitroDefines.hpp`/`package.json` and lint-script paths. `nitro-core`: version string only. `nitrogen`: `lib/` output identical apart from `tsconfig.tsbuildinfo`. Regenerated `packages/ignition` (49 files) and `native/persona/nitro` (28 files) from a deleted `nitrogen/generated`; both are byte-identical to the committed nightly.136 output. Root, `examples/native-cadence` and `native/persona/nitro` lockfiles re-resolved with pnpm 12.18.0; the root change beyond the trio is the peer hash of `react-native-vision-camera`/`-worklets` 5.2.4. Native iOS/Android builds are left to CI; the SwiftPM `simdutf-swift` floor is the one item they need to confirm. |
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
| react-native-video (vendored `experimental-build-v1.tgz`) | generated with nightly.120 | n/a | Third-party artifact with recorded provenance. A workspace override keeps it on the repository Nitro v1 runtime (nightly.138 since 2026-11-28); regenerating it needs the upstream checkout in `tooling/react-native-video-v1/README.md`. |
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

### `pnpm outdated -r` review, 2026-11-29 (gate F1)

Run on master `680346e` with pnpm 12.18.0 against npm on 2026-11-29. It listed 25 rows for 23 packages (`react-native-reanimated` and `react-native-worklets` appear once as a dependency of `apps/example` and once as a devDependency of `packages/studio-workspace`). 6 packages are bumped below and 17 are held, each with its reason. After the bumps, `pnpm outdated -r` lists only the 19 held rows. Raw output, commands and results: [`evidence/2026-11-29-680346e-f1-outdated/`](evidence/2026-11-29-680346e-f1-outdated/README.md).

Not listed by the command, checked by hand the same day: `react-native` 0.88.1 is npm `latest` (`next` is 0.89.0-rc.3); the Nitro v1 trio's nightly.138 is the `alpha-nightly` tag; the NYC-Tron pin (`tooling/nyc-tron.json`, v1.0.0-rc.2) is a release-tarball URL, not an npm version. Outside this command's scope and not reviewed here: the standalone lockfiles of `examples/native-cadence`, `native/persona/nitro` and `packages/editor-controls/tests/browser` (npm), and the versions written into `tooling/release/consumer-smoke.mjs` and `native-consumer-smoke.mjs`.

#### Bumped

| Dependency | From | To | Notes |
| --- | --- | --- | --- |
| @babel/parser (`studio-workspace`, dev) | 8.1.2 | 8.1.3 | Patch. |
| @types/node (root, `collaboration-server`, `adaptive-layout`) | 26.6.6 (`^26.6.5`) | 26.6.11 | Types only. |
| @types/react (10 workspace manifests) | 19.3.0 (`~19.3.0`, `^19.2.0`) | 19.3.3 | Types only. Ranges raised to `~19.3.3`/`^19.3.3` so the graph keeps one copy. The lockfile peer suffixes of the Expo, React Native and `@nyc-tron/*` entries change; their versions, integrity hashes and the Tron pin do not (`verify:nyc-tron` passes). |
| turbo | 2.11.11 | 2.11.13 | Patch releases ([v2.11.12](https://github.com/vercel/turborepo/releases/tag/v2.11.12), [v2.11.13](https://github.com/vercel/turborepo/releases/tag/v2.11.13); summary at [releases.sh](https://releases.sh/vercel/turborepo-releases.md)). No change labelled breaking. |
| vitest (root and 15 workspace packages) | 5.1.0 | 5.1.2 | Bug-fix releases ([v5.1.1](https://github.com/vitest-dev/vitest/releases/tag/v5.1.1), [v5.1.2](https://github.com/vitest-dev/vitest/releases/tag/v5.1.2); summary at [releasebot](https://releasebot.io/updates/vitest)). |
| vite (`studio-preview`, dev) | 8.3.8 | 8.4.0 | Minor ([announcement](https://vite.dev/blog/announcing-vite8-4), [changelog](https://github.com/vitejs/vite/blob/main/packages/vite/CHANGELOG.md), summary at [releasebot](https://releasebot.io/updates/vite/vite)). The removed `optimizeDeps.rollupOptions` is not used (`apps/studio-preview/vite.config.ts` sets `rolldownOptions`). rolldown moves 1.2.19 to 1.3.4 with it. 8.4 also refuses a second dev server for the same project unless `--bypass-lock`; the browser verify scripts each start one. |

#### Held

| Dependency | Held at | Latest | Reason |
| --- | --- | --- | --- |
| expo | 58.0.24 | 58.1.0 | Expo SDK family. 58.1.0 moves `expo-modules-core` from `~58.1.0` to `~58.2.0` ([registry](https://registry.npmjs.org/expo/58.1.0)), the native lever behind the 58.0.24 iOS consumer compile break recorded above; it moves with the rows below once `cadence-native-consumer` and `audio-sdk58-native-build` pass on it. |
| expo-router | 58.0.31 | 58.0.33 | Expo 58.1.0's `bundledNativeModules.json` names `~58.0.33`, and 58.0.33 peers `@expo/ui ^58.0.30` ([registry](https://registry.npmjs.org/expo-router/58.0.33)), so it cannot move alone; `patches/expo-router@58.0.31.patch` has to be moved with it. |
| @expo/ui | 58.0.28 | 58.0.30 | Same family; patched (`patches/@expo__ui@58.0.28.patch`), and the `@nyc-tron/*` rc.2 lockfile entries peer on it. |
| expo-dev-client, expo-file-system, expo-image | 58.0.19, 58.0.13, 58.0.18 | 58.0.22, 58.0.15, 58.0.19 | Native SDK modules that Expo 58.1.0 pins (`~58.0.22`, `~58.0.15`, `~58.0.19`); they move with expo. |
| react-native-reanimated + react-native-worklets (`apps/example`; `studio-workspace` dev) | 4.7.1 + 0.13.1 | 4.8.0 + 0.14.0 | A pair: Reanimated 4.8.x supports only worklets 0.14.x ([compatibility table](https://docs.swmansion.com/react-native-reanimated/docs/guides/compatibility)). React Native 0.88 is in range for both, but Expo 58.1.0 still bundles Reanimated 4.7.1 and worklets 0.13.0, and Skia, WebGPU, `@expo/ui` and expo-router peer on them. Held to the Expo SDK set and a native build. |
| react-native-skia + react-native-webgpu | 3.9.1 + 0.21.0 | 3.13.1 + 0.26.0 | Existing hold above (Graphite/Dawn family; iOS and Android build of `apps/example` and NYC-Tron's T1 first). Latest has moved on from 3.10.0 + 0.21.3. Both are patched. |
| react-native-svg | 15.16.0 | 15.16.1 | Existing hold above (its `Package.swift` collides with the local SwiftPM patch). Expo 58.1.0 still bundles 15.16.0. |
| react-native-vision-camera + react-native-vision-camera-worklets | 5.2.4 | 5.2.5 | Nitro-built native modules. They peer `react-native-nitro-modules >=0.37.2` ([registry](https://registry.npmjs.org/react-native-vision-camera/5.2.5)) while the workspace overrides Nitro to v1 nightly.138, so a move needs a native build of `apps/example` on the v1 runtime. |
| react-native-audio-api (`audio-ui`, `forge-audio-lab`) | 1.0.0 | 1.0.1 | Native audio module; a move needs `audio-sdk58-native-build.yml` and `audio-api-contracts.yml` to pass on it. No native build was available for this review. |
| uniwind (`apps/example`, `forge-audio-lab`, `forge-media-lab`) | 1.13.2 | 1.14.0 | Inside `@nyc-tron/ui` rc.2's peer range (`>=1.12.2 <2`), but it is the Metro and Babel styling layer that the Tron pin renders through. Adopt it with the next Tron pin, or with a Metro bundle of the apps on iOS and Android. No public changelog for the free package was found ([docs.uniwind.dev/pro/changelog](https://docs.uniwind.dev/pro/changelog.md) covers Uniwind Pro). |
| playwright (`studio-preview`, dev) | 1.62.1 | 1.65.1 | Moves its bundled Chromium from 151 (revision 1234) to 159 (revision 1255), per `playwright-core`'s `browsers.json`. The F3-signed browser receipts ran on the 1.62 line, `packages/editor-controls/tests/browser` pins 1.62.1 in its own npm lockfile, and no Chromium was installed for this review to rerun the verify scripts. Move both installs together and rerun `verify-prism-blend.mjs`, `verify-f3-rows.mjs` and the editor-controls browser suite. |
| pnpm (`packageManager`) | 12.18.0 | 12.23.0 | Package-manager pin. 33 files name 12.18.0, among them 6 workflows (`ci.yml` asserts it), `consumer-smoke.mjs` and `native-consumer-smoke.mjs` (which asserts it), and the root and `examples/native-cadence` lockfiles. It moves in its own PR that re-resolves every lockfile. |

## Skills and standards
- [No AI Slop](https://github.com/petergyang/no-ai-slop/blob/000650b156983f5159695b441477f4e63b25dc85/skills/no-ai-slop/SKILL.md) + [Everything Claude Code verification loop](https://github.com/WorldFlowAI/everything-claude-code/blob/432485ba6b92c14fb357276a98957f348bcff9ee/skills/verification-loop/SKILL.md).
- [Expo overview/upgrade](https://github.com/expo/skills/tree/a9e5bd3fa00b4e61f632e43f85da73aee1942582/plugins/expo/skills) and [Callstack upgrading RN](https://github.com/callstackincubator/agent-skills/blob/59e9d17446a248b21d86f078fcd0bd2d36db1ca4/skills/upgrading-react-native/SKILL.md).
- [Margelo build Nitro Modules](https://github.com/margelo/react-native-skills/blob/1e9e17be6f41c838db472d6a4b943fc26355a3be/skills/build-nitro-modules/SKILL.md); [React Native Skia v3 migration](https://wcandillon.github.io/react-native-skia/docs/getting-started/migration/) and [WebGPU Dawn compatibility](https://wcandillon.github.io/react-native-webgpu/docs/integrations/react-native-skia).
- [Moyo shared UI source and foldable skill](https://github.com/mikevocalz/universal-spatial-starter/blob/256a97b132803fd2fb8049f7a120cef9cb641f41/.agents/skills/mikevocalz-foldable-layouts/SKILL.md), [Argent device testing](https://github.com/software-mansion/argent/blob/1a17fd5755247b540b3f812e7e4b736c33c74c40/packages/skills/skills/argent-device-interact/SKILL.md).

### Status and limitations
Only manifest inspection and npm audit scripts are included here. They do not upgrade any package, rebuild Nitro, create native binaries, or cut a release. Need CI to verify the offline tests, then additional implementation PRs for packaging and native execution.
