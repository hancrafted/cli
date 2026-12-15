#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT="$PWD/.audit/u6f-planted-reds.tsv"
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

CHECK="PATH=\$PWD/dist:\$PATH hancrafted update --check"
R1="R1 a hand edit of a managed workflow is drift"
R2="R2 the manifest record is the base for every later update"
R3="R3 a managed hook block is drift"
R4="R4 the declared integrations decide what is managed"

declare_integrations() { node_edit harness.config.json "$1"; }

plantswap "$R1" "a workflow job's command is edited by hand" "$CHECK" .github/workflows/ci.yml 'run: hancrafted verify unit' 'run: hancrafted verify quick'
plantswap "$R1" "the gate job's trigger branch is edited by hand" "$CHECK" .github/workflows/ci.yml "branches: ['main']" "branches: ['trunk']"
plant "$R1" "the workflow file is deleted" "$CHECK" 'rm .github/workflows/ci.yml'
plant "$R2" "the manifest file is deleted" "$CHECK" 'rm .hancrafted/manifest.json'
plant "$R2" "the workflow's manifest record is dropped" "$CHECK" "$(node_edit .hancrafted/manifest.json "delete p.parts['file:.github/workflows/ci.yml']")"
retired "$R3" "the pre-commit checks block is hand edited" "U6f fix round: husky is not declared, the hooks are hand-written and unmanaged"
retired "$R3" "the pre-push checks block is removed" "U6f fix round: husky is not declared, the hooks are hand-written and unmanaged"
plant "$R4" "github-ci is dropped from the declared integrations" "$CHECK" "$(declare_integrations "p.integrations=p.integrations.filter(i=>i!=='github-ci')")"
plant "$R4" "husky is declared" "$CHECK" "$(declare_integrations "p.integrations.push('husky')")"
plant "$R4" "agent-docs is declared" "$CHECK" "$(declare_integrations "p.integrations.push('agent-docs')")"

[ -n "${U6F_CLONE:-}" ] || { echo "U6F_CLONE unset: the hook rows (H1, H2) need a scratch clone with node_modules and a bare remote named scratch" >&2; exit 0; }

H1="H1 a failing verify blocks the commit and the push"
H2="H2 a correct push passes whatever the working tree holds"
TYPE_ERROR="export const u6fPlantedTypeError: number = 'not a number';"
UNTRACKED=scripts/u6f-planted-type-error.ts
TRACKED=scripts/gen-fallowrc.ts
plant_type_error() { swap "$TRACKED" 'process.exitCode = main();' 'process.exitCode = main() satisfies string;' && git add "$TRACKED"; }

hook_row() { printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$@" | tee -a "$OUT"; }

hook_verdict() {
  local want="$1" clean="$2" planted="$3"
  [ "$clean" -eq 0 ] || { printf 'DIRTY-BASELINE'; return; }
  if [ "$want" = red ]; then [ "$planted" -ne 0 ] && printf RED || printf STAYED-GREEN
  else [ "$planted" -eq 0 ] && printf GREEN || printf WENT-RED; fi
}

(
  LOGS="${U6F_LOGS:-$U6F_CLONE/../u6f-hook-logs}"; mkdir -p "$LOGS"
  cd "$U6F_CLONE" || exit 9
  [ -z "$(git status --porcelain)" ] || { echo "U6F_CLONE is dirty" >&2; exit 8; }
  start=$(git rev-parse HEAD)
  git push -q scratch "$start:refs/heads/main" >/dev/null 2>&1

  printf 'u6f clean commit\n' > u6f-clean-note.md && git add u6f-clean-note.md
  git commit -qm 'docs: u6f clean commit' >"$LOGS/clean-commit.log" 2>&1; clean_commit=$?
  git reset -q --hard "$start"

  plant_type_error
  git commit -qm 'feat: u6f planted type error' >"$LOGS/planted-commit.log" 2>&1; planted_commit=$?
  git reset -q --hard "$start"
  hook_row "$H1" "a commit that stages a type error" "git commit (pre-commit hook)" "$clean_commit" "$planted_commit" "$(hook_verdict red "$clean_commit" "$planted_commit")"

  printf 'u6f clean push\n' > u6f-clean-note.md && git add u6f-clean-note.md
  git commit -qm 'docs: u6f clean push' >"$LOGS/clean-push-commit.log" 2>&1
  git push -q scratch +HEAD:refs/heads/u6f-clean >"$LOGS/clean-push.log" 2>&1; clean_push=$?
  git reset -q --hard "$start"

  plant_type_error
  bad=$(git commit-tree "$(git write-tree)" -p "$start" -m 'feat: u6f planted type error, built with commit-tree so no hook runs')
  git reset -q --hard "$start"
  git push -q scratch "+$bad:refs/heads/u6f-bad" >"$LOGS/planted-push.log" 2>&1; planted_push=$?
  hook_row "$H1" "a push of a commit holding a type error" "git push scratch (pre-push hook)" "$clean_push" "$planted_push" "$(hook_verdict red "$clean_push" "$planted_push")"

  printf 'u6f clean push with a dirty tree\n' > u6f-clean-note.md && git add u6f-clean-note.md
  git commit -qm 'docs: u6f clean push with a dirty tree' >"$LOGS/dirty-push-commit.log" 2>&1
  printf '%s\n' "$TYPE_ERROR" > "$UNTRACKED"
  git push -q scratch +HEAD:refs/heads/u6f-dirty >"$LOGS/dirty-push.log" 2>&1; dirty_push=$?
  rm -f "$UNTRACKED"; git reset -q --hard "$start"
  hook_row "$H2" "a clean commit pushed beside an untracked file holding a type error" "git push scratch (pre-push hook)" "$clean_push" "$dirty_push" "$(hook_verdict green "$clean_push" "$dirty_push")"
)
