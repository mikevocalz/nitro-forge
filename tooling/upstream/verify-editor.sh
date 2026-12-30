#!/usr/bin/env bash
# Called in a read-only build job, with dependencies and Chromium installed.
set -euo pipefail
case "$1" in
  prism|tally|pitch|folio|quill|production) export FORGE_VERIFY_EDITOR="$1" ;;
  *) exit 2 ;;
esac
corepack pnpm --filter @nitro-forge/editor-controls build
corepack pnpm --filter @nitro-forge/studio-workspace build:theme
corepack pnpm --filter @nitro-forge/studio-preview build
corepack pnpm --filter @nitro-forge/studio-preview test:render:build
