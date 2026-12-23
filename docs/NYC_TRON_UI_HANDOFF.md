# NYC-Tron UI and Nitro Forge: package handoff

## Current pin: NYC-Tron v2.0.0-alpha.1, 2026-12-21

`tooling/nyc-tron.json` selects the published NYC-Tron release
[`v2.0.0-alpha.1`](https://github.com/mikevocalz/NYC-Tron-UI/releases/tag/v2.0.0-alpha.1),
tag commit `749a8ab7411b6f490c0c4769d8923807e6595af9`. The release has
21 archives and `SHA256SUMS`
(SHA-256 `849270469829b25d8ef131efc98472b039235fd0e4c2de5544d75c9641d6ca08`).
Forge consumes seven: ui, core, expo-controls, reserved-regions,
platform-services, native-controls and hardware-keys. Every `@nyc-tron/*`
reference in the workspace manifests uses the release download URL
`https://github.com/mikevocalz/NYC-Tron-UI/releases/download/v2.0.0-alpha.1/<archive>`,
and both lockfiles (root and `examples/native-cadence`) resolve those URLs.
Each archive's SHA-256 in the pin was checked against the release's
`SHA256SUMS` before the pin changed; `node tooling/verify-nyc-tron-pin.mjs
--download` re-checks them.

The tag contains the previous integration commit `6c944e66` (below) and 108
later Tron commits. It does not contain Tron `cd3d72c6` (2026-12-15: fold
geometry for overlapping separators and `Select` scrolling), which landed on
Tron `main` after the tag; Forge picks it up with the next Tron release.

Changes Forge absorbed: Tron's `Button` now sets its 44-point minimum in
`style` (`minHeight`) instead of a `min-h-11` class, so the editor-controls
pairing render test checks the style. The `@nyc-tron/ui` export map is the
same 169 subpaths as the integration archives.

## Previous integration pin, 2026-12-09

Forge consumed seven packages from NYC-Tron's integrated v2 commit `6c944e66dfe7686324aa7fca9bd95ad0db1db5ff`. Upstream CI identified these packages as `1.0.0-rc.3`, built from the unreleased branch `v2/integrated-verification-20261204`. Forge served copies of the CI archives from a Forge commit (`a0d523fe`, branch `artifacts/nyc-tron-v2-6c944e66`) that was never on `master`. The 2026-12-21 repin above replaced them with a published release.

## Independent library and application acceptance, 2026-11-22

NYC-Tron UI is an independently released UI library. Forge consumes it through
`tooling/nyc-tron.json`; Tron never imports, waits on or is gated by Forge.
General components and professional controls remain public library APIs.
Forge owns its application component program and per-platform acceptance in F7.

The adopted [library progress ledger](completion/library-progress.json) and
[validator](../tooling/verify-component-program.mjs) preserve the original
canonical rows and the separately counted five window-control additions.
[Source provenance](completion/library-progress-source.json) pins the original
Tron records. The [completion ledger](completion/components.json) retains its
own `completion`, gate and platform fields; those values are distinct from
`acceptance` in the adopted record. No status changes during the handoff.

Forge retains all eight required platforms for its program: iOS, Android, web,
macOS, Windows, visionOS, Quest and PICO. Acceptance must identify the exact
consumer release selected by the pin, then `v1.0.0-rc.2`; the adoption's
historical source revision is provenance, not new release acceptance. Tron's
library stability or platform tiers do not waive Forge's application evidence.
The pin remains unchanged until a separately reviewed release-pin PR.


## Previous release pin, 2026-11-13

`tooling/nyc-tron.json` now selects NYC-Tron
[`v1.0.0-rc.2`](https://github.com/mikevocalz/NYC-Tron-UI/releases/tag/v1.0.0-rc.2)
at `0e09d3be8263b3dbb2eab1a78e5dd66b83b68e44`. The published release has
sixteen archives and `SHA256SUMS`; Forge consumes seven: ui, core,
expo-controls, reserved-regions, platform-services, native-controls and
hardware-keys. All 26 dependency references across fourteen manifests use
those exact release URLs. The SHA-256 of the published checksum manifest is
`3a44d1bc5b50df8de783010badaf543cac6495fd746d8acd333b1e0be197d3e7`.
Each consumed archive was checked against that manifest before its pin changed.

The rc.2 repin is under review. It does not establish Forge native/browser
acceptance, complete F2's later stable `1.0.0` repin or authorize Forge v1.
The implementation and exact validation limits belong in the F2 evidence
[receipt](release/evidence/2026-11-13-6dd7e71/f2-rc2-repin.md). The older checkpoints below retain their original versions and scope.

## Editor controls moved to Forge, 2026-11-28

The owner decided that NYC-Tron UI ships only general app UI and never
depends on Forge, and that Forge owns its editor controls. The controls that
NYC-Tron UI shipped under `packages/ui/src/components/forge/` moved unchanged
(NYC-Tron commit `5a1ea4db`) to `packages/editor-controls` in this repository,
package `@nitro-forge/editor-controls`. Forge still consumes NYC-Tron's
general UI (buttons, tabs, menus, gestures, stores, styles, shell inputs) from
the pinned release.

| Old import | New import |
| --- | --- |
| `@nyc-tron/ui/components/forge/inputs/precision` | `@nyc-tron/ui/components/shell/precision` |
| `@nyc-tron/ui/components/forge/inputs/precision-scrubber-model` | `@nyc-tron/ui/components/shell/precision-scrubber-model` |
| `@nyc-tron/ui/components/forge/inputs/PrecisionScrubber` | `@nyc-tron/ui/components/shell/PrecisionScrubber` |
| `@nyc-tron/ui/components/forge/<path>` (everything else) | `@nitro-forge/editor-controls/<path>` |

A package that imports the controls lists
`"@nitro-forge/editor-controls": "workspace:*"`. Nothing in Forge may import
`@nyc-tron/ui/components/forge/*`; `node tooling/verify-nyc-tron-pin.mjs`
reports any such import by file and line.

The previous rc.2 release required an export-map patch to expose the 20 helper paths. The v2 archives supply those exports directly.

The sections below are records of earlier releases and keep the
`components/forge/` paths that were current then.

## One component source

Historical alpha.2 checkpoint:

The [NYC-Tron-UI](https://github.com/mikevocalz/NYC-Tron-UI) repository owns
every reusable cross-app UI control, basic and professional, under
`packages/ui/src/components/`. NYC-Tron-UI `main` holds the packages and
ships them as GitHub Releases. Forge pins
[`v0.1.0-alpha.2`](https://github.com/mikevocalz/NYC-Tron-UI/releases/tag/v0.1.0-alpha.2)
(commit `ff08d05`, 2026-11-05), which ships eight tarballs plus `SHA256SUMS`;
Forge uses `@nyc-tron/core`, `geometry`, `ui`, `panes`, `native-controls` and
`expo-controls`. The first release, `v0.1.0-alpha.1` (`2e16fee`), cannot be
used for iOS: its `native-controls` imports `ExpoUI`, which Expo SDK 58's
SwiftPM build of a pure-Swift module cannot resolve (fixed in `d4f350a`). Every package is still marked
`"private": true` and none is on npm, so Forge installs them by release URL.
No NYC-Tron package has a validated native production build yet.

Some subpaths in the alpha.2 `@nyc-tron/ui` exports map (the `components/forge/*`
entries are now `@nitro-forge/editor-controls/*`, see the next section up):

```text
Consumer (Moyo, NYC-MON, Forge, other)
  ├── @nyc-tron/ui/components/Button
  ├── @nyc-tron/ui/components/NavigationRail
  ├── @nyc-tron/ui/components/forge/WaveformLane
  ├── @nyc-tron/ui/components/forge/NativeSeekBar   (needs the optional @expo/ui ^58 peer)
  ├── @nyc-tron/ui/components/forge/ColorChannels   (needs the optional @expo/ui ^58 peer)
  ├── @nyc-tron/ui/components/forge/SpreadsheetGrid
  ├── @nyc-tron/ui/components/data/DataTable
  ├── @nyc-tron/ui/components/forge/inputs/InstrumentKnob
  ├── @nyc-tron/native-controls/ArcKnob            (SwiftUI / Compose; needs @expo/ui ^58 and expo >=58.0.21)
  └── @nitro-forge/cadence, @nitro-forge/prism, ...  (document engines)
```

**Forge imports NYC-Tron UI. NYC-Tron UI never imports Forge.** An app that
needs a standalone transport control does not depend on the Rust audio editor.
Professional controls take controlled values and callbacks. They do not own
persistence, file I/O, engine state or undo.

## Depending on a release

`tooling/nyc-tron.json` is the single pin: the release tag, the commit it
was cut from, and for each package the tarball URL and its sha256 from
`SHA256SUMS`. A Forge package or app depends on NYC-Tron by putting that
exact URL in `package.json`:

```json
"@nyc-tron/ui": "https://github.com/mikevocalz/NYC-Tron-UI/releases/download/v2.0.0-alpha.1/nyc-tron-ui-2.0.0-alpha.1.tgz"
```

Then run `pnpm install` so the lockfile records it, and check the pin:

```sh
node tooling/verify-nyc-tron-pin.mjs             # manifests and lockfiles agree with the pin
node tooling/verify-nyc-tron-pin.mjs --download  # also re-hash every release asset
```

The script fails on any `@nyc-tron/*` specifier that is not the pinned URL,
on a lockfile entry resolved from somewhere else, and with `--download` on a
tarball whose sha256 no longer matches. pnpm 12 records SHA-512 integrity for
these URL tarballs; the `--download` run in CI independently verifies the
release's SHA-256 pins and published checksum manifest.

To move to a new release, update `tooling/nyc-tron.json` from the new
`SHA256SUMS`, change the URLs in each `package.json`, reinstall each
workspace that uses them and rerun the check.

Current consumers:

- `packages/cadence` has `@nyc-tron/ui` as a devDependency for one reason:
  `tests/nyc-tron-props.typecheck.ts` checks Cadence's knob bindings against
  the released `InstrumentKnob` props. Cadence's runtime and public types do
  not import NYC-Tron, so Cadence installs without it.
- `examples/native-cadence` installs `@nyc-tron/ui` and
  `@nyc-tron/native-controls`. It is a separate pnpm workspace (Expo 58,
  RN 0.88, Nitro v1 alpha) that joins `packages/ignition` and
  `packages/cadence` from source, so the root workspace and its Expo 54
  example never resolve Expo 58 native packages.

Peers: `@nyc-tron/ui` needs `react` 19 and `react-native` 0.88, with
`@expo/ui`, `zustand`, `@tanstack/react-table` and
`react-native-gesture-handler` as optional peers. `@nyc-tron/panes` peers on
`@nyc-tron/core` and `@nyc-tron/expo-controls` peers on `@nyc-tron/ui`, so
install those pairs together. The app must provide the peers itself. The
Cadence example's bundle check (`tooling/native/check-bundle-singletons.mjs`)
fails CI if Metro bundles a second React, React Native, Nitro, Zustand,
`@expo/ui` or NYC-Tron copy, or a NYC-Tron package that did not come from a
release tarball.

## Developing against a NYC-Tron checkout

To try an unreleased NYC-Tron change in a Forge app without publishing a
release, point Metro at a local checkout:

```js
// metro.config.js
const { withNycTronDevLink } = require("../../tooling/nyc-tron-metro.cjs");
module.exports = withNycTronDevLink(config, { projectRoot: __dirname });
```

```sh
NYC_TRON_ROOT=../NYC-Tron-UI pnpm exec expo start
```

With `NYC_TRON_ROOT` unset the helper returns the config unchanged and the
tarballs are bundled. With it set, the checkout joins `watchFolders`,
`@nyc-tron/*` imports resolve through each checkout package's exports map,
and `react`, `react-native`, `@expo/ui`, `zustand`, `@tanstack/react-table`
and `react-native-gesture-handler` always resolve to the app's own copies.
The helper chains any resolver already in the config. `pinToApp` from the
same file applies the singleton pin without a checkout; the Cadence example
uses it for the Forge source packages and Nitro.

Limits of the dev-link:

- NYC-Tron exports built `dist/` files, so run `pnpm build` (or a `tsc -w`
  build) in the checkout package you are editing.
- It changes only the JS bundle. Native code (the SwiftUI and Compose views
  in `@nyc-tron/native-controls`) still comes from the installed tarball
  until the app is rebuilt against the checkout.
- TypeScript in the app still checks against the installed tarball types.
- Never commit a `link:` or `file:` NYC-Tron dependency or a checkout path.
  CI installs only the pinned release.

## Package selection

| App capability | Forge dependency | UI import (release `v0.1.0-alpha.2`) |
| --- | --- | --- |
| Drawing / imaging | `@nitro-forge/prism` | `components/forge/graphics/` planned, not extracted |
| Music / recording | `@nitro-forge/cadence` | `.../forge/WaveformLane`, `.../forge/inputs/InstrumentKnob`, `@nyc-tron/native-controls/ArcKnob`; mixer and EQ controls not extracted |
| Video | `@nitro-forge/splice` | `.../forge/NativeSeekBar`; timeline not extracted |
| Color | any editor | `.../forge/ColorChannels` (RGBA), `.../forge/color/HsvPicker` |
| Word documents | `@nitro-forge/quill` | Document controls not extracted |
| Grids | `@nitro-forge/tally` | `.../forge/SpreadsheetGrid`, `.../data/DataTable` |
| Slides | `@nitro-forge/pitch` | Slide/canvas controls not extracted |
| PDF | `@nitro-forge/folio` | Annotation controls not extracted |
| Full Nitro Forge suite | All seven editors plus `@nitro-forge/ignition` | Each screen imports only the UI modules it uses |

`@nitro-forge/ignition` is the engine host. It is a dependency of the engine
integration, not of every UI component. A per-editor package may ship an
adapter for convenience only if it does not copy UI source or pull all seven
editors into each consumer.

NYC-Tron-UI `docs/COMPONENT_OWNERSHIP.md` is the authoritative
inventory and status table. Update it, not this file, when a component moves.

## Forge PR mapping

- Forge #25 and #26: seek bar, waveform lane and RGBA channel controls.
  The release holds the extracted `WaveformLane`, `NativeSeekBar` and
  `ColorChannels`. Remove the Forge copies only after consumer integration
  tests and review.
- Forge #35: PCM waveform source. `WaveformLane` is the UI target; the WAV
  decoding stays in Forge.
- Forge #34: HSV picker. Extracted by NYC-Tron PR #21 and in the
  `v0.1.0-alpha.2` release as `components/forge/color/HsvPicker`.
- Forge #32: Forge 2046 precision scrubber, gestures and instrument system.
  `PrecisionScrubber` and `DragGrabHandle` are extracted (NYC-Tron PR #23) and
  in the release. Editor orchestrators, undo and document commands stay in
  Forge.
- Forge #15 and #18 to #20: whiteboard, ink and Muse BLE. Hardware-native and
  engine work stays in Forge; the reusable UI surfaces move to NYC-Tron
  (`components/forge/ink/` is planned).
- Forge #21: icon catalog. Reusable glyph rendering moves to a separate
  NYC-Tron export (`components/icons/` is planned). Keep the Rive runtime and
  asset limits.
- Forge #5: studio navigation and workspace. `@nyc-tron/core/navigation`
  defines the shell policy: a collapsible left drawer on Windows and a
  right-hand rail on Android foldables. The native Windows `NavigationView`
  adapter is not implemented. Each app owns route selection, pane intent and
  session state.
- Forge #39: Tally spreadsheet windows. `SpreadsheetGrid` is the UI target.
- Forge #40 and #43: Cadence instrument bindings and the native editor
  session. `InstrumentKnob` and the native `ArcKnob` consume Cadence's
  adapter; `examples/native-cadence` installs both from the release.
- Forge mixer/MIDI adapter (`@nitro-forge/cadence/editor-adapter`) and the
  note ops in #51: `MixingConsole`, `PanControl`, `SoloMuteButtons`,
  `TempoAndMetronome`, `MIDIPianoRoll`, `MIDIVelocityLane`, `StepSequencer`
  and the `WaveformLane` viewport are NYC-Tron PR #41, released in
  `v0.1.0-alpha.2` together with `LevelFader`. `tests/nyc-tron-props.typecheck.ts`
  checks the mixer, tempo, piano roll, velocity lane and step sequencer
  bindings against the released props. The metronome switch stays unbound
  until Cadence has audio output.
- Forge #7 and #23: npm distribution must keep per-package installation and
  native compatibility, not bundle every editor into one runtime.

## Moyo and NYC-MON themes stay distinct

Moyo keeps its Tailwind v4/Uniwind tokens for neubrutalist buttons and cards.
NYC-MON keeps its NeonBlade port and day/night theme. NYC-Tron components
accept `className` and an `unstyled` switch, so an app can supply its own full
Tailwind recipe instead of fighting the default classes. Native controls take
the `TronTheme` semantic resources from `@nyc-tron/core`. Native
WinUI, AppKit, SwiftUI and Compose adapters can only map values those OS
controls expose; they cannot honor arbitrary CSS.

The `@nyc-tron/ui` root entry must never import an app's `@acme/theme`, and a
generic Button must not pull in Viro, Skia, Nitro, Fishjam, React Vision or the
Forge engines.

## Migration requirements

1. Extract the component and its behavior tests into NYC-Tron first.
2. Check native interface and version compatibility: Expo SDK 58 / RN 0.88
   versus Spark SDK 55 / RN 0.83, and Nitro v1 only after a Hermes/JSI ABI test.
3. Add a typed import bridge in the specific Forge package without replacing
   its other APIs. Keep semver and tree-shaking.
4. Test styling, accessibility, performance and editor command round trips in
   a real consumer app on supported devices.
5. Remove the duplicate Forge UI source only after parity. Do not mass-merge
   draft PRs, and do not rewrite the Rust engines to get UI extraction done.

This handoff is an architecture contract. Existing Forge apps and native
builds have not migrated, and most components listed above are still
unextracted.

## Studio preview wiring status (2026-11-11)

Pinned release at the time: `v0.1.0-alpha.4`. Checked against the NYC-Tron-UI PR #54 head
(`d5207cc7`, branch `codex/complete-all-components`).

Wired in `apps/studio-preview` (Splice surface):

- D-21 `RollSlipSlideControls` -> `rollEdit`, `slipClip`, `slideClip`. The tool
  also drives drag editing on the clip lanes.
- D-18 `TrackHeaders` (inside `OverlayAndEffectsTrackStack`) -> `setTrackFlags`.
  Already mounted; its handler now goes through `spliceTrimHandlers`, which has
  a test.

Deferred, with the blocker named:

| Row | Component | Engine op (verified in `docs/ENGINE_OPS.md` and `packages/*/src`) | Blocker |
| --- | --- | --- | --- |
| D-13 | `LoopRangeBar` | Splice `setLoopRange` / `clearLoopRange` (adapter `setLoopRange`) | The bar always renders a player "Loop playback" switch (`onLoopingChange` is required) and the Splice surface has no transport, so the switch would do nothing. Unblocks when a transport exists or NYC-Tron-UI renders the switch only when `onLoopingChange` is passed. |

The nine rows that `alpha.4` did not ship are covered in the next section.

## Studio preview rows against NYC-Tron-UI v1.0.0 (2026-11-11)

Component props were read from NYC-Tron-UI `main` at `11c1ce8` (the source of
`v1.0.0`, whose `packages/ui/package.json` exports all nine paths). Ops were
checked in `packages/{tally,prism,cadence}/src/index.ts` and
`docs/ENGINE_OPS.md`. The app pins `v1.0.0-rc.1` (`tooling/nyc-tron.json`),
which ships all nine paths, and the `.tsx` files that import them typecheck
against it. The engine logic lives in plain modules with node tests that do not
import the UI package: `tally-rows-wiring.ts`, `prism-eyedropper-wiring.ts` and
`cadence-gain-wiring.ts` under `apps/studio-preview/src`.

Wired:

| Row | Component | Engine ops | Where | Notes |
| --- | --- | --- | --- | --- |
| I-12 | `SortFilterHeader` | `sortRange`, `getFilters`, `setFilter`, `clearFilter`, `evaluateFilters` | Tally, "Sort and filter" tab, over the grid selection | Operator and operand map to COUNTIF criteria (`=`, `*x*`, `>n`, `<n`, `""`, `<>`; wildcards escaped with `~`). A changed filter sets the new rule, then clears the old one: two undo entries, because Tally has no filter update op. `sortRange` is destructive, so removing the last sort key is refused with a pointer to Undo. The grid does not hide rows (SpreadsheetGrid v1.0.0 has no hidden-row prop), and the pane says so. |
| I-04 | `NameBox` | `listNames` | Tally, "Selection" tab | Lists names bound to the active sheet. Navigation sets the grid selection and calls no op. NameBox has no define callback, so `defineName` stays unused. |
| I-11 | `ValidationDropdown` | `validateCell`, `getCell`, `setCell` | Tally, "Selection" tab, focus cell | Shown for `list` rules; `number` and `text` rules show their pass state as text. `allowOther` is off and `allowBlank` on (Tally reports a blank cell valid under any rule). Values starting with `=` are refused because `setCell` would store a formula. The dropdown picks a value; it does not author rules, so `setValidation` stays unused. |
| I-07 | `FillHandleAndAutoFill` | `fillRange`, `fillSeries` | Tally, `AutoFillModePicker` in the "Data" tab; grid `onFillRange` | The overlay itself is not mounted: SpreadsheetGrid already draws the fill handle from the same `fill-handle` planner, and a second handle would duplicate it. Modes offered: `copy` (`fillRange`) and `series` (`fillSeries`, step inferred). `formulas` is not offered because `fillRange` already shifts relative references. |
| C-11 | `EyedropperTool` | `samplePixels`, `setColors` | Prism, "Colors" tab | One source, the flattened composite. Profile id `prism-rgba8`, since Prism has no ICC handling. Apply writes the active foreground or background slot. A sample from an older render generation is refused. |
| E-14 | `VerticalFader` | `setTrackGain` | Cadence, track section of the effects and MIDI tabs | Linear gain 0..1 maps to track `volume` 0..1. |
| I-15 | `PivotFieldList` | `listPivots`, `insertPivot`, `updatePivot`, `refreshPivot`, `getRange` | Tally, "Pivot" tab | F3 option B (`docs/proposals/F3-deferred-rows.md`). "Use selection as pivot source" sets the source; the host keeps a draft until the spec has a value slot, then calls `insertPivot` with the output one empty column right of the source. Later assignments are one `updatePivot` each. A filters assignment is `{field, values: []}`, which Tally reads as All; there is no value picker, so a filter does not narrow the pivot yet. Removing the last value slot is refused. Refresh is its own button and undo step. Fields are labelled by sheet column; text columns only count. Wiring in `tally-pivot-wiring.ts`, panel in `tally-pivot-panel.tsx`. |
| E-35 | `BeatDetectionMarkerLane` | `detectBeats` (`sensitivity`), `addMarker`, `addMarkers`, `updateMarker`, `removeMarker`, `listMarkers` | Cadence, Analysis, "Beat markers" tab | F3 option B. Sensitivity is host state passed to `detectBeats` (0.5 is the original threshold). A run detects over the first 30 seconds of the master at 48 kHz and stores onsets not already marked with one `addMarkers` call, so each run is one undo step. Lane movement maps to marker ticks (`seconds * ppq * bpm / 60`) at 30 fps; name, note and length edits preserve sub-frame position ticks. Cancellation during analysis skips the marker write. Once the atomic `addMarkers` write starts, it completes and the UI reports the actual added count, even if cancellation arrives while it is in flight. There is no transport, so seek moves the lane's own playhead, where Add marker puts one. Wiring in `cadence-beats-wiring.ts`, lane in `cadence-beat-lane.tsx`. |
| B-11 | Layer blend model (`layer-blend-model`) in `MenuButton`; opacity on Forge's `PrecisionScrubber` | `setLayerBlend`, `setLayerOpacity` | Prism editor, Layers panel, above the layer list (`packages/studio-workspace/src/prism-editor.tsx`), in every host of the editor | Decision D7, 2026-11-23 (`a5634ed`), replacing the whole-component mount from `80e5934`. The blend mode is Tron's `MenuButton` with items built from the B-11 model catalogs (`prismBlendMenuItems`); "Straight alpha" is text under the mode label, from the one-entry alpha catalog of decision D5, so Premultiplied is never offered. One compositing space, "Prism RGBA" (encoded), holds all 13 modes. Opacity is Forge's `PrecisionScrubber` with its pre-B-11 props: `forcedColors`, step 1, `targetSize` from the density scale, label "Layer opacity". `prismBlendCommand` takes a mode or percent change, checks it with Tron's `validateLayerBlend` or `layerOpacityFromPercent` before any engine call, and returns one `setLayerBlend` or one `setLayerOpacity` (one undo step) for the editor's layer-command path. LayerStack row opacity drags are unchanged. Catalogs and commands in `packages/studio-workspace/src/prism-blend.ts`. Captures: `docs/release/evidence/2026-11-23-a5634ed/`. Superseded: `2026-11-23-80e5934/` and `2026-11-23-61ce1b2/`. |

None of the nine rows is deferred.

### B-11 follow-ups for NYC-Tron (not Forge changes)

To raise on NYC-Tron-UI against `v1.0.0-rc.2`. Forge works around the first
three by not mounting `LayerBlendAndOpacity` (decision D7); it can go back to
the whole component once a Tron release fixes them and the pin moves.

1. `LayerBlendAndOpacity` does not forward `forcedColors` to its inner
   `PrecisionScrubber`. Under forced colours (Windows High Contrast) the
   opacity track renders blank. Reproduced in headless Chromium 1243 with
   `emulateMedia({ forcedColors: 'active' })`: no tick in the track opts out
   of forced-colour adjustment (`verify-prism-blend.mjs`, run before `a5634ed`).
2. It hardcodes `step={.0001}` on the inner scrubber. Each "−"/"+" press,
   arrow key or screen-reader increment moves opacity 0.0001 %: two presses
   from 100 % read `99.9999%` in the same run. It should take a `step` (or an
   opacity scrubber props object).
3. It does not forward `targetSize`, so a comfortable-density host cannot
   give the scrubber its 48 pt targets.
4. `MenuButton` draws no chevron and no border (`min-h-11 min-w-11
   items-center justify-center rounded-control` only), so the blend mode
   menu reads as plain centred text. Forge passes `className="border
   border-border px-3"`; there is still no chevron to say it opens a menu.

`docs/COMPONENT_OWNERSHIP.md` on NYC-Tron-UI `main` does not list these nine
components yet; its "Eyedropper / canvas sampling" row still reads "NOT
EXTRACTED".
