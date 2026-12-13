#!/usr/bin/env bash
# `hancrafted verify <plan> --dry-run` prints the same plan, notes, exit code and stderr before and after a refactor.
# Usage: SCRATCH_ROOT=<empty folder> bash .audit/u3i-dry-run-equivalence.sh <out dir> [<main.ts>]
# Run it once at the base commit and once at HEAD, then `diff -r <before> <after>`.
cd "$(git rev-parse --show-toplevel)" || exit 9
ROOT="${SCRATCH_ROOT:?set SCRATCH_ROOT to an empty folder}"
OUT="${1:?pass an output folder}"
MAIN="${2:-$PWD/packages/cli/src/main.ts}"
REPO="$PWD"
PLANS="quick commit all push static unit nightly build"
rm -rf "$ROOT/fixture" "$ROOT/clone" "$OUT"; mkdir -p "$ROOT/fixture" "$ROOT/clone" "$OUT"

export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@t.invalid GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@t.invalid
export GIT_AUTHOR_DATE='2026-01-01T00:00:00Z' GIT_COMMITTER_DATE='2026-01-01T00:00:00Z'
unset GIT_DIR GIT_INDEX_FILE GIT_WORK_TREE CI

norm() { sed -E 's/[0-9a-f]{40}/<sha40>/g; s/[0-9a-f]{12}/<sha12>/g; s#'"$ROOT"'#<root>#g'; }

capture() {
  local dir="$1" label="$2" stdin="$3"; shift 3
  local file="$OUT/$label.txt"
  { printf '$ %s\n' "$*"; (cd "$dir" && printf '%s' "$stdin" | node "$MAIN" verify "$@" 2>&1); printf '[exit %s]\n' "$?"; } | norm > "$file"
}

sweep() {
  local dir="$1" tag="$2" stdin="${3:-}"
  for plan in $PLANS; do capture "$dir" "$tag.$plan" "" "$plan" --dry-run; done
  capture "$dir" "$tag.bare" "" --dry-run
  capture "$dir" "$tag.commit-hook" "" commit --from-hook --dry-run
  capture "$dir" "$tag.push-hook" "$stdin" push --from-hook --dry-run
  capture "$dir" "$tag.usage-flags" "" quick --from-hook
  capture "$dir" "$tag.usage-extra" "" quick extra
  capture "$dir" "$tag.status" "" quick --status
}

F="$ROOT/fixture"
git -C "$F" init -q -b main
write() { mkdir -p "$F/$(dirname "$1")"; printf '%s\n' "$2" > "$F/$1"; }
write package.json '{"name":"f","scripts":{"build":"true","check:docs":"true","test:mutation":"true"}}'
write harness.config.json '{
  "baseBranch": "main",
  "buildScript": "build",
  "buildGlobs": ["src/**", "package.json"],
  "docsGlobs": ["*.md", "docs/**/*.md"],
  "hooks": ["pre-commit", "pre-push"],
  "extraVerifySteps": [
    {"name": "extra-all", "command": "echo", "args": ["a"], "plans": ["all", "push"], "lane": "code", "phase": 2},
    {"name": "extra-commit-docs", "command": "echo", "args": ["c"], "plans": ["commit"], "lane": "docs"},
    {"name": "extra-ci", "command": "echo", "args": ["s"], "plans": ["static", "unit", "nightly", "build", "quick"], "lane": "code"}
  ]
}'
write README.md '# r'
write src/a.ts 'export const a = 1;'
git -C "$F" add -A && git -C "$F" commit -q -m base
sweep "$F" fixture-clean "$(printf 'refs/heads/main %s refs/heads/main %s\n' "$(git -C "$F" rev-parse HEAD)" "$(git -C "$F" rev-parse HEAD)")"

git -C "$F" checkout -q -b feature
write docs/notes.md '# n'
git -C "$F" add -A && git -C "$F" commit -q -m docs
write README.md '# r2'
git -C "$F" add README.md
STDIN="$(printf 'refs/heads/feature %s refs/heads/feature %s\nrefs/heads/feature %s refs/heads/main %s\n' "$(git -C "$F" rev-parse HEAD)" "$(printf '0%.0s' {1..40})" "$(git -C "$F" rev-parse HEAD)" "$(printf '0%.0s' {1..40})")"
sweep "$F" fixture-docs-only "$STDIN"

write src/a.ts 'export const a = 2;'
git -C "$F" add -A && git -C "$F" commit -q -m code
write src/b.ts 'export const b = 1;'
git -C "$F" add src/b.ts
STDIN="$(printf 'refs/heads/feature %s refs/heads/feature %s\n' "$(git -C "$F" rev-parse HEAD)" "$(printf '0%.0s' {1..40})")"
sweep "$F" fixture-code "$STDIN"

git -C "$F" checkout -q --orphan lonely
git -C "$F" commit -q -m orphan --allow-empty
write src/c.ts 'export const c = 1;'
git -C "$F" add src/c.ts
sweep "$F" fixture-no-merge-base "$(printf 'refs/heads/lonely %s refs/heads/lonely %s\n' "$(git -C "$F" rev-parse HEAD)" "$(printf '0%.0s' {1..40})")"

git -C "$F" checkout -q feature && git -C "$F" reset -q --hard
printf '{ "baseBranch": "main", ' > "$F/harness.config.json"
sweep "$F" fixture-bad-config ""
git -C "$F" checkout -q -- harness.config.json

C="$ROOT/clone"
git clone -q --local "$REPO" "$C" && git -C "$C" checkout -q -b scratch HEAD
git -C "$C" branch main "$(git -C "$C" rev-list --max-parents=0 HEAD | tail -1)"
sweep "$C" real-clean "$(printf 'refs/heads/scratch %s refs/heads/main %s\n' "$(git -C "$C" rev-parse HEAD)" "$(printf '0%.0s' {1..40})")"
mkdir -p "$C/docs"; printf '# x\n' > "$C/docs/x.md"; git -C "$C" add docs/x.md
sweep "$C" real-staged-docs ""
printf 'export const x = 1;\n' > "$C/packages/verify/src/x.ts"; git -C "$C" add packages/verify/src/x.ts
sweep "$C" real-staged-code ""
echo "wrote $(ls "$OUT" | wc -l) captures to $OUT"
