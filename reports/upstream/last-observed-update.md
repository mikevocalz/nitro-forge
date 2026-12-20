# ArtCraft source changes requiring review

This PR updates **observed** Git heads only. No code is admitted,
compiled, linked, shipped, or enabled in an editor by this change.

| Candidate | Previously observed | New observed | Compare | Admitted source |
| --- | --- | --- | --- | --- |
| deckcraft | `68caaba78566` | `f2a99ed8e3e3` | [review diff](https://github.com/storytold/deckcraft/compare/68caaba785661d03c61310ded8dc46e45423c0ad...f2a99ed8e3e3a8b9ad895ed28561eadcf8ce7d74) | not admitted |
| vectorcraft | `148691572763` | `74226bb44307` | [review diff](https://github.com/storytold/vectorcraft/compare/1486915727638d7702dc0264ae3c0f0a2d495c87...74226bb443075db02929ee6d96d4aaaad644bfd6) | not admitted |
| figcraft | `f0e237aa4731` | `7de86388882b` | [review diff](https://github.com/storytold/figcraft/compare/f0e237aa4731f0cbd701dfbfa9d2ac71904fb916...7de86388882bf35b23fb5151ffa1d08aa4a15adb) | not admitted |
| lightcraft | `6723028a62d7` | `9fda79ce554a` | [review diff](https://github.com/storytold/lightcraft/compare/6723028a62d76f9d99e744f6b899674a1e0584b5...9fda79ce554a983b0f2d868d64d2f578765c81ca) | not admitted |
| craft-libs | `e38a9b0a8005` | `2b7a350b6de8` | [review diff](https://github.com/storytold/craft-libs/compare/e38a9b0a80051ce3b0c4f22a588c5378d4ee438f...2b7a350b6de84b51ab0e53c720792906cbf7280b) | not admitted |
| loopcraft | `2ac7abc739f9` | `a8f03bf63b11` | [review diff](https://github.com/storytold/loopcraft/compare/2ac7abc739f921edd1ca5ce4c97de61560becca2...a8f03bf63b1191e0b69f4b98cdef11c6f3462890) | not admitted |
| cadcraft | `0673a4aade23` | `8ba4ac547b9f` | [review diff](https://github.com/storytold/cadcraft/compare/0673a4aade2399d32d160c95448a2ae5a5d960d9...8ba4ac547b9f402689344e457f9f43d288f834c4) | not admitted |
| solidcraft | `aedad533f4f1` | `040be9a51274` | [review diff](https://github.com/tangency-labs/solidcraft/compare/aedad533f4f17cc75aff3f2fb2a4ad46e213375f...040be9a5127482adbe824ff0e2f1ffcc74863475) | not admitted |

Required follow-up: reviewer classifies merged upstream PRs, security,
licenses/NOTICE and transitive dependencies; updates tested adapters in a
separate PR after iOS/Android/WASM and document behavior evidence.
