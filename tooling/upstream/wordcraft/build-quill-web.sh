#!/usr/bin/env bash
# Build the Quill browser renderer from WordCraft's tag and locked Cargo graph.
# The same archive feeds the ordinary web app and the offline native WebView.
set -euo pipefail
[[ $# == 1 ]] || { echo 'Usage: build-quill-web.sh <new-output.zip>' >&2; exit 2; }
patches=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$patches/../../.." && pwd)
output=$(realpath -m "$1")
[[ ! -e "$output" ]] || { echo "Output already exists: $output" >&2; exit 1; }
version=$(node -p "require(process.argv[1]).version" "$root/packages/quill/embedding/wordcraft-release.json")
[[ $version =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
mkdir -p "$(dirname "$output")"
work=$(mktemp -d)
trap 'rm -rf -- "$work"' EXIT
export CARGO_HOME="$work/cargo-home" CARGO_TARGET_DIR="$work/target"
export CARGO_NET_GIT_FETCH_WITH_CLI=true
# Trunk expects a boolean when CI sets NO_COLOR.
export NO_COLOR=true
# Large UI crates exceed the memory of a small release runner when built together.
export CARGO_BUILD_JOBS="${CARGO_BUILD_JOBS:-1}" BINARYEN_CORES="${BINARYEN_CORES:-2}"
export RAYON_NUM_THREADS="${RAYON_NUM_THREADS:-1}"
checkout() {
  git -C "$work" init -q "$1"
  git -C "$work/$1" fetch -q --depth 1 "https://github.com/storytold/$1.git" "$2"
  git -C "$work/$1" checkout -q --detach FETCH_HEAD
}
checkout wordcraft "refs/tags/v$version"
cd "$work/wordcraft"
if [[ "$version" != 0.20.2 ]]; then
  expected=$(node -p "require(process.argv[1]).sourceSha" "$root/packages/quill/embedding/wordcraft-release.json")
  [[ "$expected" =~ ^[0-9a-f]{40}$ && "$(git rev-parse HEAD)" == "$expected" ]] || {
    echo "WordCraft source does not match its release pin." >&2
    exit 1
  }
fi
readarray -t pins < <(python3 - <<'PY'
import pathlib, re, tomllib
lock = tomllib.loads(pathlib.Path('Cargo.lock').read_text())
review = next(p for p in lock['package'] if p['name'] == 'craft-review')
assert review['source'].startswith('git+https://github.com/storytold/craft-libs?rev=')
release = pathlib.Path('.github/workflows/release.yml').read_text()
for value in [review['source'].split('#')[1], pathlib.Path('craft-i18n.rev').read_text().strip(),
              re.search(r'^\s*craft-fonts-ref: ([a-f0-9]{40})$', release, re.M)[1]]:
    assert re.fullmatch(r'[a-f0-9]{40}', value)
    print(value)
PY
)
[[ ${#pins[@]} -eq 3 ]]
checkout craft-i18n "${pins[1]}"
checkout craft-fonts "${pins[2]}"
export CRAFT_I18N_DIR="$work/craft-i18n" CRAFT_FONTS_DIR="$work/craft-fonts"
export CRAFT_I18N_REQUIRED=1 CRAFT_FONTS_REQUIRED=1
cargo fetch --locked --target wasm32-unknown-unknown
# This private Cargo home is discarded after the build. Leave the caller's
# source caches and all application dependency versions intact.
mapfile -t review_files < <(find "$CARGO_HOME/git/checkouts" -path '*/crates/review/src/ui/avatar.rs')
[[ ${#review_files[@]} -eq 1 ]]
libs=$(git -C "$(dirname "${review_files[0]}")" rev-parse --show-toplevel)
[[ $(git -C "$libs" rev-parse HEAD) == "${pins[0]}" ]]
git -C "$libs" apply "$patches/rounded-avatars.patch"
# WordCraft 0.21 introduced stateful knobs. Preserve its off/on/disabled
# treatment and select the matching patch for both rebuilds and distribution.
corners="$patches/scoped-control-corners.patch"
if [[ "$version" != 0.20.2 ]]; then corners="$patches/stateful/scoped-control-corners.patch"; fi
git -C "$libs" apply "$corners"
git apply "$patches/font-picker.patch" "$patches/title-controls.patch"
# Ship the Rust release build and wasm-bindgen output. The upstream optional
# Binaryen pass can still be enabled for smaller transfers on larger builders.
wasm_opt="${QUILL_WASM_OPT_LEVEL:-0}"
case "$wasm_opt" in
  0)
    grep -q 'data-wasm-opt="z"' apps/wordcraft-web/index.html
    sed -i 's/data-wasm-opt="z"/data-wasm-opt="0"/' apps/wordcraft-web/index.html
    ;;
  z) ;;
  *) echo 'QUILL_WASM_OPT_LEVEL must be 0 or z.' >&2; exit 2 ;;
esac

export WORDCRAFT_BUILD_SHA=$(git rev-parse HEAD)
export WORDCRAFT_BUILD_DATE=$(git show -s --format=%cs HEAD)
trunk_version=$(trunk --version | awk '{print $2}')
bindgen_version=$(python3 - <<'BINDGEN'
import pathlib, tomllib
lock = tomllib.loads(pathlib.Path('Cargo.lock').read_text())
print(next(crate['version'] for crate in lock['package'] if crate['name'] == 'wasm-bindgen'))
BINDGEN
)
bash packaging/web/package.sh
# Include the exact source revision and applied changes in the derivative.
archive="dist/release/wordcraft-web-$version.zip"
package="wordcraft-web-$version"
mkdir "$work/stamp"
(
  cd "$work/stamp"
  mkdir "$package"
  cp "$corners" "$patches/"{rounded-avatars,font-picker,title-controls}.patch "$package/"
  {
    echo "WordCraft source: $WORDCRAFT_BUILD_SHA"
    echo "craft-libs source: ${pins[0]}"
    echo "craft-i18n source: ${pins[1]}"
    echo "craft-fonts source: ${pins[2]}"
    echo "Profile: release"
    echo "Trunk: $trunk_version"
    echo "wasm-bindgen: $bindgen_version"
    echo "wasm-opt: $wasm_opt"
    echo "Quill includes the source patches distributed beside this notice."
  } > "$package/QUILL-BUILD.txt"
  zip -q "$work/wordcraft/$archive" "$package/"{rounded-avatars.patch,scoped-control-corners.patch,font-picker.patch,title-controls.patch,QUILL-BUILD.txt}
)
cp "$archive" "$output"
sha256sum "$output"
