# Licence packet review at 680346e, 2026-11-29

Review commit: `680346ed6e124bdab75dfeea019d3d59e44682a4` (origin/master,
merge of PR #130), checked out as branch `review/v1-licence-packet`. This is
an independent licence review of the third-party packet that the v1 release
ships, for gate F6. The repository owner allowed the team to do this review
and to fix what it found as draft PRs.

This record is not legal advice and not the owner's legal acceptance. The
packet's own `releaseLegalAcceptance` field stays `PENDING` until the owner
accepts it.

## Scope

- The licence supplement in `tooling/release/package-inventory.json`:
  `alloc-stdlib@0.2.4` borrows `LICENSE` from `alloc-no-stdlib@2.0.4`.
- The code that builds and checks the packet:
  `tooling/release/license-materials.mjs`,
  `tooling/release/collect-native-licenses.mjs`,
  `tooling/release/unpack-archive.mjs` and their tests in
  `tooling/release/archive-boundaries.test.mjs`.
- The locked `nf-sys` dependency closure (the Rust engines that Ignition
  ships), as `nativeClosure` selects it from `cargo metadata --locked`.
- `packages/ignition/THIRD_PARTY_NOTICES.md`, `packages/ignition/licenses/`,
  and the Prism and Quill notices.
- npm runtime dependencies of the eight release packages.

No produced candidate packet (`native/licenses/provenance.json`) was
inspected, because none exists for this source. See NOT RUN.

## Environment

- Linux cloud container, kernel 6.18.44. Worktree on tmpfs (`/dev/shm`).
- Node `v22.23.5`. The repository asks for `>=24.3.0` (`package.json`
  `engines.node`), so every Node run here was below that floor.
- cargo 1.97.0 (c980f4866 2026-06-30), rustc 1.97.0 (2d8144b78 2026-07-07).
- No `deny.toml` or `about.toml` exists, so `cargo deny` and `cargo about`
  are not configured. The closure scan was scripted from
  `cargo metadata --locked` with the repository's own `nativeClosure`.

## Sources read

| Source | URL or path | Result |
|---|---|---|
| crates.io metadata, alloc-stdlib 0.2.4 | https://crates.io/api/v1/crates/alloc-stdlib/0.2.4 | HTTP 200 |
| crates.io metadata, alloc-no-stdlib 2.0.4 | https://crates.io/api/v1/crates/alloc-no-stdlib/2.0.4 | HTTP 200 |
| crates.io authors endpoint, both | https://crates.io/api/v1/crates/alloc-stdlib/0.2.4/authors, https://crates.io/api/v1/crates/alloc-no-stdlib/2.0.4/authors | HTTP 200, empty lists (crates.io no longer serves manifest authors); authors read from each archive's `Cargo.toml` instead |
| crate archive, alloc-stdlib 0.2.4 | https://static.crates.io/crates/alloc-stdlib/alloc-stdlib-0.2.4.crate | HTTP 200 |
| crate archive, alloc-no-stdlib 2.0.4 | https://static.crates.io/crates/alloc-no-stdlib/alloc-no-stdlib-2.0.4.crate | HTTP 200 |
| upstream LICENSE at alloc-stdlib 0.2.4's commit | https://raw.githubusercontent.com/dropbox/rust-alloc-no-stdlib/ae42d22078b98549e987d2f03d12df7b984fde47/LICENSE | HTTP 200 |
| upstream `alloc-stdlib/LICENSE` at that commit | https://raw.githubusercontent.com/dropbox/rust-alloc-no-stdlib/ae42d22078b98549e987d2f03d12df7b984fde47/alloc-stdlib/LICENSE | HTTP 404: the subdirectory has no licence file of its own |
| upstream LICENSE at alloc-no-stdlib 2.0.4's commit | https://raw.githubusercontent.com/dropbox/rust-alloc-no-stdlib/6032b6a9b20e03737135c55a0270ccffcc1438ef/LICENSE | HTTP 200 |
| upstream repository page | https://github.com/dropbox/rust-alloc-no-stdlib | Not read through the GitHub API: `gh api` was refused for this repository in this session. The raw files above were read instead. |
| BSD-3-Clause text | https://spdx.org/licenses/BSD-3-Clause.html | Compared from knowledge of the SPDX text, not fetched |
| Cargo registry cache | `~/.cargo/registry/cache/index.crates.io-1949cf8c6b5b557f/` after `cargo fetch --locked` | read |

The commits come from each archive's `.cargo_vcs_info.json`:
alloc-stdlib 0.2.4 is `ae42d22078b98549e987d2f03d12df7b984fde47` with
`path_in_vcs` `alloc-stdlib`; alloc-no-stdlib 2.0.4 is
`6032b6a9b20e03737135c55a0270ccffcc1438ef` at the repository root.

## Hashes computed

| What | SHA256 |
|---|---|
| `alloc-stdlib-0.2.4.crate` (cache, static.crates.io and `Cargo.lock` agree; crates.io API `checksum` agrees) | `0e76a019e91224d279006ff972f1e984179a6e9feb050adba6ce8274aef23195` |
| `alloc-no-stdlib-2.0.4.crate` (cache, static.crates.io, `Cargo.lock` and crates.io API agree) | `cc7bb162ec39d46ab1ca8c77bf72e890535becd1751bb45f64c597edb4c8c6b3` |
| `alloc-no-stdlib-2.0.4/LICENSE` inside the archive (1483 bytes) | `c0c56f26d9c051cac4d200c34c84e7ae9aaa853e01a982a1df08b09931e518ae` |
| upstream root `LICENSE` at `ae42d22` (alloc-stdlib 0.2.4) | `c0c56f26d9c051cac4d200c34c84e7ae9aaa853e01a982a1df08b09931e518ae` |
| upstream root `LICENSE` at `6032b6a` (alloc-no-stdlib 2.0.4) | `c0c56f26d9c051cac4d200c34c84e7ae9aaa853e01a982a1df08b09931e518ae` |
| pinned `sha256` in `package-inventory.json` | `c0c56f26d9c051cac4d200c34c84e7ae9aaa853e01a982a1df08b09931e518ae` (matches all three above) |
| `brotli-decompressor-5.0.3.crate` (the only dependent of alloc-stdlib) | `3a32acac15fe1967bc3986b2a6347dffc965602354ea6f450ad07e8bfd253583` |
| `Cargo.lock` at 680346e | `98b7bb45cf382ab58230cdcfc711937885c842284328d5cbe4a4508507efd1af` |
| `tooling/release/package-inventory.json` at 680346e | `109e725c603c6ffcab4c6a8e0ba31d8cd995b5ff801de776f75e6f7c8e903612` |
| `packages/ignition/licenses/Nitro-MIT.txt` (matches `NITRO_LICENSE_SHA256`) | `833ee7046f3908173364391ad4a2028560029503faf3a29e8acb77506dfe52ea` |

The 404 page body for `alloc-stdlib/LICENSE` hashed to
`d5558cd419c8d46bdc958064cb97f963d1ea793866414c025906ec15033512ed`; it is
GitHub's "404: Not Found" text, not a licence.

## Commands and results

| Command | Result |
|---|---|
| `git worktree add -b review/v1-licence-packet /dev/shm/wtlic origin/master` | HEAD 680346e |
| `cargo fetch --locked` | finished, lockfile unchanged |
| `cargo metadata --locked --format-version 1` | 852,036 bytes of JSON |
| closure scan: `nativeClosure(metadata)`, then each registry crate's cached source tree filtered with the packer's licence-path rule | 142 packages: 14 first-party (`nf-sys`, `ignition-core`, 12 engines), 128 registry crates. One registry crate, `alloc-stdlib@0.2.4`, has no licence member. Listing: `closure.tsv` in this folder. |
| `licenseSupplement(inventory.nativeLicenseSupplements, alloc-stdlib, closure)` on the real closure | returns `alloc-no-stdlib@2.0.4`, repository `https://github.com/dropbox/rust-alloc-no-stdlib`, BSD-3-Clause, pinned sha above |
| `curl` of the URLs in Sources | as listed |
| `tar -tvzf` on both crate archives | alloc-stdlib 0.2.4 has 12 members, none named LICENSE/COPYING/COPYRIGHT/NOTICE/AUTHORS; alloc-no-stdlib 2.0.4 has `LICENSE` |
| `grep` in alloc-stdlib's README, `Cargo.toml.orig`, `src/*.rs` for licence or copyright text | only the manifest line `license = "BSD-3-Clause"` |
| `node --test tooling/release/archive-boundaries.test.mjs` before changes | 22 tests, 21 pass, 1 fail. The failure (`prepare keeps archive specifiers ... portable`) is the smoke script refusing `NODE_PATH`, which this shell sets. With `env -u NODE_PATH`: 22 of 22 pass. |
| `env -u NODE_PATH node --test tooling/release/*.test.mjs` after changes | 85 tests, 85 pass, 0 skipped |
| Same, with this PR's new verifier checks removed | the two new supplement tests fail, so they test the fix |
| `node tooling/validate-v1.mjs --version 1.0.0-rc.1` after changes | passes; "no gate status changed" |
| `node --test tooling/validate-v1.test.mjs` after changes | 19 of 19 pass |

## The borrowed alloc-stdlib licence: verdict

The supplement is correct.

- Both crates declare `license = "BSD-3-Clause"` in their archive manifests
  and in the crates.io API.
- Both declare `repository = "https://github.com/dropbox/rust-alloc-no-stdlib"`
  in their manifests, and the crates.io API returns the same repository.
- Both manifests name the same author,
  `Daniel Reiter Horn <danielrh@dropbox.com>`. The crates.io audit log shows
  both versions published by the same account (`danielrh`). alloc-stdlib
  0.2.4 was published 2026-06-14; alloc-no-stdlib 2.0.4 on 2022-09-12.
  Neither version used trusted publishing, and neither is yanked.
- alloc-stdlib 0.2.4's archive really has no licence text. It was published
  from the `alloc-stdlib/` subdirectory of the repository, and that
  subdirectory has no LICENSE of its own at the publishing commit.
- The repository's root LICENSE at the publishing commit is byte-identical to
  the LICENSE in the alloc-no-stdlib 2.0.4 archive and to the pinned hash. So
  the borrowed text is the licence the repository states for the whole tree,
  not a guess from a neighbour.
- BSD-3-Clause lets anyone redistribute in source or binary form if the
  copyright notice, the conditions and the disclaimer are kept (source) or
  reproduced in the documentation or other materials (binary). Copying the
  same notice next to alloc-stdlib's compiled code is what condition 2 asks
  for. Nothing in the licence forbids reproducing its text for a second
  component it covers.
- Attribution: the text names "Copyright (c) 2016 Dropbox, Inc.". The packet
  reproduces it verbatim and the notices now say where it came from. The
  year 2016 predates alloc-stdlib 0.2.4; that is the upstream's notice and is
  reproduced as given, not corrected.

## Findings

| # | Finding | Status |
|---|---|---|
| L1 | The supplement's facts (no own text; same repository, author and licence; pinned sha equals the sibling's archive member and the upstream root LICENSE) all hold against primary sources. | Confirmed, no change |
| L2 | The consumer-side check (`checkLicenseMembers`) took a packed `licenseSupplement` on the packet's own word. It did not check that the borrowed bytes are the sibling's locked archive member, that both components share a repository, or that a crate does not borrow from itself. A packet whose notice and supplement hashes agree with each other could carry any text. | Fixed: the check now requires the same repository on both components, refuses a self-borrow, and requires the supplement sha to equal the sibling's entry in its own `source-checksums.json`, which is already bound to Cargo.lock and both producers. `licenseSupplement` also refuses a self-borrow. New test: "a packed license supplement is bound to the sibling crate's locked archive member and repository". |
| L3 | The test "every recorded license supplement still names a locked closure crate without its own text" checked only that Cargo.lock names both crates. It never checked the "without its own text" part or the pin. | Fixed: renamed to say what it checks, and a new test reads the cached locked archives (when `cargo fetch --locked` has run) and checks the lock checksums, that the borrowing crate has no licence member, and that the sibling member's sha equals the pin. It skips when the cache is absent. The licence-path rule moved to an exported `isLicenseMaterialPath` so the collector and the test share it. |
| L4 | Ignition's `THIRD_PARTY_NOTICES.md` did not say that one crate's licence text is borrowed, or from where. | Fixed: one paragraph names both crates, the holder, the hash and the upstream repository. |
| L5 | Prism's notices named `flate2` 1.1.10 and Quill's named `log` 0.4.34; Cargo.lock locks 1.1.11 and 0.4.35. Every other version named in those two files matches the lock. | Fixed |
| L6 | The packer accepts any member matching `AUTHORS` or `NOTICE` as licence text. Today only `r-efi` 5.3.0 and 6.0.0 rely on that: their `AUTHORS` file holds the full MIT permission notice, the copyright lines and the Apache and LGPL grant statements, but not the Apache-2.0 or LGPL-2.1 texts. That is enough for the MIT option. A future crate whose only match is a bare contributor list would pass unnoticed. | Still open (low). Suggested follow-up: treat AUTHORS/NOTICE-only crates like crates with no text, and record r-efi explicitly. |
| L7 | Copyleft: no GPL, AGPL or MPL crate is in the closure or anywhere in the workspace lock. The only copyleft term is `LGPL-2.1-or-later` as one alternative in `r-efi`'s `MIT OR Apache-2.0 OR LGPL-2.1-or-later`. r-efi enters only through `getrandom` under `cfg(all(target_os = "uefi", getrandom_backend = "efi_rng"))`, so it is not linked on iOS or Android; the closure is an all-target superset. `@nitro-forge/agpl-speed-curve` is private, AGPL-3.0-or-later, and not in the release inventory or any shipped package's dependencies. | Confirmed, no change |
| L8 | Five crates use cargo's old slash syntax, which is not a valid SPDX expression: `brotli-decompressor` 5.0.3 (`BSD-3-Clause/MIT`), `core_detect` 1.0.0, `rangemap` 1.8.0, `stringprep` 0.1.5 and `version_check` 0.9.5 (`MIT/Apache-2.0`). Cargo reads `/` as `OR`. Every other expression parses as SPDX with known identifiers. `brotli-decompressor` ships only the BSD-3-Clause text (Dropbox), which is enough under the BSD option. | Recorded; the packet keeps declarations verbatim, which is right |
| L9 | Licence election wording disagrees. The packet says "No ... alternative-license election", while Prism's and Quill's notices say "this distribution uses the MIT option". Prism's notice also says full texts "ship inside each crate's Cargo package under `~/.cargo/registry`", which a consumer does not have; the texts actually ship in Ignition's `native/licenses/` packet. | Needs the owner: decide whether the release elects MIT where offered and say it one way |
| L10 | The packet's `releaseLegalAcceptance` is `PENDING` by design. | Needs the owner |
| L11 | npm: the eight release packages have no `dependencies`, no bundled dependencies, and build with `tsc` (no bundler). Their imports outside the package are peers only: `@nitro-forge/ignition`, `nitro-core`, `react-native-nitro-modules`. The only third-party headers in Ignition's shipped files are 47 "Copyright © Marc Rousavy @ Margelo" lines in `nitrogen/generated`, covered by `licenses/Nitro-MIT.txt`, whose hash matches the pinned value. | Confirmed, no change |
| L12 | Ignition's notices describe the native closure as the resolved `nf-sys` normal/build closure. That matches `nativeClosure` and the scan (`closure.tsv`). The notices name no crates themselves; the per-crate texts are generated into `native/licenses/` at pack time. | Confirmed |

