# F1 `pnpm outdated -r` review at 680346e, 2026-11-29

Base commit: `680346e` (`origin/master`, "Merge pull request #130 from
mikevocalz/build/v1-clean-consumer"), checked out as the worktree branch
`docs/v1-f1-outdated-review`. The bumps, the lockfile and this folder are the
commit that adds this README.

This is the fresh `pnpm outdated -r` review that gate F1's `versionBaseline`
rule asks for: every row it listed gets a Bump or a Hold. The dispositions,
with their reasons and upstream links, are in
[`RELEASE_TRAIN.md`](../../RELEASE_TRAIN.md#pnpm-outdated--r-review-2026-11-29-gate-f1).
It is not a reviewer signature and does not pass gate F1: R2 has not reviewed
it, and the gate's acceptance (build, `cargo test --locked --workspace`,
package suites and all workflows on the new graph) is not claimed here.

## Environment

- Linux (cloud container), kernel 6.18.44.
- Node `v22.23.5`. The repository asks for `>=24.3.0` (`package.json`
  `engines.node`); every run here used 22.23.5, below that floor.
- pnpm 12.18.0 (`packageManager`), cargo 1.97.0, rustc 1.97.0.
- `TMPDIR` pointed at a RAM disk; Cargo built into a target directory outside the checkout
  (`CARGO_TARGET_DIR`), and the nf-cli e2e suites found it through `NF_CLI`.
- No Chromium, Xcode, Android SDK, simulator or device.

Logs are in `logs/`, with the checkout path written as `<checkout>`, the Cargo
target as `<target>` and scratch directories as `<tmp>`. The same substitution
was made in the raw `pnpm outdated` JSON and table files (only in the
`dependentPackages[].location` paths). Counts below are copied from the logs.

## Raw output

| File | Command | When |
| --- | --- | --- |
| `pnpm-outdated-r.json` | `pnpm outdated -r --format json` | before any change; exit 1 (outdated rows found) |
| `pnpm-outdated-r.txt` | `pnpm outdated -r` | before any change; exit 1 |
| `pnpm-outdated-r-after-bumps.json` | `pnpm outdated -r --format json` | after the bumps; exit 1 |
| `pnpm-outdated-r-after-bumps.txt` | `pnpm outdated -r` | after the bumps; exit 1 |

Before: 25 rows, 23 packages (`react-native-reanimated` and
`react-native-worklets` each appear as a dependency of `@nitro-forge/example`
and as a devDependency of `@nitro-forge/studio-workspace`). After: 19 rows, 17
packages, all of them Holds.

Publish dates, peer ranges and `expo@58.1.0`'s `bundledNativeModules.json` came
from the npm registry the same day (`npm view <pkg>@<version>` and
`npm pack expo@58.1.0`, read only; nothing from those tarballs was installed).

## Dispositions

| Disposition | Packages | Rows |
| --- | --- | --- |
| Bump | 6: `@babel/parser`, `@types/node`, `@types/react`, `turbo`, `vitest`, `vite` | 6 |
| Hold | 17: `expo`, `expo-router`, `@expo/ui`, `expo-dev-client`, `expo-file-system`, `expo-image`, `react-native-reanimated`, `react-native-worklets`, `react-native-skia`, `react-native-webgpu`, `react-native-svg`, `react-native-vision-camera`, `react-native-vision-camera-worklets`, `react-native-audio-api`, `uniwind`, `playwright`, `pnpm` | 19 |

No bump was dropped. The rule that held the rest: anything in the Expo SDK,
React Native, Nitro or NYC-Tron graph, anything with native code, and the
package-manager and browser pins stays until a build that can prove it runs.

Lockfile: the package set changes only by the bumped packages and their own
dependencies (`@babel/types` and `@babel/helper-string-parser` 8.1.3, rolldown
1.2.19 to 1.3.4 with its bindings and `@oxc-project/types` 0.160.0, `postcss`
8.5.34, `source-map-js` 1.2.4, `napi-windows-process-start-time` 0.1.0, the
`@turbo/*` 2.11.13 binaries, `@vitest/mocker` and `@vitest/spy` 5.1.2), and
drops rolldown 1.2.19's wasm runtime (`@emnapi/*`, `@napi-rs/wasm-runtime`,
`@tybys/wasm-util`, `tslib`). Every other entry keeps its version; Expo, React
Native and `@nyc-tron/*` entries change only in their `@types/react` peer
suffix. The `@nyc-tron/*` tarball URLs and integrity hashes are unchanged.

## Commands and results

Baseline, on `680346e` before any edit:

| Command | Result |
| --- | --- |
| `pnpm install --frozen-lockfile` | done, lockfile unchanged |
| `pnpm --filter @nitro-forge/editor-controls build` | exit 0 (`logs/baseline-editor-controls-build.log`) |
| `pnpm --no-bail --filter` ignition, prism, cadence, splice, folio, pitch, tally, quill `run typecheck` | 8 of 8 Done (`logs/baseline-typecheck.log`) |
| `npm run -s check:packages` | passed: 8 tarballs and SHA256SUMS |
| `npm run -s test:validate-v1` | 19 pass, 0 fail |
| `node tooling/check-radius.mjs` | 0 violations in 850 files |

Run first without the editor-controls build, the 8 typechecks failed in splice
and cadence on DOM names in `packages/editor-controls/src`; CI builds
editor-controls before typechecking (`.github/workflows/ci.yml`), and with that
build every run passed. That failed first run is not kept.

After the bumps (`pnpm install`, then the commands below):

