# Changelog

All notable changes to Nitro-Forge are recorded here. The format follows
[Keep a Changelog 1.1.0](https://keepachangelog.com/en/1.1.0/). Release
versions will follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

No version has been released. Everything below is on `master` and counts
toward v1. The v1 gates and their state are in
[docs/release/v1-readiness.json](docs/release/v1-readiness.json); most are not
passed yet.

## [Unreleased]

### Added

- A README for every public package, each with an install section, entry
  points and a usage example that CI runs against the real engine
  (`pnpm run test:readme-examples`, `.github/workflows/readme-examples.yml`).
- `CONTRIBUTING.md`, `SECURITY.md`, this changelog and `.github/CODEOWNERS`.
- `@nitro-forge/editor-controls`: the editor controls moved unchanged from
  NYC-Tron UI's `components/forge` into Forge, and every Forge package and app
  now imports them from here (#95). They compile under Forge's strict
  TypeScript flags (#96).
- The v1 gate file (F1 to F9) and `pnpm run validate:v1`, which fails a stable
  release until every gate has evidence, a full commit and a reviewer.
- Brand manifests for every app, one icon family for the suite and each studio,
  and a rebrand test. `apps/example` builds the suite or one studio with
  `FORGE_BRAND=<id>` (#79).
- A `cargo audit --deny warnings` CI job (#83).
- Tally accepts a pivot filter with no values as All. Cadence `detectBeats`
  takes a sensitivity and returns tick markers (#81).
- `pnpm run check:packages` packs Ignition and the seven engines with
  `pnpm pack`, checks each tarball and writes `SHA256SUMS`; the release
  packages declare `files` and the MIT license (#94).
- cargo-fuzz targets for every untrusted-file importer, run in CI by
  `.github/workflows/fuzz.yml` (#106).
- One `ci-required` check over an unfiltered CI workflow (#98).

### Changed

- Dependency baseline: Nitro `1.0.0-alpha.nightly.136.gdb81de61bd32`, pnpm
  12.18.0, Expo 58.0.24.
- Forge consumers pin NYC-Tron UI `v1.0.0-rc.2` release tarballs, checked
  against their published SHA-256 and SHA-512 (#85). A patch adds the twenty
  export-map entries rc.2 lacks until the next Tron release.
- Forge consumers pin the published NYC-Tron UI `v2.0.0-alpha.1` release
  (tag commit `749a8ab7`) instead of `1.0.0-rc.3` archives built from an
  unreleased integration branch and served from a Forge commit that is not on
  `master`. `tooling/nyc-tron.json` records the tag, the release's
  `SHA256SUMS` and its own SHA-256.
- The root README lists the release set, the deferred packages, the supporting
  packages and the apps, and says that `createNitroHost()` is native only;
  Node code uses `CliHost` from `@nitro-forge/ignition/cli`.
- Forge's corner radii come from the `forgeRadius` tokens (`sm` 4, `md` 6),
  enforced by `pnpm run check:radius` (#94).
- Tally and Quill read XLSX and DOCX with zip 9.9 and quick-xml 0.42 (#99);
  Folio uses lopdf 0.47 (#106).
- `apps/example` and `apps/studio-preview` share one document hook,
  `useEditorDoc(getHost, open)` from `@nitro-forge/studio-workspace/editor-doc`;
  each app's `useDocument.ts` only supplies its host.

### Removed

- `packages/media-ui` (`@nitro-forge/media-ui`) with its CI workflow: after
  its re-exports went, only `./video` (`NativeVideoMonitor` and its frame
  session over the experimental react-native-video build) remained, and
  nothing outside its own tests imported it. It stays in git history and in
  `tooling/react-native-video-v1/forge-integration-candidate.patch`.
- `@nitro-forge/media-ui`'s root and `./math` re-exports of the editor
  controls, timebase and waveform math (nothing imported them except
  `audio-ui`'s `WaveformPeak` type, which now comes from
  `@nitro-forge/editor-controls/waveform`), and the unused `media-ui`
  dependency of `audio-ui`, `apps/forge-media-lab` and `apps/forge-audio-lab`.
- studio-workspace's own drag recognisers (`studio-gesture.tsx`,
  `studio-gesture.native.tsx`, `studio-gesture-types.ts`) and
  `keyboard-event.ts`, copies of NYC-Tron's drag transports and `keyboardKey`.
  The Prism artboard and the persona turret use `forgeDragTransport`
  (NYC-Tron `PanResponderDrag` on web, `GestureHandlerDrag` on native), and
  every key handler imports `keyboardKey` from
  `@nyc-tron/ui/components/gestures/drag-transport`. The `studio-gesture`
  registry item keeps `StudioGesture`, `StudioGestureProps` and
  `GesturePoint` as deprecated aliases. On web a granted artboard or turret
  drag no longer yields to a parent scroll view (Tron's responder keeps it).
- `@nitro-forge/studio-workspace/instruments` (registry item
  `instrument-system`) keeps the instrument blueprints only. Its copies of
  NYC-Tron's precision scrubbing math (`scrubPrecision`, `scrubModeForOffset`,
  `beginPrecisionGesture`, `advancePrecisionGesture`, `snapTypedPrecision`)
  and the unused timebase helpers (`nearestTimeUnit`, `timeAtUnit`,
  `temporalRulerTicks`) are removed; use
  `@nyc-tron/ui/components/shell/precision`.

- `packages/adaptive-layout` (`@nitro-forge/adaptive-layout`), an older copy
  of NYC-Tron's `@nyc-tron/core/folds` that nothing imported, with its CI
  workflow.

### Fixed

- `apps/studio-preview` renders on the web again (#82).
- Folio: three load bugs found by fuzzing, in xref-stream PDFs, damaged-file
  recovery and files with a missing catalog or unresolved `/Encrypt` (#106).

### Security

- The quick-xml, lopdf and zip advisory ignores are gone (#99, #106). One
  advisory is held, with its reason and removal condition, in
  [`.cargo/audit.toml`](.cargo/audit.toml): chrono 0.4.45 (unmaintained),
  pulled in by pdfium-render. Any other advisory fails CI.

[Unreleased]: https://github.com/mikevocalz/nitro-forge/commits/master
