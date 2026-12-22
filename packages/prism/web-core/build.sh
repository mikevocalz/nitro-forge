#!/bin/sh
# Run with bash or sh. Only maintainers rebuilding the checked-in binary need Rust.
set -eu
cd "$(dirname "$0")"
export RUSTFLAGS="--remap-path-prefix=${CARGO_HOME:-$HOME/.cargo}=/cargo --remap-path-prefix=$PWD=/prism"
cargo +1.90.0 build --locked --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/prism_web_core.wasm ../../../tooling/vendor/prism/core.wasm
chmod 644 ../../../tooling/vendor/prism/core.wasm