| Command | Result |
| --- | --- |
| `pnpm install` | done, `logs/pnpm-install-after-bump.log` |
| `pnpm install --frozen-lockfile` | done, lockfile unchanged |
| `pnpm --filter @nitro-forge/editor-controls build` | exit 0 |
| `pnpm --no-bail --filter` (the same 8 packages) `run typecheck` | 8 of 8 Done (`logs/after-typecheck-8.log`) |
| `npm run -s check:packages` | passed: 8 tarballs and SHA256SUMS |
| `npm run -s test:validate-v1` | 19 pass, 0 fail |
| `node tooling/check-radius.mjs` | 0 violations in 850 files |
| `npm run -s verify:nyc-tron` | pin v1.0.0-rc.2: 28 manifest references match |
| `npm run -s test:nyc-tron-pin` | 9 pass, 0 fail |
| `cargo build --locked -p nf-cli` | finished (`cadence-engine` printed 3 warnings) |
| `turbo run typecheck --continue --log-order=grouped` | 43 of 43 tasks successful, 30 packages |
| `turbo run test --continue --log-order=grouped --concurrency=2` | 41 of 41 tasks successful, 30 packages (14 build tasks cached from the typecheck run) |
| `apps/studio-preview`: `npx vitest run tests` | 2 files, 6 tests passed |
| `apps/studio-preview`: `npx vite build` | built with vite v8.4.0 |
| `npm run -s test:readme-examples` | 10 vitest runs, 14 tests passed |
| `npm run -s test:docs-examples` | 17 passed |
| `npm run -s test:completion-backends` | cargo: 254 passed, 0 failed; vitest: 45 files and 70 tests passed, 1 file and 4 tests skipped |
| `npm run -s test:tarball-deps` | 24 pass, 0 fail |
| `npm run -s test:packages` | 17 pass, 0 fail |
| `npm run -s test:check-radius` | 16 pass, 0 fail |
| `npm run -s test:check-token-mirror` / `check:token-mirror` | 2 pass, 0 fail / 0 differences |
| `npm run -s test:lab-config` | 3 pass, 0 fail |
| `npm run -s test:completion` / `verify:completion` | 7 pass, 0 fail / plan valid |
| `npm run -s tokens:check` | `tokens.ts` matches `tokens.map.json` |
| `node tooling/docs/check-docs.mjs`, `build-docs.mjs`, `build-site.mjs --check` | OK; regenerated docs and `llms*.txt` left no diff |
| `node --test tooling/tests/v1-component-scope.test.mjs` / `derive-v1-component-scope.mjs --check` | 10 pass, 0 fail / scope file current |
| `node --test tooling/release/audit.test.mjs` / `audit.mjs --offline` | 5 pass, 0 fail / 31 manifests, 55 version-auditable names |
| `node tooling/release/check-package-boundaries.mjs` | exit 0 |
| `node --test tooling/release/nitro-v1-latest.test.mjs` / `nitro-v1-latest.mjs --offline` | 5 pass, 0 fail / Nitro v1 exact-pinned to nightly.138 |
| `node tooling/release/audit.mjs --registry` | exit 0; 16 `review-newer` rows, the 17 Holds less `pnpm` (a `packageManager` field, not a dependency). Report moved here as `audit-registry-after-bumps.md` |
| `node tooling/validate-v1.mjs --version 1.0.0-rc.1`, after the F1 `statusReason` edit | exit 0: "candidate (prerelease); 1/8 in-scope gates passed; 1 descoped by owner decision; no gate status changed" (`logs/after-validate-v1-rc1.log`) |
| `npm run -s test:validate-v1`, after that edit | 19 pass, 0 fail (`logs/after-readiness-test-validate-v1.log`) |

`turbo run test` totals from `logs/after-turbo-test.log`: 19 vitest suites,
660 tests passed and 9 skipped; 7 `node --test` suites, 920 passed and 1
skipped; the console script printed Done. The skips come from inputs this container
does not have: Folio's `render.e2e` (5, needs the pinned pdfium),
Photo's `raw.e2e` (4, needs LibRaw and the DNG fixture) and the example's
`built app` Fabric check (1, "no iOS build on disk"). CI's typescript job runs
the first two with its pinned sources and fails if they skip.

### Turbo through `pnpm exec` in this container

`pnpm exec turbo run …` failed every task here with `Exec format error (os
error 8)`, on turbo 2.11.11 and on 2.11.13 alike. Under `pnpm exec`, turbo
spawns the pnpm that pnpm itself is running from,
`~/.local/share/pnpm/.tools/pnpm/12.18.0/bin/pnpm`, and in this container
that file is pnpm's shebang-less placeholder for a native binary that was never
installed, so `execve` returns ENOEXEC. Run as `node_modules/.bin/turbo`, it
spawns `pnpm` from `PATH` and every task runs; the turbo rows above were run
that way. This is a property of this container's pnpm install, not of the bump,
and whether CI's corepack install has the same placeholder was not checked;
it is recorded so the next local run does not mistake it for a turbo
regression. To confirm that, turbo was put back to 2.11.11 for one run (same
error under `pnpm exec`) and then returned to 2.11.13.

## NOT RUN

- `cargo test --locked --workspace` (only the crates the completion-backends
  script tests), `cargo audit`, and the Rust lockfile; this review covers npm.
- Any native build: iOS, Android, `expo prebuild`, the consumer-smoke scripts,
  and every native workflow. None of the bumps is a native dependency.
- The GitHub workflows; CI has not run on this commit.
- Browser runs (`verify-render.mjs`, `verify-prism-blend.mjs`,
  `verify-f3-rows.mjs`, the editor-controls browser suite): no Chromium here.
- `pnpm outdated` in the standalone lockfiles (`examples/native-cadence`,
  `native/persona/nitro`, `packages/editor-controls/tests/browser`).
- Node 24.3 or later: every run used Node 22.23.5.
- No reviewer has signed these results.