## Skills used

- `engineering:code-review` on `license-materials.mjs`,
  `collect-native-licenses.mjs` and the tests. It produced L2, L3, L5 and L6,
  and found nothing else: `lockChecksums`, `nativeClosure` and the
  collector's stale-supplement check behave as their comments say, and the
  repository-string comparison in `licenseSupplement` fails closed on any
  difference.
- `security-review`: the skill refused to start because the agent's working
  directory is not a git repository (the worktree is on tmpfs and the shell
  resets its directory). Its supply-chain checklist was done by hand instead:
  the pinned hashes (all match, see Hashes), archive boundaries (tar members
  are listed and checked for prefix, `..`, `.`, control characters, links
  and devices before extraction; GNU tar escapes control characters in
  listings, so a newline in a member name is refused), the cache-to-archive
  binding in `verifyRegistrySource`, and the consumer-side supplement check,
  which gave L2.
- Subagents: none. This session had no agent-spawning tool.

## Recheck at master 8748592, 2026-12-23

The branch was merged with master `8748592c8df46cb8c6e0618f6c9bf5f47f5b5245`
and the closure scan repeated: `cargo metadata --locked --format-version 1`,
then `nativeClosure` from this branch's `license-materials.mjs`, then a diff of
crate, version and declared licence against `closure.tsv`.

