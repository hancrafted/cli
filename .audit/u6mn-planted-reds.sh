#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT="$PWD/.audit/u6mn-planted-reds.tsv"
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

HUSKY=packages/init/src/integrations/husky.pure.ts
FAST="npx vitest run packages/init/src/integrations/husky.test.ts"
SLOW="npx vitest run -c vitest.slow.config.ts packages/init/src/integrations/husky.slow.test.ts"
M1="M1 a managed hook block never lets an earlier or its own failure through"
N1="N1 the shipped pre-push checks the pushed commit, never the working tree"
T1="T1 a missing tool is skipped with a message, never failed on or downloaded"

plantswap "$M1" "the block no longer opens with the status guard" "$FAST" "$HUSKY" \
  '`${STOP_ON_EARLIER_FAILURE}\n${command}\n`' '`${command}\n`'
plantswap "$M1" "the block's command no longer exits on failure" "$FAST" "$HUSKY" \
  '  ${command} || exit 1\n' '  ${command}\n'
plantswap "$M1" "the block no longer opens with the status guard, through the real verify" "$SLOW" "$HUSKY" \
  '`${STOP_ON_EARLIER_FAILURE}\n${command}\n`' '`${command}\n`'
plantswap "$N1" "pre-push without verify runs npx tsc --noEmit again" "$FAST" "$HUSKY" \
  "'pre-push': { withVerify: hancrafted('push') }," "'pre-push': { withVerify: hancrafted('push'), without: 'npx tsc --noEmit' },"
plantswap "$T1" "hancrafted is called without the PATH probe" "$FAST" "$HUSKY" \
  "'command -v hancrafted >/dev/null 2>&1'" "'true'"
plant "$T1" "lint-staged runs through bare npx with no probe" "$FAST" \
  "swap $HUSKY \"'[ -x node_modules/.bin/lint-staged ]',\" \"'true',\" && swap $HUSKY \"'node_modules/.bin/lint-staged',\" \"'npx lint-staged',\""
plant "$M1" "the husky integration is the one before U6m and U6n (357d8a2a)" "$FAST" \
  "git show 357d8a2a:$HUSKY > $HUSKY"

