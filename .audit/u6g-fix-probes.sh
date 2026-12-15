#!/usr/bin/env bash
# Usage: u6g-fix-probes.sh <binary> <out dir> <source repo>. Reruns the U6g review probes P1, P2, P4 and P6 on scratch clones of <source repo> with gh, npm and npx shimmed; writes <out dir>/probes.md.
set -u
BIN="$1"; OUT="$(mkdir -p "$2" && cd "$2" && pwd)"; SRC="$3"
LOG="$OUT/probes.md"; : > "$LOG"
SHIM="$OUT/shim"; mkdir -p "$SHIM"
for tool in gh npm npx; do printf '#!/bin/sh\necho "%s $*" >> %s/calls.log\nexit 0\n' "$tool" "$OUT" > "$SHIM/$tool"; chmod +x "$SHIM/$tool"; done
printf '#!/bin/sh\necho "gh $*" >> %s/calls.log\nexit 1\n' "$OUT" > "$SHIM/gh"
export PATH="$SHIM:$PATH"
G() { git -c user.email=s@example.com -c user.name=s "$@"; }
run() { local tag="$1"; shift; "$BIN" "$@" > "$OUT/last.log" 2>&1; local c=$?; printf '%s: exit %s\n' "$tag" "$c" >> "$LOG"; return 0; }
fresh() { rm -rf "$OUT/$1"; git clone -q "$SRC" "$OUT/$1"; cd "$OUT/$1" || exit 9; }
keeplist() { "$BIN" update --adopt 2>/dev/null | grep -oE '; answer with --keep=[^ ,]+|^conflict unknown [a-zA-Z]+:[^#]+' | sed -E 's/^; answer with --keep=//; s/^conflict unknown [a-zA-Z]+://' | sort -u | paste -sd, -; }
keeplist_old() { "$BIN" update --adopt --force=.none 2>/dev/null | grep -E '^conflict unknown ' | sed -E 's/^conflict unknown [a-zA-Z]+://; s/#.*$//' | sort -u | paste -sd, -; }

# P1: a present union dev dependency at the user's range; remove it after the adopt
fresh p1
K="$(keeplist)"; [ -n "$K" ] || K="$(keeplist_old)"
printf 'P1 keep list: %s\n' "$K" >> "$LOG"
run 'P1 adopt --keep' update --adopt "--keep=$K"
G add -A && G commit -qm adopt
printf 'P1 typescript recorded: %s\n' "$(python3 -c "import json;print(json.load(open('.hancrafted/manifest.json'))['parts'].get('json:package.json#/devDependencies/typescript'))")" >> "$LOG"
printf 'P1 union records: %s\n' "$(python3 -c "import json;print(sum(1 for v in json.load(open('.hancrafted/manifest.json'))['parts'].values() if v.get('policy')=='union'))")" >> "$LOG"
python3 - <<'PY'
import json;p=json.load(open('package.json'));del p['devDependencies']['typescript'];open('package.json','w').write(json.dumps(p,indent=2)+'\n')
PY
G commit -qam 'drop typescript'
run 'P1 check after removal' update --check
grep -E 'typescript' "$OUT/last.log" | sed 's/^/    /' >> "$LOG"

# P2: a hand-written skill folder with no lock
fresh p2
python3 - <<'PY'
import json;c=json.load(open('harness.config.json'));c['integrations']=['archgate','oxlint','oxfmt','vitest','knip','fallow','mutation','agent-docs','husky','skills'];open('harness.config.json','w').write(json.dumps(c,indent=2)+'\n')
PY
rm -f skills-lock.json; mkdir -p .agents/skills/ask-matt; printf '# my own skill\n' > .agents/skills/ask-matt/SKILL.md
G add -A && G commit -qm 'hand skill'
run 'P2 bare adopt' update --adopt
grep -E 'ask-matt' "$OUT/last.log" | sed 's/^/    /' >> "$LOG"
K2="$(keeplist)"; [ -n "$K2" ] || K2="$(keeplist_old)"
run 'P2 write run --keep' update --adopt "--keep=$K2"
grep -E 'ask-matt' "$OUT/last.log" | sed 's/^/    /' >> "$LOG"

# P4: a missing tool script under a kept path
fresh p4
run 'P4 bare adopt' update --adopt
grep -E 'scripts/test(;|$)' "$OUT/last.log" | sed 's/^/    /' >> "$LOG"
run 'P4 adopt --keep incl package.json' update --adopt "--keep=$K"
printf 'P4 scripts.test after: %s; record: %s\n' "$(python3 -c "import json;print(json.load(open('package.json'))['scripts'].get('test'))")" "$(python3 -c "import json;print(json.load(open('.hancrafted/manifest.json'))['parts'].get('json:package.json#/scripts/test'))")" >> "$LOG"

# P6: a tree adopted with --force, manifest removed: nothing to answer, then --force=.none
fresh p6
run 'P6 setup adopt --force' update --adopt --force
G add -A; G commit -qm forced; rm -rf .hancrafted; G add -A; G commit -qm 'no manifest'
run 'P6 bare adopt' update --adopt
grep -E '^adopt: [0-9]+ match|nothing was recorded' "$OUT/last.log" | sed 's/^/    /' >> "$LOG"
: > "$OUT/calls.log"
run 'P6 adopt --force=.none' update --adopt --force=.none
printf 'P6 files changed: %s; manifest: %s; gh calls: %s\n' "$(git status --porcelain | wc -l | tr -d ' ')" "$([ -e .hancrafted/manifest.json ] && echo recorded || echo absent)" "$(grep -c '^gh ' "$OUT/calls.log")" >> "$LOG"
