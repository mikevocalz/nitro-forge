# F7 simulator and emulator receipts at 680346e, 2026-11-29

Commit: `680346ed6e124bdab75dfeea019d3d59e44682a4` (master, the merge of PR #130).

**These receipts are at 680346e, not at the final candidate.** Every run below
must be re-run at the final candidate (see
[Re-run at the final candidate](#re-run-at-the-final-candidate)). This record is
not a reviewer signature. It does not pass F7, and F7 stays `in-progress`.

**Checked again on 2026-12-23**, against master
`8748592c8df46cb8c6e0618f6c9bf5f47f5b5245`, with `gh api` GET reads and local
commands:

- Master is 52 commits past 680346e. None of the receipts below carries over.
- The artifact lists of runs 46311971716 and 46323508102 are empty
  (`total_count` 0); the 14-day retention has passed, so the digests in
  [Native runtime artifacts](#native-runtime-artifacts) can no longer be
  matched to a download.
- `node tooling/derive-v1-component-scope.mjs --check` at 8748592 reports 65
  v1 rows and 281 post-v1 rows. The 58-row mapping in
  [Against D2's scope](#against-d2s-scope) is the scope at 680346e.
- `node tooling/release/dispatch-f7-receipts.mjs --sha 8748592…` exits 0. It
  lists nine workflows to dispatch and four push workflows to confirm, and
  every listed workflow still has its trigger. `ci.yml` still has no
  `workflow_dispatch`.
- Master's own CI push run at 8748592
  ([50966408892](https://github.com/mikevocalz/nitro-forge/actions/runs/50966408892))
  was cancelled, so 8748592 has no CI receipt either.
- Draft PR #132, which this record expected to merge first, was closed
  without merging.

Everything ran on GitHub-hosted runners. There is no physical-device farm in CI,
so no physical iPhone, iPad or Android device ran anything here. Physical devices
are NOT RUN.

Sources: the GitHub Actions REST API (`gh api`, GET only) for runs, jobs and
artifact digests, and each job's log. Artifact downloads are blocked by this
environment's proxy, so no artifact was opened. Artifact names and the
`sha256` digests GitHub lists for them are in [`runs.json`](runs.json), which
also holds every job ID, runner label and start and end time.

## Runs

Five runs came from the push of 680346e to master. Eight were dispatched on
`master` with `workflow_dispatch` while master was still 680346e. `ci.yml` has
no `workflow_dispatch`, so its push run is the receipt. No run was dispatched
twice, no job was rerun, and every run is attempt 1. Every job concluded
`success`.

| Run | Workflow | Event | Result |
|---|---|---|---|
| [46311971716](https://github.com/mikevocalz/nitro-forge/actions/runs/46311971716) | CI (`ci.yml`) | push | success |
| [46311971720](https://github.com/mikevocalz/nitro-forge/actions/runs/46311971720) | Studio workspace and dock contract (`studio-layout-ci.yml`) | push | success |
| [46311971782](https://github.com/mikevocalz/nitro-forge/actions/runs/46311971782) | Editor controls rendered web acceptance (`editor-controls-browser.yml`) | push | success |
| [46311971848](https://github.com/mikevocalz/nitro-forge/actions/runs/46311971848) | Extracted adaptive layout geometry tests (`adaptive-layout.yml`) | push | success |
| [46311971849](https://github.com/mikevocalz/nitro-forge/actions/runs/46311971849) | Full component completion ledger (`completion-plan.yml`) | push | success |
| [46323508102](https://github.com/mikevocalz/nitro-forge/actions/runs/46323508102) | Forge clean tarball consumer (`forge-clean-consumer.yml`) | workflow_dispatch | success |
| [46323510697](https://github.com/mikevocalz/nitro-forge/actions/runs/46323510697) | Cadence + NYC-Tron native consumer (`cadence-native-consumer.yml`) | workflow_dispatch | success |
| [46323513546](https://github.com/mikevocalz/nitro-forge/actions/runs/46323513546) | Ignition v1 shared host (`ignition-v1-integration.yml`) | workflow_dispatch | success |
| [46323516400](https://github.com/mikevocalz/nitro-forge/actions/runs/46323516400) | Media UI cross-platform contracts (`media-ui-cross-platform.yml`) | workflow_dispatch | success |
| [46323519419](https://github.com/mikevocalz/nitro-forge/actions/runs/46323519419) | Forge audio SDK 58 cross-platform contracts (`audio-ui-cross-platform.yml`) | workflow_dispatch | success |
| [46323522098](https://github.com/mikevocalz/nitro-forge/actions/runs/46323522098) | App identity and rebrand (`app-identity.yml`) | workflow_dispatch | success |
| [46323524706](https://github.com/mikevocalz/nitro-forge/actions/runs/46323524706) | Forge audio SDK58 native builds (`audio-sdk58-native-build.yml`) | workflow_dispatch | success |
| [46323527310](https://github.com/mikevocalz/nitro-forge/actions/runs/46323527310) | v1 readiness gates (`v1-readiness.yml`) | workflow_dispatch | success |

Not dispatched, as not F7 platform evidence: `fuzz.yml`, `cargo-audit.yml`,
`artcraft-observer.yml`, `sdk-release-readiness.yml` (npm audit and scheduled
observer), `telemetry.yml`, `readme-examples.yml`, `persona-native-core.yml`,
`artcraft-native-packages.yml`, `editor-controls.yml`, `audio-api-contracts.yml`
and the PR-only workflows. A run of the
`npm_and_yarn in / for expo` Dependabot update at this commit failed. It is
Dependabot's own job, not a repository workflow, and is not F7 evidence.

## Jobs

Runner images are as each log's "Runner Image" group reports them. Timestamps
are in `runs.json`.

| Job | Run | Conclusion | Runner | What the log shows |
|---|---|---|---|---|
| 141500171755 Rust workspace tests | 46311971716 | success | ubuntu-26.04 x86_64 | rustc and cargo 1.100.0. `cargo test --locked --workspace`: 50 result lines, 1477 passed, 0 failed, 2 ignored. nf-sys unit tests: 37 passed. Then `cargo test --locked -p nf-raw -p raw-decode -- --ignored` ran both real-fixture tests (LibRaw 0.22.3, pinned Pentax K-7 DNG) and both passed. |
| 141500172080 TypeScript typecheck and tests | 46311971716 | success | ubuntu-26.04 | Built nf-cli, folio-render and raw-decode; typecheck for every package and app; 41 of 41 turbo test tasks passed; folio and photo e2e reports 5 and 4 passed, none skipped. |
| 141501051302 ci-required | 46311971716 | success | ubuntu-26.04 | Every CI job succeeded. |
| 141500171478 rust-session-contracts | 46311971720 | success | ubuntu-26.04 | `cargo test --locked --workspace` passed. |
| 141500171593 dock-layout | 46311971720 | success | ubuntu-26.04 | Tron pin and released-UI checks, Ignition codegen, studio-layout, icons and studio-preview tests (vitest suites of 8, 40 and 6 tests passed), then studio-preview integration in Chrome for Testing 151.0.7922.34. The integration log lists mutation, undo/redo and snapshot/reopen passing for every engine kind, the essay Unicode/Word round trip and the Prism raster/shape/PNG/snapshot scenario. |
| 141500171674 expo-native-bundles | 46311971720 | success | ubuntu-26.04 | `expo export` for ios, android and web through Metro. Nothing launched. |
| 141500171928 chromium | 46311971782 | success | ubuntu-26.04 | 508 Playwright tests passed in Chromium (Chrome for Testing 151.0.7922.34). |
| 141500171990 fold-geometry | 46311971848 | success | ubuntu-26.04 | Adaptive layout fold geometry tests (pure TypeScript, no device). |
| 141500172196 completion-ledger, 141500171936 tron-component-program | 46311971849 | success | ubuntu-26.04 | `verify-completion-plan` and the component-program checks against Tron `0e09d3be`. |
| 141536876230 source | 46323508102 | success | ubuntu-26.04 | Archive boundary and native-ui harness unit tests. |
| 141536954964 apple-payload | 46323508102 | success | xcode-27-arm64 | `build-apple.sh` built the Rust XCFramework. |
| 141536955003 android-payload | 46323508102 | success | ubuntu-26.04 | Rust archives for aarch64, armv7, i686 and x86_64 Android. |
| 141539233766 archives | 46323508102 | success | ubuntu-26.04 | Packed the eight candidate tarballs (`forge-candidate`, sha256 `8603f6cb…9b37`). |
| 141540446361 bundle | 46323508102 | success | ubuntu-26.04 | Clean consumer install from those tarballs and bundle. |
| 141543073329 native-compile (ubuntu-latest, android) | 46323508102 | success | ubuntu-26.04; **Android emulator** | `gradlew assembleRelease` BUILD SUCCESSFUL. Emulator: AVD `ForgeF6Acceptance` from `system-images;android-35;google_apis;x86_64` (Android 15, API 35), default hardware profile, `-gpu swiftshader_indirect`, 3072 MB. `run.mjs` sets the viewport to 320x800 at density 160. Maestro 2.12.1 ran the seven-studio flow through OS touches and `run.mjs` exited 0. |
| 141543073382 native-compile (xcode-27, ios) | 46323508102 | success | xcode-27-arm64, Xcode 27.1, `iphonesimulator27.1` SDK; **iOS simulator** | Release `xcodebuild` for iOS Simulator, BUILD SUCCEEDED. `run.mjs` creates a new simulator of type `iPhone-18-Pro` (`IOS_ACCEPTANCE_DEVICE_TYPE` in `tooling/release/native-ui/proof.mjs`) on the newest iOS runtime on the image. The runtime version is recorded only in the runtime artifact, which was not downloaded. Maestro 2.12.1 ran the seven-studio flow through XCTest OS touches and `run.mjs` exited 0. |
| 141536884168 Native consumer install, TypeScript and bundle | 46323510697 | success | ubuntu-26.04 | Consumer install, TypeScript, Metro export for android and ios. |
| 141537107817 Expo 58 iOS consumer compile | 46323510697 | success | xcode-27-arm64, Xcode 27.1 | `xcodebuild` for generic iOS Simulator, BUILD SUCCEEDED. Not installed or launched. |
| 141537107818 Expo 58 Android consumer compile | 46323510697 | success | ubuntu-26.04 | `gradlew assembleDebug` BUILD SUCCESSFUL. Not installed or launched. |
| 141536893323 host-and-native-contract | 46323513546 | success | ubuntu-26.04 | Ignition codegen has no diff; `nf_v1.h` identical in `packages/ignition/cpp` and `rust/nf-sys/include`; `cargo test -p nf-sys` 37 passed, plus the prism-only feature set; C++ serial-queue test; "NitroForge v1 C++ RAII session smoke passed" and "prism-only engine subset smoke passed"; completion-backends vitest 70 passed and 4 skipped (`packages/photo/tests/raw.e2e.test.ts`, no LibRaw in this job). |
| 141536903254, 141536903308, 141536903028 TypeScript + contract tests | 46323516400 | success | ubuntu-26.04, macos-26-arm64, windows-2025-vs2026 | media-ui: 20 tests on each host; web export on ubuntu. |
| 141536913848, 141536914054, 141536914121 audio TS + lifecycle contracts | 46323519419 | success | ubuntu-26.04, macos-26-arm64, windows-2025-vs2026 | audio-ui: 68 tests on each host; web export on ubuntu. The workflow itself says mic and device runtime E2E is still required. |
| 141536922925 brand-and-rebrand | 46323522098 | success | ubuntu-26.04 | Brand tooling tests. |
| 141536923103 rebranded-ios-build | 46323522098 | success | macos-26-arm64, Xcode 26.6 | Rebranded simulator app, BUILD SUCCEEDED. Not launched. |
| 141536923153 rebranded-android-build | 46323522098 | success | ubuntu-26.04 | `:app:assembleDebug` BUILD SUCCESSFUL. Not launched. |
| 141536931828 ios-native-build | 46323524706 | success | macos-26-arm64, Xcode 26.6 | Audio lab for iOS Simulator, BUILD SUCCEEDED. Not launched. |
| 141536932001 android-native-build | 46323524706 | success | ubuntu-26.04, NDK 27.1.12297006 | Audio lab `:app:assembleDebug` BUILD SUCCESSFUL. Not launched. |
| 141536940867 v1-gates | 46323527310 | success | ubuntu-26.04 | `validate-v1.test.mjs` passed; `validate-v1.mjs --version 1.0.0-rc.1` reported candidate, 1 of 8 in-scope gates passed, 1 descoped. |
| 141536940943 v1-component-scope | 46323527310 | success | ubuntu-26.04 | `derive-v1-component-scope.mjs --check`: the committed 58-row set matches the derivation. |
| 141536940673 radius | 46323527310 | success | ubuntu-26.04 | Radius and token-mirror checks. |

### Native runtime artifacts

The seven-studio flow writes JUnit results, screenshots, accessibility trees,
OS-sandbox file hashes and `runtime-proof.json` into these artifacts. None was
downloaded, so their contents are not checked here. The log shows only that the
harness, which fails on any missing pass, file or screenshot, exited 0.

| Artifact | Size (bytes) | sha256 (as GitHub lists it) |
|---|---|---|
| `forge-consumer-ios-runtime-attempt-1` | 212227122 | `c6a3a567602135a2b86c6a9abe6a9d2929aa06b2a8125d0353fb87b46201aa2a` |
| `forge-consumer-ios-compile-attempt-1` | 30399865 | `63f53f08b1804c63bae27487a8536e09ccbe9e959eeff5897b5cc7a8c092d59a` |
| `forge-consumer-android-runtime-attempt-1` | 6343224 | `ad6c8abef9220dbd8f32f01bedb4b65c06e1472be92f2c7aff2d457236a2592f` |
| `forge-consumer-android-compile-attempt-1` | 118745563 | `deb77ba67e28f12999074f4d0de3cc20a326bf7f85a3b0cec1c80e915dd72f30` |
| `forge-candidate` | 139361727 | `8603f6cb6facf5625fbf71fd4d956a29a50607f144e7b2b8f3685b9251ca9b37` |

`forge-clean-consumer.yml` keeps these artifacts for 14 days (`retention-days: 14`).
They had expired by 2026-12-23.

## What each run proves

- **CI (46311971716).** The whole Rust workspace and every TypeScript package
  pass on Linux x86_64 at 680346e, nf-sys included. RAW decode of a real DNG
  through LibRaw works at a recorded commit for the first time.
- **Ignition v1 shared host (46323513546).** The C ABI header the C++ host
  compiles against is byte-identical to the one nf-sys exports, and a real C++
  session links to the Rust staticlib and round-trips on Linux.
- **Forge clean tarball consumer (46323508102).** A consumer app installed
  only from the eight candidate tarballs builds in Release for iOS Simulator
  and Android. Installed on a simulator and an emulator, it runs Prism,
  Cadence, Splice, Folio, Pitch, Tally and Quill through real OS touches: open,
  edit, save NFD1 bytes, reopen on a fresh host, undo and redo, malformed
  restore rejected, then relaunch the process and reopen the saved document.
  This is the strongest native runtime receipt Forge has, and the first at a
  master commit.
- **Cadence native consumer, audio lab, app identity (46323510697,
  46323524706, 46323522098).** The example, audio lab and rebranded apps
  compile for iOS Simulator and Android. Nothing launched in these runs.
- **Studio layout, editor controls (46311971720, 46311971782).** Web: Metro
  exports for ios, android and web; studio-preview runs every engine kind in
  Chromium 151 against nf-cli; 508 editor-controls tests in Chromium.
- **Media UI, audio UI (46323516400, 46323519419).** Source and contract tests
  on Linux, macOS and Windows hosts, plus a web export. These hosts are Node
  hosts, not desktop app targets.
- **v1 readiness, completion ledger (46323527310, 46311971849).** The gate file
  and `compatibility.v1.json` validate (every claim has a receipt at a full
  commit). The 58-row D2 scope matches its derivation. Both ledgers verify.

## F7 coverage map

| F7 surface | Receipt at 680346e | Kind | Gap |
|---|---|---|---|
| Rust engines | 46311971716 (and 46311971720 rust-session-contracts) | Linux x86_64 tests | macOS, Windows and on-device Rust test runs NOT RUN. |
| C ABI | 46323513546, plus nf-sys in 46311971716 | Linux header check, tests and C++ link | macOS, Windows and QNX hosts NOT RUN. |
| iOS native app | 46323508102 (runtime), 46323510697, 46323524706, 46323522098 (build) | iOS simulator, iPhone 18 Pro type | Physical iPhone and iPad NOT RUN. Photo, Motion, Design, Draft and Scene not in the flow. |
| Android native app | 46323508102 (runtime), 46323510697, 46323524706, 46323522098 (build) | Android 15 x86_64 emulator, 320x800 | Physical Android NOT RUN. arm64 runtime NOT RUN at this commit. Same five studios not in the flow. |
| Web | 46311971720, 46311971782, plus web exports in 46323516400 and 46323519419 | Chromium 151 on Linux, automated | Safari, Firefox and mobile browsers NOT RUN. All-studio web acceptance with review NOT RUN. |

### Against D2's scope

D2 asks for accepted ios, android and web evidence for each of the 58 rows in
[`docs/completion/v1-component-scope.json`](../../../completion/v1-component-scope.json)
(A-12 through N-21). These runs test studios, engines and component suites.
None is a per-row acceptance receipt with review, so **none of the 58 rows
gains accepted ios, android or web evidence here**:

- ios and android: the seven-studio flow renders the rows those studios
  render on a simulator and an emulator, but it asserts studio actions, not
  each row's behaviour. Rows only the labs render (audio lab, media lab) ran
  in no simulator or emulator at all. Their native builds compiled.
- web: the 508 editor-controls tests and studio-preview integration cover
  many of the same Tron components in Chromium, but no mapping from test to
  row exists. N-21's web drag transport maps to no row (D4) and stays NOT RUN.
- macos, windows, visionos, quest and pico stay NOT RUN, post-v1, for every
  row (D2).

These receipts are inputs to row acceptance at the final candidate. They do not
replace it.

## NOT RUN

- Physical iPhone, physical iPad and physical Android phone or tablet: no
  device farm in CI.
- iPad windowed mode (F8 item 6, moved from F5 by D1), Stage Manager, split
  view and resizing. No iPad simulator ran.
- VoiceOver, TalkBack and every other screen reader or assistive technology.
- Photo, Motion, Design, Draft and Scene on iOS or Android at 680346e. The
  Maestro flow covers the seven studios only. The last all-12-engine native
  probes are W31 at `313973f` and W32 at `ad2696e`.
- Android arm64 runtime at 680346e (the emulator image is x86_64).
- Telemetry, decoder, player, encoder, speech, microphone and audio-output
  providers on any device.
- Pen, stylus, drag, physical fold or hinge, and hardware keyboard input.
- Safari, Firefox and mobile browsers. Web ran in Chromium on Linux only.
- Rust tests and the C ABI on macOS, Windows and QNX hosts. Desktop app targets
  are out of v1 (D1).
- folio-render with pdfium loaded, proven by a log. CI set
  `FOLIO_PDFIUM_LIBRARY`, but the tests print their skip notice to stderr, which
  cargo hides for passing tests, so the log cannot show that pdfium loaded. It
  stays `not-verified`.
- WASM at this commit.
- Independent source, runtime and visual review of the runtime artifacts, and
  any download of them (blocked here).
- The final candidate commit. Every receipt here is at 680346e.

## Changes recorded with this evidence

- `compatibility.v1.json`: 680346e receipts added to rust-engines, rust-c-abi,
  nf-cli-package-suites, react-native-ios and react-native-android (build and
  runtime), web and raw-decode. No status changed. The raw-decode "real-fixture
  decode at a recorded commit" NOT RUN entry is removed because 46311971716 is
  that receipt. "At the final candidate" NOT RUN entries are added.
- `docs/ROSTER.md` Transport status: the same receipts, so the two files agree.
- `docs/release/v1-readiness.json`: one dated sentence on F7's `statusReason`.
  Status stays `in-progress`.

## Re-run at the final candidate

After the set of PRs that makes up the candidate has merged to master:

1. Confirm the candidate SHA and that nothing else merged after it:
   `gh api repos/mikevocalz/nitro-forge/commits/master --jq .sha`.
2. Print the list:
   `node tooling/release/dispatch-f7-receipts.mjs --ref master --sha <candidate sha>`.
   It exits 1 if a listed workflow is missing or has lost its trigger. Its
   tests: `node --test tooling/release/dispatch-f7-receipts.test.mjs`.
3. Check that the push runs (CI, studio layout, editor controls, adaptive
   layout) exist at the candidate. CI has no `workflow_dispatch`, so if it is
   missing, it can only be rerun from its push run.
4. Dispatch each `dispatch` entry once while master is still the candidate.
   A dispatch on a branch runs at the branch's current head, so a merge during
   the window moves the commit.
5. Check that every run's `head_sha` is the candidate before using it.
6. Rerun a failed job once only for a plain infrastructure cause (DNS, runner
   loss). Treat any other failure as a finding.
7. Write a new evidence folder for the candidate and repoint the
   `compatibility.v1.json` and `ROSTER.md` receipts at it. Leave physical
   devices NOT RUN unless a device receipt exists.
8. Run `node tooling/validate-v1.mjs --version 1.0.0-rc.1`,
   `node --test tooling/validate-v1.test.mjs`,
   `node tooling/verify-completion-plan.mjs` and
   `node tooling/derive-v1-component-scope.mjs --check`.

Stop and do not record F7 evidence for rc.1 if: any run is not at the candidate
SHA, the native flow fails on either platform, or `validate-v1` reports
`invalid`.
