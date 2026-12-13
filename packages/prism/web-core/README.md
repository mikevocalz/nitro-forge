# Prism web project core

Each browser editor loads its own `core.wasm`. The core validates a complete
candidate project before accepting an edit or replacing the document. It owns
the current revision and up to 50 undo steps within a 128 MiB history budget.
The binding returns deeply frozen project views. Each image has an immutable
handle shared across revisions, and the binding releases its bytes when the
last reference leaves history.

Prism web files are versioned JSON with embedded PNG, JPEG or WebP data URLs.
The document schema is in `../embedding/model.ts`. The separate native Prism
engine continues to use NFD1. A project supports 512 pages including masters,
12,000 layers, 250,000 path nodes, 16 MiB of metadata and 96 MiB of encoded
image URLs. Each image and each page including bleed can contain up to
33,554,432 pixels and measure up to 16,384 pixels along either edge.

## Rebuild and test

The Vite and Expo builds copy the bundled module and notices from
`tooling/vendor/prism`. Only rebuilding this module requires Rust. From this
directory, use the following commands with Rustup and Node 24.

```sh
rustup toolchain install 1.90.0 --profile minimal --target wasm32-unknown-unknown
sh build.sh
cargo +1.90.0 test --locked --lib
node --experimental-strip-types --test binding.test.mjs
sha256sum ../../../tooling/vendor/prism/core.wasm
```

Keep the source, lockfile and binary in the same commit. Check the bundled
license file when dependencies change. The locked build supports
`CARGO_NET_OFFLINE=true` once Cargo has fetched the dependencies.
