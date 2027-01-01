#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/../../.."
target=aarch64-unknown-qnx
export CARGO_TARGET_DIR="$PWD/target/marathon"
qnx="$PWD/packages/ignition/qnx"
cargo_args=(--config "$qnx/ports.toml" --config "resolver.lockfile-path='packages/ignition/qnx/Cargo.lock'")
engines=(--locked --target "$target" -p nf-sys --no-default-features --features quill,tally,pitch,folio,prism)
if [[ ${1:-} == --check-ports ]]; then
  graph=$(cargo +1.101.0 "${cargo_args[@]}" tree "${engines[@]}" -e normal,build --prefix none)
  for v in 0.3.4 0.4.3; do
    grep -F "getrandom v$v (https://github.com/qnx-ports/getrandom-rs?rev=" <<<"$graph"
  done
  exit 0
fi
: "${QNX_HOST:?Source the QNX SDP 8 environment first}"
: "${QNX_TARGET:?Source the QNX SDP 8 environment first}"
export CC_aarch64_unknown_qnx="qcc -Vgcc_ntoaarch64le"
export CXX_aarch64_unknown_qnx="q++ -Vgcc_ntoaarch64le"
export AR_aarch64_unknown_qnx=ntoaarch64-ar
command -v q++ >/dev/null
RUSTC_BOOTSTRAP=1 cargo +1.101.0 "${cargo_args[@]}" build -Zbuild-std=std,panic_abort \
  --release "${engines[@]}"
out="$CARGO_TARGET_DIR/$target/release"
cpp=packages/ignition/cpp
q++ -Vgcc_ntoaarch64le -std=c++20 -I"$cpp" packages/ignition/qnx/smoke.cpp \
  "$cpp/ForgeRustSession.cpp" "$out/libnf_sys.a" -o "$out/forge-smoke"
printf '%s\n' "$out/libnf_sys.a" "$out/forge-smoke"