- Still 142 packages, with the same names. `alloc-stdlib` is still 0.2.4 and
  `alloc-no-stdlib` still 2.0.4, so the supplement and its pin are unchanged.
- Six registry crates moved by a patch version, each with the same declared
  licence: `pin-project-lite` 0.2.17 to 0.2.19, `serde`, `serde_core` and
  `serde_derive` 1.0.229 to 1.0.230, `serde_json` 1.0.154 to 1.0.157, and
  `sha2` 0.11.2 to 0.11.3. After `cargo fetch --locked`, each new version's
  cached source has `LICENSE-APACHE` and `LICENSE-MIT`.
- Every crate version named in the Prism, Quill and Ignition notices is a
  version `Cargo.lock` locks.

Repeated after #162 (master `148c0e6f`, `cc` 1.13.0 to 1.14.0) and after #161
(master `d204a3f0`, `moxcms` 0.8.1 to 0.9.3): neither crate is in the closure,
and the diff is the same.

`closure.tsv` stays the 680346e listing. These results come from source and
the Cargo cache on macOS with Node 26.13.0; no packet was produced and no CI
run is cited for them.

## NOT RUN

- No produced candidate or real `native/licenses/` packet was inspected:
  `collect-native-licenses.mjs` needs the merged Apple and Android producer
  artifacts, which do not exist for this source.
- `cargo deny` and `cargo about`: not configured in the repository, and not
  installed here.
- `pnpm install` and `pnpm run check:packages`: tarballs were not packed.
  npm coverage was reviewed from the source manifests, the `files`
  allowlists, the `tsc` build scripts and the imports in `src/`.
- GitHub API reads of `dropbox/rust-alloc-no-stdlib` (refused for this
  session); raw file reads at the exact commits were used instead.
- The SPDX licence page was not fetched.
- Node 24 (the repository's engine floor); all runs used Node 22.23.5.
- No device, CI or workflow run.
