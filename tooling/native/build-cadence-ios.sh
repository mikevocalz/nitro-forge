#!/usr/bin/env bash
set -euo pipefail

if [[ $# -ne 4 ]]; then
  echo "Usage: build-cadence-ios.sh PROJECT SCHEME DERIVED_DATA LOG" >&2
  exit 2
fi
: "${FORGE_IOS_UDID:?The prewarmed simulator UDID is required}"
if [[ ! "$FORGE_IOS_UDID" =~ ^[[:xdigit:]]{8}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{4}-[[:xdigit:]]{12}$ ]]; then
  echo "Invalid simulator UDID: $FORGE_IOS_UDID" >&2
  exit 2
fi
project=$1
scheme=$2
derived=$3
log=$4

# Do not pass -sdk iphonesimulator: it can also retarget SwiftPM's host
# macro executable to the simulator. The explicit destination selects the
# simulator SDK while leaving compiler plugins on the macOS host.
if ! xcodebuild -project "$project" -scheme "$scheme" -configuration Debug \
  -destination "platform=iOS Simulator,id=$FORGE_IOS_UDID" \
  -IDEPackageEnablePrebuilts=NO -derivedDataPath "$derived" \
  ONLY_ACTIVE_ARCH=YES CODE_SIGNING_ALLOWED=NO build > "$log" 2>&1; then
  tail -n 150 "$log" >&2
  exit 1
fi
tail -n 8 "$log"
