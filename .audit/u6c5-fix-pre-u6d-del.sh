#!/usr/bin/env bash
# Usage: u6c5-fix-pre-u6d-del.sh <scratch dir>. A project made by the binary from before U6d, whose user deleted nightly.yml; the current binary must not add nightly back.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRATCH="${1:?scratch dir}"
BIN="$HERE/dist/hancrafted"
OLD="$SCRATCH/preu6d"
PROJECT="$SCRATCH/proj"
rm -rf "$PROJECT" "$SCRATCH/shim2"
mkdir -p "$SCRATCH/shim2" "$PROJECT"
printf '#!/bin/sh\nexit 1\n' > "$SCRATCH/shim2/gh"
chmod +x "$SCRATCH/shim2/gh"
export PATH="$SCRATCH/shim2:$PATH"
if [ ! -d "$OLD" ]; then
  git -C "$HERE" worktree add -q --detach "$OLD" "${PRE_U6D_REF:-2daef763^1}" && (cd "$OLD" && npm ci --ignore-scripts --no-audit --no-fund >/dev/null 2>&1)
fi
cd "$PROJECT" || exit 9
git init -q -b main
printf '{ "name": "scratch", "version": "1.0.0" }\n' > package.json
commit() { git add -A && git -c user.email=t@example.com -c user.name=scratch commit -qm "$1"; }
commit start
node "$OLD/packages/cli/src/main.ts" init --yes >/dev/null 2>&1 || { echo "init by the old binary failed"; exit 9; }
git config --unset core.hooksPath
printf 'saved integrations: %s\n' "$(jq -c .integrations harness.config.json)"
printf 'nightly.yml written: %s\n' "$(test -f .github/workflows/nightly.yml && echo yes || echo no)"
commit 'init by the binary from before U6d'
git rm -q .github/workflows/nightly.yml; commit "user drops nightly"; ls -a .hancrafted 2>&1; "$BIN" update --check 2>&1 | grep -vE '^    '
printf 'check exit %s\n' "${PIPESTATUS[0]}"
"$BIN" update >/dev/null 2>&1; printf 'update exit %s\n' "$?"
commit update
"$BIN" update 2>&1 | tail -1; printf 'second update exit %s\n' "${PIPESTATUS[0]}"
"$BIN" update --check >/dev/null 2>&1; printf 'check exit %s\n' "$?"
printf 'saved integrations: %s\n' "$(jq -c .integrations harness.config.json)"
printf 'nightly.yml present: %s\n' "$(test -f .github/workflows/nightly.yml && echo yes || echo no)"
