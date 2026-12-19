# ArtCraft source changes requiring review

This PR updates **observed** Git heads only. No code is admitted,
compiled, linked, shipped, or enabled in an editor by this change.

| Candidate | Previously observed | New observed | Compare | Admitted source |
| --- | --- | --- | --- | --- |
| pdfcraft | `640fe6651272` | `062efe5250c4` | [review diff](https://github.com/storytold/pdfcraft/compare/640fe6651272a9624b33e842ccef125039d1862f...062efe5250c405a5c6269da1f3fa37324c4133af) | not admitted |
| lightcraft | `1e14fd7b57d8` | `ad93b9a01ae8` | [review diff](https://github.com/storytold/lightcraft/compare/1e14fd7b57d8486c066fd92f70d35fbc6ead6320...ad93b9a01ae8515287d9ddcf9f9fceb47e90fce5) | not admitted |
| craft-libs | `9a3c1058c89c` | `9445575783d0` | [review diff](https://github.com/storytold/craft-libs/compare/9a3c1058c89ce865e0e55185cc0cb990620f7886...9445575783d0144db44cc12f3ef4500e03ee5e4c) | not admitted |

Required follow-up: reviewer classifies merged upstream PRs, security,
licenses/NOTICE and transitive dependencies; updates tested adapters in a
separate PR after iOS/Android/WASM and document behavior evidence.
