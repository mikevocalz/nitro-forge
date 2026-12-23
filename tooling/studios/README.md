# Studio packages

`node tooling/studios/build.mjs [studio ...]` writes one installable package per studio to `artifacts/studios/`:
`@nitro-forge/{prism,quill,tally,pitch,folio,splice,cadence}-studio`.

Each holds one ES module, one stylesheet and a README with its install steps. React 19 is the only peer.

- `entries/` maps each studio to its public component. `root.tsx` holds the shared props, including `brand` (name, accent, mark).
- `scope-css.mjs` confines the stylesheet to `.forge-studio`, so its reset and `!important` utilities do not reach the host page. `node --test tooling/studios/scope-css.test.mjs` covers it.
- `setup.cjs` becomes `npx forge-<studio>-setup <folder>`. Quill, Tally and Pitch download their pinned engine and check its SHA-256. Prism and Folio copy files from the package.

These run in browsers. The native apps use the engine packages (`@nitro-forge/quill` and the rest).
