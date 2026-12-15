PLANT_BASELINES="${PLANT_BASELINES:-$(mktemp -d)}"
PLANT_FORMAT="${PLANT_FORMAT:-failed}"
PLANT_DIST="${PLANT_DIST:-dist/hancrafted}"
PLANT_REBUILD="${PLANT_REBUILD:-npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null}"

plant_tree_changes() { git status --porcelain --untracked-files=no -- . ':!.audit/*.tsv'; }

plant_git() { git -c core.quotePath=false "$@"; }

plant_untracked() { plant_git ls-files -z -o --exclude-standard -- . ':!.audit/*.tsv' | LC_ALL=C sort -z; }

plant_staged_new() { plant_git diff -z --cached --name-only --relative --no-renames --diff-filter=A -- . ':!.audit/*.tsv'; }

plant_only_in_first() {
  python3 -c '
import sys
first = open(sys.argv[1], "rb").read().split(b"\0")
second = set(open(sys.argv[2], "rb").read().split(b"\0"))
sys.stdout.buffer.write(b"".join(name + b"\0" for name in sorted(set(first) - second) if name))
' "$1" "$2"
}

PLANT_LISTS=$(mktemp -d)
PLANT_ADDED="$PLANT_LISTS/added"
: > "$PLANT_ADDED"

PLANT_KEPT=''

plant_keep_untracked() {
  local file
  PLANT_KEPT=$(mktemp -d)
  while IFS= read -r -d '' file; do
    [ -n "$file" ] || continue
    mkdir -p -- "$PLANT_KEPT/$(dirname -- "$file")"
    cp -P -p -- "$file" "$PLANT_KEPT/$file"
  done < "$1"
}

plant_put_back_untracked() {
  local file
  [ -n "$PLANT_KEPT" ] || return 0
  while IFS= read -r -d '' file; do
    file="${file#./}"
    [ -f "$file" ] && [ ! -L "$PLANT_KEPT/$file" ] && cmp -s -- "$PLANT_KEPT/$file" "$file" && continue
    [ -L "$file" ] && [ -L "$PLANT_KEPT/$file" ] && [ "$(readlink -- "$file")" = "$(readlink -- "$PLANT_KEPT/$file")" ] && continue
    mkdir -p -- "$(dirname -- "$file")"
    rm -rf -- "$file"
    cp -P -p -- "$PLANT_KEPT/$file" "$file"
    echo "put back: $file, an untracked file the plant or its check changed" >&2
  done < <(cd "$PLANT_KEPT" && find . \( -type f -o -type l \) -print0)
  rm -rf -- "$PLANT_KEPT"
  PLANT_KEPT=''
}

plant_remove_added() {
  local file
  while IFS= read -r -d '' file; do
    [ -n "$file" ] || continue
    rm -f -- "$file"
    rmdir -p -- "$(dirname -- "$file")" 2>/dev/null || true
  done < "$PLANT_ADDED"
}

plant_revert() {
  git reset -q -- . ':!.audit/*.tsv'
  git checkout -q HEAD -- . ':!.audit/*.tsv'
  plant_remove_added
}

plant_added_left() {
  local file
  while IFS= read -r -d '' file; do
    [ -n "$file" ] && [ -e "$file" ] && printf '%s ' "$file"
  done < "$PLANT_ADDED"
}

[ -z "$(plant_tree_changes)" ] || { echo "commit or stash before planting: a plant ends in git checkout" >&2; exit 8; }

swap() {
  python3 -c '
import sys
path, old, new = sys.argv[1:4]
text = open(path).read()
hits = text.count(old)
if hits == 0:
    sys.exit("plant target missing in " + path + ": " + old)
if hits > 1:
    sys.exit("plant target matched " + str(hits) + " times in " + path + ": " + old)
open(path, "w").write(text.replace(old, new, 1))
' "$1" "$2" "$3"
}
export -f swap

pad() {
  python3 -c '
import sys
path, total = sys.argv[1], int(sys.argv[2])
lines = open(path).read().split("\n")
while len(lines) - 1 < total:
    lines.insert(-1, "")
open(path, "w").write("\n".join(lines))
' "$1" "$2"
}
export -f pad

node_edit() { printf "node -e \"const fs=require('fs');const f='%s';const p=JSON.parse(fs.readFileSync(f));%s;fs.writeFileSync(f,JSON.stringify(p,null,2)+'\\\\n')\"" "$1" "$2"; }

plant_fingerprint() {
  {
    plant_git status --porcelain=v1 -z
    plant_git diff HEAD 2>/dev/null
    plant_git ls-files -z -o --exclude-standard | while IFS= read -r -d '' file; do
      printf '%s\0' "$file"
      shasum < "$file" 2>/dev/null
    done
  } | shasum
}