U1="U1 update carries the new blocks to an adopter that holds the old ones"
row() { printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$@" | tee -a "$OUT"; }

adopter() {
  local binary="$1" folder="$2" integrations="$3"
  rm -rf "$folder"; mkdir -p "$folder"
  (
    cd "$folder" || exit 9
    git init -q -b main
    printf '{"name":"a","private":true,"type":"module","devDependencies":{"husky":"^9.1.7","lint-staged":"^16.0.0","typescript":"^5.9.0"},"scripts":{"prepare":"husky"}}\n' > package.json
    printf '{"baseBranch":"main","adrPacks":[],"integrations":%s,"huskyHooks":["pre-commit","pre-push"],"oxlintRules":[]}\n' "$integrations" > harness.config.json
    mkdir .husky && printf '#!/bin/sh\ntest -e earlier-check-passes\n' > .husky/pre-commit
    git add -A && git -c user.name=t -c user.email=t@e commit -qm base
    npm_config_offline=true "$binary" update --adopt --force >/dev/null 2>&1 || exit 7
    git add -A && git -c user.name=t -c user.email=t@e commit -qm adopt
  )
}

(
  WORK=$(mktemp -d)
  OLD="$WORK/hancrafted-old"
  NEW="$PWD/dist/hancrafted"
  [ -x "$NEW" ] || { echo "dist/hancrafted is missing: npm run build:bin first" >&2; exit 9; }
  git show "357d8a2a:$HUSKY" > "$HUSKY"
  npm run -s gen:embedded >/dev/null && bun build --compile packages/cli/src/main.ts --outfile "$OLD" >/dev/null 2>&1
  git checkout -q HEAD -- "$HUSKY" && npm run -s gen:embedded >/dev/null
  [ -z "$(plant_tree_changes)" ] || { echo "the old-binary build left changes" >&2; exit 8; }
  for integrations in '["husky","verify"]' '["husky"]'; do
    adopter "$NEW" "$WORK/clean" "$integrations"
    (cd "$WORK/clean" && "$NEW" update --check >/dev/null 2>&1); clean=$?
    adopter "$OLD" "$WORK/old" "$integrations"
    (cd "$WORK/old" && "$NEW" update --check >/dev/null 2>&1); planted=$?
    row "$U1" "the adopter's hook blocks were written by the previous binary, integrations $integrations" "hancrafted update --check" "$clean" "$planted" "$(plant_verdict "$clean" "$planted")"
    (cd "$WORK/old" && "$NEW" update >/dev/null 2>&1 && git add -A && git -c user.name=t -c user.email=t@e commit -qm update && "$NEW" update >/dev/null 2>&1); applied=$?
    (cd "$WORK/old" && "$NEW" update --check >/dev/null 2>&1); after=$?
    left=$(cd "$WORK/old" && git status --porcelain | wc -l | tr -d ' ')
    row "$U1" "update, then a second update, on that adopter, integrations $integrations" "hancrafted update --check after" "$applied" "$after" "$([ "$applied" -eq 0 ] && [ "$after" -eq 0 ] && [ "$left" -eq 0 ] && printf CONVERGED || printf NOT-CONVERGED)"
  done
  rm -rf "$WORK"
)

[ -n "${U6MN_CLONE:-}" ] || { echo "U6MN_CLONE unset: the hook rows need a scratch clone with husky declared, node_modules and a bare remote named scratch" >&2; exit 0; }

H1="H1 a failing verify line before the managed block blocks the commit and the push"
H2="H2 a correct push passes whatever the working tree holds"
D1="D1 one commit runs lint-staged once"
TYPE_ERROR="export const u6mnPlantedTypeError: number = 'not a number';"
UNTRACKED=scripts/u6mn-planted-type-error.ts
TRACKED=scripts/gen-fallowrc.ts
stage_type_error() { swap "$TRACKED" 'process.exitCode = main();' 'process.exitCode = main() satisfies string;' && git add "$TRACKED"; }

hook_verdict() {
  local want="$1" clean="$2" planted="$3"
  [ "$clean" -eq 0 ] || { printf 'DIRTY-BASELINE'; return; }
  if [ "$want" = red ]; then [ "$planted" -ne 0 ] && printf RED || printf STAYED-GREEN
  else [ "$planted" -eq 0 ] && printf GREEN || printf WENT-RED; fi
}

(
  LOGS="${U6MN_LOGS:-$U6MN_CLONE/../u6mn-hook-logs}"; mkdir -p "$LOGS"
  cd "$U6MN_CLONE" || exit 9
  [ -z "$(git status --porcelain)" ] || { echo "U6MN_CLONE is dirty" >&2; exit 8; }
  grep -q 'harness:begin checks' .husky/pre-commit || { echo "U6MN_CLONE has no managed pre-commit block" >&2; exit 8; }
  start=$(git rev-parse HEAD)
  git push -q scratch "$start:refs/heads/main" >/dev/null 2>&1

  printf 'u6mn clean commit\n' > u6mn-clean-note.md && git add u6mn-clean-note.md
  git commit -qm 'docs: u6mn clean commit' >"$LOGS/clean-commit.log" 2>&1; clean_commit=$?
  git reset -q --hard "$start"
  runs=$(grep -cE 'lint-staged \(|Running tasks for staged files' "$LOGS/clean-commit.log")
  row "$D1" "a clean commit" "count of lint-staged runs in the commit log" "1" "$runs" "$([ "$runs" -eq 1 ] && printf ONCE || printf "DUPLICATE")"

  stage_type_error
  git commit -qm 'feat: u6mn planted type error' >"$LOGS/planted-commit.log" 2>&1; planted_commit=$?
  git reset -q --hard "$start"
  row "$H1" "a commit that stages a type error" "git commit (pre-commit hook)" "$clean_commit" "$planted_commit" "$(hook_verdict red "$clean_commit" "$planted_commit")"

  printf 'u6mn clean push\n' > u6mn-clean-note.md && git add u6mn-clean-note.md
  git commit -qm 'docs: u6mn clean push' >"$LOGS/clean-push-commit.log" 2>&1
  git push -q scratch +HEAD:refs/heads/u6mn-clean >"$LOGS/clean-push.log" 2>&1; clean_push=$?
  git reset -q --hard "$start"

  stage_type_error
  bad=$(git commit-tree "$(git write-tree)" -p "$start" -m 'feat: u6mn planted type error, built with commit-tree so no hook runs')
  git reset -q --hard "$start"
  git push -q scratch "+$bad:refs/heads/u6mn-bad" >"$LOGS/planted-push.log" 2>&1; planted_push=$?
  row "$H1" "a push of a commit holding a type error" "git push scratch (pre-push hook)" "$clean_push" "$planted_push" "$(hook_verdict red "$clean_push" "$planted_push")"

  printf 'u6mn clean push with a dirty tree\n' > u6mn-clean-note.md && git add u6mn-clean-note.md
  git commit -qm 'docs: u6mn clean push with a dirty tree' >"$LOGS/dirty-push-commit.log" 2>&1
  printf '%s\n' "$TYPE_ERROR" > "$UNTRACKED"
  git push -q scratch +HEAD:refs/heads/u6mn-dirty >"$LOGS/dirty-push.log" 2>&1; dirty_push=$?
  rm -f "$UNTRACKED"; git reset -q --hard "$start"
  row "$H2" "a clean commit pushed beside an untracked file holding a type error" "git push scratch (pre-push hook)" "$clean_push" "$dirty_push" "$(hook_verdict green "$clean_push" "$dirty_push")"
)
