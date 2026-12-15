#!/usr/bin/env bash
# Usage: u6c5-dogfood-proof.sh <scratch dir> (a fresh clone of refine-dogfood is made inside it)
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRATCH="${1:?scratch dir}"
BIN="$HERE/dist/hancrafted"
SRC="${DOGFOOD_SRC:-$HOME/Developer/refine-dogfood}"
CLONE="$SCRATCH/dog"
rm -rf "$CLONE" "$SCRATCH/shim" "$SCRATCH/gh-calls.log"
mkdir -p "$SCRATCH/shim"
printf '#!/bin/sh\necho "gh $*" >> %s/gh-calls.log\nexit 1\n' "$SCRATCH" > "$SCRATCH/shim/gh"
chmod +x "$SCRATCH/shim/gh"
export PATH="$SCRATCH/shim:$PATH"
git clone -q "$SRC" "$CLONE" && cp -R "$SRC/node_modules" "$CLONE/node_modules"
cd "$CLONE" || exit 9
commit() { git add -A && git -c user.email=t@example.com -c user.name=scratch commit -qm "$1"; }
step() { printf '\n## %s\n\n```\n$ hancrafted %s\n' "$1" "$2"; shift; }
run() {
  local title="$1"; shift
  printf '\n### %s\n\n```\n$ hancrafted %s\n' "$title" "$*"
  "$BIN" "$@" 2>&1 | grep -vE '^    |^npm warn|^$|looking for funding|npm fund|npm audit|vulnerabilit|^To address' | cut -c1-200
  local code="${PIPESTATUS[0]}"
  printf 'exit %s\n```\n' "$code"
  LAST="$code"
}
run '1. --check on the clone made by the pre-manifest binary' update --check
run '2. update without flags (conflicts refuse, nothing written)' update
printf 'files changed after the refused run: %s\n' "$(git status --porcelain | wc -l | tr -d ' ')"
run '3. update with the keep and force flags the conflicts need' update --keep=.fallowrc.json --force=evals/harness/metadata.pure.ts
commit 'update to the current binary'
run '4. second update' update
printf 'files changed after the second run: %s\n' "$(git status --porcelain | wc -l | tr -d ' ')"
run '5. --check after the second run' update --check
node "$HERE/.audit/u6c5-dogfood-drift.mjs" "$CLONE" || { printf 'the drift step failed, so steps 6 to 9 would test nothing\n'; exit 1; }
commit 'simulate an older binary: older fallow range and older ask-matt entry'
printf '\n(drift applied: devDependencies.fallow ~3.50.0 and skill ask-matt at ref older-ref, the ask-matt folder and its computedHash as that older version installed them, all recorded as what the older binary wrote)\n'
run '6. --check with an older dev dependency and skill' update --check
run '7. update (real npm install and skills install in the scratch clone)' update
commit 'update the dev dependency and the skill'
run '8. second update' update
printf 'files changed after the second run: %s\n' "$(git status --porcelain | wc -l | tr -d ' ')"
run '9. --check' update --check
printf '\n### converged state\n\n```\n'
printf 'package.json fallow: %s\n' "$(jq -r .devDependencies.fallow package.json)"
printf 'installed fallow: %s\n' "$(jq -r .version node_modules/fallow/package.json)"
printf 'skills-lock ask-matt ref: %s\n' "$(jq -r '.skills["ask-matt"].ref' skills-lock.json)"
printf 'ask-matt folder has the older line: %s\n' "$(grep -c 'A line the older pinned version had' .agents/skills/ask-matt/SKILL.md)"
printf 'gh calls: %s\n' "$(wc -l < "$SCRATCH/gh-calls.log" | tr -d ' ')"
printf '```\n'
