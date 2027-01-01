# ArtCraft review, January 1, 2027

Forge base: `97ade7052fc12b9488a817846c9df5046ec9b158`. This is a source inventory and a scoped Splice implementation, not a parity sign-off. PRs #200 and #201 remain separate. No upstream source, assets, fonts or dependencies were imported.

## Implementation

[FilmCraft #6797](https://github.com/storytold/filmcraft/commit/e1052d20b413ba6e7dff71d8629d77fac5e2421a) aligned programmatic razor and caption splits to the nearest sequence frame. Forge now offers an opt-in `splitClip` frame grid while preserving exact-time callers. The web reel uses its 30 fps output grid for shot and caption cuts, including trimmed source offsets and beat-selected cuts. Its encoder, scrubber and time display share that rate. Bounds errors remain atomic; a snapped cut on a clip boundary is rejected.

Regression coverage includes 24000/1001 fps, source offsets and speed, undo, invalid flags and boundary rejection, plus web caption ownership and sequence-grid rounding. The source was reviewed for behavior; no upstream code was copied.

## Other dispositions

- [LoopCraft #726](https://github.com/storytold/loopcraft/pull/726) preserves cyclic take order when choosing takes. Cadence has no corresponding take-selection model in its current engine; a take-lane implementation and its acceptance tests remain open.
- [SoundCraft #4411](https://github.com/storytold/soundcraft/pull/4411) waits for clip export on application exit. Splice's browser export currently aborts on unmount; native export shutdown and recovery need a separate ownership review.
- [AniCraft #1183](https://github.com/storytold/anicraft/pull/1183) changes image-sequence import controls; Splice Motion has no equivalent sequence importer. AniCraft's GPU startup recovery and publishing work remain separate.
- [EffectCraft #5914](https://github.com/storytold/effectcraft/pull/5914) changes viewer pointer ownership and pan/rotate recovery. Forge's native and web gesture adapters need their own regression review.
- Shared-library changes, licensing and platform acceptance remain open. Review cursors and admitted source pins are unchanged. CapCraft stays opt-in behind the AGPL boundary.

## Source inventory

All 28 GitHub comparisons were ahead or identical to the pinned review cursor. Counts at the API's 10,000-commit cap are lower bounds, not complete inventories. The six changed sources in the December 31 studio snapshot were also fetched and traversed from that snapshot (1,106 commit IDs/titles). That traversal does not mean every change has been classified or implemented. The other routes below have only comparison-level coverage in this pass.

| Source | Observed main | Commits from review cursor | Since Dec 31 studio snapshot |
| --- | --- | ---: | ---: |
| [anicraft](https://github.com/storytold/anicraft) | `6bd6fa6d89af59da9f368e07fa736ba7fdbe99f8` | [192](https://github.com/storytold/anicraft/compare/3466648aa8061c1be02d08f400b600b4163254fd...6bd6fa6d89af59da9f368e07fa736ba7fdbe99f8) | 45 |
| [cadcraft](https://github.com/storytold/cadcraft) | `635a6fcd5a6982b10252a0ca4a1654ad2ad7dfa3` | [4254](https://github.com/storytold/cadcraft/compare/4eade05f6618c43f663a00420cdf6dc7255dcc87...635a6fcd5a6982b10252a0ca4a1654ad2ad7dfa3) | not in snapshot |
| [capcraft-android](https://github.com/bearcraft-studios/capcraft-android) | `31b4109dbee216612c5416eb400532e4d01a8a16` | [27](https://github.com/bearcraft-studios/capcraft-android/compare/5aee26b887ec2383acb9769714613b9691135f66...31b4109dbee216612c5416eb400532e4d01a8a16) | 0 |
| [craft-fonts](https://github.com/storytold/craft-fonts) | `1e673feb67de59af0a2449277c7381822247298a` | [44](https://github.com/storytold/craft-fonts/compare/b076417b5880bd4154bd22f00695b1d28c6bea83...1e673feb67de59af0a2449277c7381822247298a) | 0 |
| [craft-i18n](https://github.com/storytold/craft-i18n) | `41ff80fb6219378e5e970b284875894a4087acff` | [1727](https://github.com/storytold/craft-i18n/compare/217f4130d7d3dbb21a160f23f6b0021918906cc0...41ff80fb6219378e5e970b284875894a4087acff) | not in snapshot |
| [craft-libs](https://github.com/storytold/craft-libs) | `68832b2b0a9649d82547027504d70a1a47caf26e` | [≥10,000](https://github.com/storytold/craft-libs/compare/476e89cae7da3095924a405860d376087ea8b6b2...68832b2b0a9649d82547027504d70a1a47caf26e) | 335 |
| [deckcraft](https://github.com/storytold/deckcraft) | `5cd454d0aa28015be27d60e14a7d46a175baa430` | [1796](https://github.com/storytold/deckcraft/compare/0d45a64db23baa0a4c8f9f7ac14c59c91b40fec9...5cd454d0aa28015be27d60e14a7d46a175baa430) | not in snapshot |
| [designcraft](https://github.com/storytold/designcraft) | `f141dd470e12bce6ed2dedabb52c4a8de4efa071` | [6730](https://github.com/storytold/designcraft/compare/cc3c70d4be5092262b61c43b607e26b4a0b82fc6...f141dd470e12bce6ed2dedabb52c4a8de4efa071) | not in snapshot |
| [effectcraft](https://github.com/storytold/effectcraft) | `c1977f19cfb316b1b0ace5e40419c05952f6725d` | [4392](https://github.com/storytold/effectcraft/compare/9d7baea5cce3ddb4a1a33a0f1f6c3de439eddae3...c1977f19cfb316b1b0ace5e40419c05952f6725d) | 34 |
| [figcraft](https://github.com/storytold/figcraft) | `c2cc302e2a9fdb89317fa289211a7900e9c1d62b` | [5502](https://github.com/storytold/figcraft/compare/e65ce42000ea2bd3c31d14f6c7e47d14bc6ab164...c2cc302e2a9fdb89317fa289211a7900e9c1d62b) | not in snapshot |
| [filmcraft](https://github.com/storytold/filmcraft) | `8d2cd0e6aedb436abfa046be27c46b207c96fb2d` | [4977](https://github.com/storytold/filmcraft/compare/68919ed87aa6a097a4d21414ec7c438883f5fe22...8d2cd0e6aedb436abfa046be27c46b207c96fb2d) | 23 |
| [filmcraft-android](https://github.com/bearcraft-studios/filmcraft-android) | `c41b58467edd28d098336286528159b24c5203b5` | [0](https://github.com/bearcraft-studios/filmcraft-android/compare/c41b58467edd28d098336286528159b24c5203b5...c41b58467edd28d098336286528159b24c5203b5) | 0 |
| [gridcraft](https://github.com/storytold/gridcraft) | `d57f5d50406fccf47dc839034feb0bed576d4d48` | [3048](https://github.com/storytold/gridcraft/compare/488f9982ebf05be9bfe581489d0edc6e3918eec7...d57f5d50406fccf47dc839034feb0bed576d4d48) | not in snapshot |
| [gridcraft-android](https://github.com/bearcraft-studios/gridcraft-android) | `72d5bfc0729d0966e9bd966c2eabaa0312eea3ff` | [0](https://github.com/bearcraft-studios/gridcraft-android/compare/72d5bfc0729d0966e9bd966c2eabaa0312eea3ff...72d5bfc0729d0966e9bd966c2eabaa0312eea3ff) | not in snapshot |
| [lightcraft](https://github.com/storytold/lightcraft) | `510d14136735c0687b191668c3ab8a97b26b4a9e` | [6918](https://github.com/storytold/lightcraft/compare/433c2bc38c3501c16358a931254bcd4ba8174c1d...510d14136735c0687b191668c3ab8a97b26b4a9e) | not in snapshot |
| [lightcraft-android](https://github.com/bearcraft-studios/lightcraft-android) | `0378c7ee5a430ffc7ba1907325c0ae2314b7b1cf` | [0](https://github.com/bearcraft-studios/lightcraft-android/compare/0378c7ee5a430ffc7ba1907325c0ae2314b7b1cf...0378c7ee5a430ffc7ba1907325c0ae2314b7b1cf) | not in snapshot |
| [loopcraft](https://github.com/storytold/loopcraft) | `a4507f442d0baa9cb7d64736e9e78fbdee5d28aa` | [2127](https://github.com/storytold/loopcraft/compare/7a36f4dfed99515c6a143f9cd46de58de30e08c3...a4507f442d0baa9cb7d64736e9e78fbdee5d28aa) | 98 |
| [materialcraft](https://github.com/storytold/materialcraft) | `7b035dfdfab5e7fec19ddb35bba6e393ebd6296e` | [698](https://github.com/storytold/materialcraft/compare/66d9cd293a48d1f2e02976df55de6033f8507298...7b035dfdfab5e7fec19ddb35bba6e393ebd6296e) | not in snapshot |
| [pdfcraft](https://github.com/storytold/pdfcraft) | `04ca55ba5130260adc25934746d8f6a14d93fc09` | [6887](https://github.com/storytold/pdfcraft/compare/1303684851f45b0d798d34bfed78a90880516ef5...04ca55ba5130260adc25934746d8f6a14d93fc09) | 0 |
| [pdfcraft-android](https://github.com/bearcraft-studios/pdfcraft-android) | `6873a87e0acecae61c0ac02422deb99e890abdf7` | [17](https://github.com/bearcraft-studios/pdfcraft-android/compare/c643244e0e00c1f0b746ceaff4661a91921e907e...6873a87e0acecae61c0ac02422deb99e890abdf7) | 0 |
| [photocraft](https://github.com/storytold/photocraft) | `8b1f1312a2b53541a1de5a3fa513bd37de49ec39` | [≥10,000](https://github.com/storytold/photocraft/compare/5d9c57e60db966382abda2638d0ccbb7489d8ee7...8b1f1312a2b53541a1de5a3fa513bd37de49ec39) | not in snapshot |
| [procraft](https://github.com/bearcraft-studios/procraft) | `0c29d4d142b281221aaec20f8074cbd7941c7800` | [1269](https://github.com/bearcraft-studios/procraft/compare/c2f7518d03141c746a365f90d8df05a44ddef002...0c29d4d142b281221aaec20f8074cbd7941c7800) | not in snapshot |
| [solidcraft](https://github.com/tangency-labs/solidcraft) | `8ad678ca5d06438e6c3c7969f0498cba452bb4af` | [≥10,000](https://github.com/tangency-labs/solidcraft/compare/9d9bd859f1bf06067888213a11f5f7bd7320071e...8ad678ca5d06438e6c3c7969f0498cba452bb4af) | not in snapshot |
| [soundcraft](https://github.com/storytold/soundcraft) | `ea357524b866abb671247db67883466958a288ca` | [≥10,000](https://github.com/storytold/soundcraft/compare/8444edf075eae24ad37b128675c939fd5d370a60...ea357524b866abb671247db67883466958a288ca) | 571 |
| [texturecraft](https://github.com/storytold/texturecraft) | `f686eb0220373a47be21f6012841f80837b43d35` | [978](https://github.com/storytold/texturecraft/compare/fe53df88fb145a6206122a71fe7ab997b3df6fd0...f686eb0220373a47be21f6012841f80837b43d35) | not in snapshot |
| [vectorcraft](https://github.com/storytold/vectorcraft) | `984a9cef2a84f158c74b9e60f73eefd97eaf5a4c` | [≥10,000](https://github.com/storytold/vectorcraft/compare/4ee0ef231aa31f50192f0072554fa390957532bf...984a9cef2a84f158c74b9e60f73eefd97eaf5a4c) | not in snapshot |
| [wordcraft](https://github.com/storytold/wordcraft) | `fe0abc2444c1a852357e7601a5fd8035bdce8dd1` | [5914](https://github.com/storytold/wordcraft/compare/242e850aaad6bf38e1cd2be4122cc7cb9e5a15a8...fe0abc2444c1a852357e7601a5fd8035bdce8dd1) | not in snapshot |
| [wordcraft-android](https://github.com/bearcraft-studios/wordcraft-android) | `b2b7cf913c6f61604062e2db30962f32ec921b11` | [0](https://github.com/bearcraft-studios/wordcraft-android/compare/b2b7cf913c6f61604062e2db30962f32ec921b11...b2b7cf913c6f61604062e2db30962f32ec921b11) | not in snapshot |

## Verification

`cargo test -p splice-engine --locked`: 58 passed. `cargo build --locked -p nf-cli` passed. The Splice Vitest suite passed against that Rust binary (41 tests), and all production-web Node suites passed (46 tests). Focused TypeScript checking passed for the Splice API and new end-to-end test. Hosted native and browser checks remain required. `cargo fmt --all --check` reports pre-existing formatting drift across the base workspace; only the new Rust test blocks were formatted. No physical device or release was tested.
