#!/usr/bin/env bash
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
WORK="$(mktemp -d)"
trap 'rm -rf "$WORK"' EXIT
mkdir -p "$WORK/current" "$WORK/cache"
git -C "$ROOT" archive HEAD package.json package-lock.json packages | tar -x -C "$WORK/current"
(cd "$WORK/current" && npm_config_cache="$WORK/cache" npm ci --ignore-scripts --no-audit --no-fund >/dev/null 2>&1) || exit 8
cd "$ROOT" && npm_config_cache="$WORK/cache" npm run -s smoke:update
