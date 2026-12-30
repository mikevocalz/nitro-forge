# ArtCraft source changes requiring review

This PR updates **observed** Git heads only. No code is admitted,
compiled, linked, shipped, or enabled in an editor by this change.

| Candidate | Previously observed | New observed | Compare | Admitted source |
| --- | --- | --- | --- | --- |
| photocraft | `c5f05869d511` | `1db00fb5fab0` | [review diff](https://github.com/storytold/photocraft/compare/c5f05869d51186b0b4472dddcee272c0720317a9...1db00fb5fab0bc5d4a39f18e9a59755727a32c5a) | not admitted |
| wordcraft | `bf362cf7251d` | `c0a849c3a804` | [review diff](https://github.com/storytold/wordcraft/compare/bf362cf7251d815eb000d6f8dc9a985c5353b980...c0a849c3a8041d7141425fb9fbb67d436bc60e86) | not admitted |
| vectorcraft | `74226bb44307` | `7acff152bd9d` | [review diff](https://github.com/storytold/vectorcraft/compare/74226bb443075db02929ee6d96d4aaaad644bfd6...7acff152bd9d679da1d8aecbf432923187a2f887) | not admitted |
| lightcraft | `9fda79ce554a` | `a5d48c42903b` | [review diff](https://github.com/storytold/lightcraft/compare/9fda79ce554a983b0f2d868d64d2f578765c81ca...a5d48c42903b4ce4aff307fd289c05dc67eac694) | not admitted |
| craft-libs | `2b7a350b6de8` | `56fbb719a639` | [review diff](https://github.com/storytold/craft-libs/compare/2b7a350b6de84b51ab0e53c720792906cbf7280b...56fbb719a63999d343ae590214bab7de69543740) | not admitted |
| loopcraft | `a8f03bf63b11` | `7c9eba2ab749` | [review diff](https://github.com/storytold/loopcraft/compare/a8f03bf63b1191e0b69f4b98cdef11c6f3462890...7c9eba2ab7494d8d1ecde9a2a974866fcab8bb55) | not admitted |

Required follow-up: reviewer classifies merged upstream PRs, security,
licenses/NOTICE and transitive dependencies; updates tested adapters in a
separate PR after iOS/Android/WASM and document behavior evidence.