plant_applied() {
  local before after
  before=$(plant_fingerprint)
  plant_untracked > "$PLANT_LISTS/untracked"
  plant_keep_untracked "$PLANT_LISTS/untracked"
  bash -ec "$1"; local applied=$?
  { plant_untracked; plant_staged_new; } > "$PLANT_LISTS/now"
  plant_only_in_first "$PLANT_LISTS/now" "$PLANT_LISTS/untracked" > "$PLANT_ADDED"
  [ "$applied" -eq 0 ] || return 1
  after=$(plant_fingerprint)
  [ "$before" != "$after" ]
}

plant_baseline() {
  local key; key=$(printf '%s' "$1" | shasum | cut -d' ' -f1)
  [ -f "$PLANT_BASELINES/$key" ] || { bash -c "$1" >/dev/null 2>&1; echo $? > "$PLANT_BASELINES/$key"; }
  cat "$PLANT_BASELINES/$key"
}

plant_verdict() {
  local clean="$1" planted="$2" verdict=RED
  [ "$clean" -ne 0 ] && verdict=DIRTY-BASELINE
  [ "$planted" -eq 0 ] && verdict=STAYED-GREEN
  printf '%s' "$verdict"
}

plant_row() {
  local rule="$1" what="$2" check="$3" clean="$4" planted="$5" verdict="$6" log="${7:-}" failed first count assertion
  case "$PLANT_FORMAT" in
    failed)
      failed=$(printf '%s' "$log" | grep -o 'FAIL in [a-z, -]*' | head -1)
      printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$verdict${failed:+ ($failed)}" ;;
    plain)
      printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$verdict" ;;
    bare)
      printf '%s\t%s\t%s\t%s\t%s\n' "$rule" "$check" "$clean" "$planted" "$verdict" ;;
    vitest)
      first=$(printf '%s' "$log" | grep -m1 '×' | sed 's/^[[:space:]]*//' | cut -c1-110)
      count=$(printf '%s' "$log" | grep -c '^ *×')
      assertion=$(printf '%s' "$log" | grep -m1 -E 'AssertionError|AbortError' | cut -c1-110)
      printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$verdict" "$count" "$first" "$assertion" ;;
    *) echo "unknown PLANT_FORMAT: $PLANT_FORMAT" >&2; exit 9 ;;
  esac | tee -a "$OUT"
}

plant_missing() {
  echo "MISSING-TARGET: $2 (the plant did not apply; the check did not run)" >&2
  plant_row "$1" "$2" "$3" "$4" "-" "MISSING-TARGET" ""
}

plant_dist_print() {
  if [ -f "$PLANT_DIST" ]; then shasum < "$PLANT_DIST"; else echo absent; fi
}

plant_restore() {
  local rule="$1" what="$2" check="$3" clean="$4" planted="$5" dist_before="$6" left
  plant_revert
  plant_put_back_untracked
  if [ "$(plant_dist_print)" != "$dist_before" ]; then
    if [ "$dist_before" = absent ]; then rm -f "$PLANT_DIST"; else bash -c "$PLANT_REBUILD" || left="$PLANT_DIST could not be rebuilt"; fi
  fi
  left="${left:-$(plant_tree_changes | tr '\n' ' ')$(plant_added_left)}"
  : > "$PLANT_ADDED"
  [ -z "$left" ] && return 0
  echo "LEAKED: $what (revert left: $left); every later plant would read this tree, so the run stops" >&2
  plant_row "$rule" "$what" "$check" "$clean" "$planted" "LEAKED" ""
  exit 10
}

plant() {
  local rule="$1" what="$2" check="$3" doit="$4" clean planted log dist_before
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  clean=$(plant_baseline "$check")
  dist_before=$(plant_dist_print)
  if ! plant_applied "$doit"; then
    plant_restore "$rule" "$what" "$check" "$clean" "-" "$dist_before"
    plant_missing "$rule" "$what" "$check" "$clean"
    return 0
  fi
  log=$(bash -c "$check" 2>&1); planted=$?
  plant_restore "$rule" "$what" "$check" "$clean" "$planted" "$dist_before"
  plant_row "$rule" "$what" "$check" "$clean" "$planted" "$(plant_verdict "$clean" "$planted")" "$log"
}

plantswap() {
  export PLANT_FILE="$4" PLANT_OLD="$5" PLANT_NEW="$6"
  plant "$1" "$2" "$3" 'swap "$PLANT_FILE" "$PLANT_OLD" "$PLANT_NEW"'
}

retired() {
  [ -z "${ONLY_PLANT:-}" ] || [[ "$2" == *"$ONLY_PLANT"* ]] || return 0
  local tail=''
  [ "$PLANT_FORMAT" = vitest ] && tail=$'\t\t\t'
  printf '%s\t%s\t-\t-\t-\tRETIRED: %s%s\n' "$1" "$2" "$3" "$tail" | tee -a "$OUT"
}
