#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
: "${QNX_HOST:?Source the QNX SDP 8 environment first}"
: "${QNX_TARGET:?Source the QNX SDP 8 environment first}"
target=aarch64-unknown-qnx
export CARGO_TARGET_DIR="$PWD/target/marathon"
export CC_aarch64_unknown_qnx="qcc -Vgcc_ntoaarch64le"
export CXX_aarch64_unknown_qnx="q++ -Vgcc_ntoaarch64le"
export AR_aarch64_unknown_qnx=ntoaarch64-ar
command -v q++ >/dev/null
cargo +nightly build -Zbuild-std=std,panic_abort --locked --release \
  --target "$target" -p nf-sys --no-default-features \
  --features quill,tally,pitch,folio,prism
out="$CARGO_TARGET_DIR/$target/release"
cpp=packages/ignition/cpp
q++ -Vgcc_ntoaarch64le -std=c++20 -I"$cpp" packages/ignition/qnx/smoke.cpp \
  "$cpp/ForgeRustSession.cpp" "$out/libnf_sys.a" -o "$out/forge-smoke"
printf '%s\n' "$out/libnf_sys.a" "$out/forge-smoke"
