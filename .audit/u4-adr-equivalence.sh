#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
W="$PWD"
SCRATCH="${U4_SCRATCH:-${TMPDIR:-/tmp}/u4-adr-equivalence}"
OUT="${OUT:-.audit/u4-adr-equivalence.tsv}"
BASE=refs/hancrafted/no-base
HC="${HC:-$W/dist/hancrafted}"
REPOS="${REPOS:-typescript-ai-harness=$HOME/Developer/typescript-ai-harness skills=$HOME/Developer/skills markdown-harness=$HOME/Developer/markdown-harness cli=$W}"
mkdir -p "$SCRATCH"
[ -n "${NO_BUILD:-}" ] || { npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null; } || exit 9
printf 'repo\tvariant\tcommit\tarchgate_source\tarchgate_version\tpackage_pin\tarchgate_exit_raw\thancrafted_exit\thancrafted_console_exit\ttotal\tfailed\tviolations_archgate\tviolations_hancrafted\tonly_archgate\tonly_hancrafted\tconsole_same\tstderr_same\tbare_archgate_exit_raw\tverdict\n' > "$OUT"
status=0
seed_violations() {
  local dir="$1" adr place
  adr=$(ls "$dir"/.archgate/adrs/*.md | head -1)
  grep -v '^## Context' "$adr" > "$adr.planted" && mv "$adr.planted" "$adr"
  for place in src packages/adr/src; do
    [ "$place" = src ] || [ -d "$dir/$place" ] || continue
    mkdir -p "$dir/$place"
    printf '// planted comment\nexport const planted = 1;\n' > "$dir/$place/utils.ts"
    printf "import { describe, it } from 'vitest';\ndescribe('planted', () => {\n  it('x', () => {});\n});\n" > "$dir/$place/planted.test.ts"
  done
}
commit_as_base() {
  local dir="$1" tree commit
  git -C "$dir" add -A
  tree=$(git -C "$dir" write-tree)
  commit=$(GIT_AUTHOR_NAME=plant GIT_AUTHOR_EMAIL=plant@example.invalid GIT_COMMITTER_NAME=plant GIT_COMMITTER_EMAIL=plant@example.invalid \
    git -C "$dir" commit-tree "$tree" -p HEAD -m 'planted violations, committed')
  git -C "$dir" update-ref HEAD "$commit"
  git -C "$dir" for-each-ref --format='%(refname)' refs/remotes | while IFS= read -r ref; do
    [ "${ref##*/}" = HEAD ] || git -C "$dir" update-ref "$ref" "$commit"
  done
  git -C "$dir" update-ref refs/remotes/origin/main "$commit"
  printf 'an untracked change, so plain archgate judges this file only\n' > "$dir/u4-touched.txt"
}
breakrule() {
  printf 'export default {{{\n' >> "$(ls "$1"/.archgate/adrs/*.rules.ts | head -1)"
}
compare() {
  local dir="$1" run="$2" pinned="$3"
  rm -rf "$run"; mkdir -p "$run"
  (cd "$dir" && "$pinned" check --base "$BASE" --output json >"$run/archgate.json" 2>"$run/archgate.err" </dev/null; echo $? >"$run/archgate.code")
  (cd "$dir" && "$pinned" check --base "$BASE" --output console >"$run/archgate-console.out" 2>"$run/archgate-console.err" </dev/null)
  (cd "$dir" && "$pinned" check >/dev/null 2>&1 </dev/null; echo $? >"$run/archgate-bare.code")
  (cd "$dir" && "$HC" adr check --output json >"$run/hancrafted.json" 2>"$run/hancrafted.err" </dev/null; echo $? >"$run/hancrafted.code")
  (cd "$dir" && "$HC" adr check >"$run/hancrafted-console.out" 2>"$run/hancrafted-console.err" </dev/null; echo $? >"$run/hancrafted-console.code")
  node "$W/.audit/u4-adr-equivalence-compare.mjs" "$run" 2>"$run/compare.err"
}
for entry in $REPOS; do
  name="${entry%%=*}"
  origin="${entry#*=}"
  dir="$SCRATCH/$name"
  if [ -d "$dir/.git" ]; then
    git -C "$dir" fetch -q --prune origin && git -C "$dir" reset -q --hard FETCH_HEAD && git -C "$dir" clean -fdq
  else
    git clone -q --no-hardlinks "$origin" "$dir" || { printf '%s\tCLONE-FAILED\n' "$name" | tee -a "$OUT"; status=1; continue; }
  fi
  lock=$(shasum "$dir/package-lock.json" | cut -d' ' -f1)
  if [ ! -d "$dir/node_modules" ] || [ "$(cat "$dir/node_modules/.u4-lock" 2>/dev/null)" != "$lock" ]; then
    (cd "$dir" && npm ci --no-audit --no-fund >"$SCRATCH/$name.npm-ci.log" 2>&1) || { printf '%s\tNPM-CI-FAILED\n' "$name" | tee -a "$OUT"; status=1; continue; }
    printf '%s' "$lock" > "$dir/node_modules/.u4-lock"
  fi
  if [ -x "$dir/node_modules/.bin/archgate" ]; then source=pinned; pinned="$dir/node_modules/.bin/archgate"
  elif command -v archgate >/dev/null; then source=PATH; pinned=$(command -v archgate)
  else printf '%s\tNO-ARCHGATE\n' "$name" | tee -a "$OUT"; status=1; continue; fi
  version=$("$pinned" --version 2>/dev/null)
  pin=$(node -e 'const p=require(process.argv[1]);process.stdout.write((p.devDependencies?.archgate??p.dependencies?.archgate??"none"))' "$dir/package.json")
  for variant in clean planted broken-rule committed; do
    case "$variant" in
      planted) seed_violations "$dir" ;;
      broken-rule) git -C "$dir" checkout -q -- . && git -C "$dir" clean -fdq; breakrule "$dir" ;;
      committed) git -C "$dir" checkout -q -- . && git -C "$dir" clean -fdq; seed_violations "$dir"; commit_as_base "$dir" ;;
    esac
    run="$SCRATCH/$name.$variant.run"
    row=$(compare "$dir" "$run" "$pinned")
    [ -s "$run/compare.err" ] && sed "s/^/[$name $variant]/" "$run/compare.err" >&2
    printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$name" "$variant" "$(git -C "$dir" rev-parse --short HEAD)" "$source" "$version" "$pin" "$row" | tee -a "$OUT"
    case "$row" in *EQUAL) ;; *) status=1 ;; esac
  done
  git -C "$dir" checkout -q -- . && git -C "$dir" clean -fdq
done
exit $status
