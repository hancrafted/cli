#!/usr/bin/env bash
# Usage: dogfood-rehearsal.sh <scratch dir>
# Clones refine-dogfood (DOGFOOD_SRC, default ~/Developer/refine-dogfood) into <scratch dir>/dog and runs U6e steps 2 to 4 there:
# update, refine and fake-cli refresh with the hand fixes still needed, DOGFOOD.md section, predicates. The source repo is only read.
# Writes <scratch dir>/transcript.md and <scratch dir>/exits.tsv; exits 1 when any step's exit differs from the expected one.
# Commits use a scratch identity; U6E_GIT_IDENTITY=own uses git's configured identity, for a clone the real repo will fast-forward to.
set -u
HERE="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
SCRATCH="$(mkdir -p "${1:?scratch dir}" && cd "$1" && pwd)"
BIN="${HANCRAFTED_BIN:-$HERE/dist/hancrafted}"
SRC="${DOGFOOD_SRC:-$HOME/Developer/refine-dogfood}"
EVAL="$HERE/packages/evals"
REV="$(git -C "$HERE" rev-parse --short=8 HEAD)"
DOG="$SCRATCH/dog"
OUT="$SCRATCH/transcript.md"
EXITS="$SCRATCH/exits.tsv"
unset EVALS_LIVE

rm -rf "$DOG" "$SCRATCH/shim" "$SCRATCH/bin" "$SCRATCH/gh-calls.log" "$SCRATCH/msg"
mkdir -p "$SCRATCH/shim" "$SCRATCH/bin" "$SCRATCH/msg"
printf '#!/bin/sh\necho "gh $*" >> %s/gh-calls.log\nexit 1\n' "$SCRATCH" > "$SCRATCH/shim/gh"
chmod +x "$SCRATCH/shim/gh"
ln -s "$BIN" "$SCRATCH/bin/hancrafted"
export PATH="$SCRATCH/shim:$SCRATCH/bin:$PATH"
git clone -q "$SRC" "$DOG" && cp -R "$SRC/node_modules" "$DOG/node_modules"
cd "$DOG" || exit 9
npm run --silent prepare > /dev/null 2>&1
: > "$EXITS"
printf '# U6e rehearsal transcript\n\nbinary: %s (cli %s, `hancrafted version` %s)\nsource: %s at %s\nhooks: core.hooksPath=%s\n' \
  "$BIN" "$REV" "$("$BIN" version)" "$SRC" "$(git rev-parse --short HEAD)" "$(git config --get core.hooksPath)" > "$OUT"

MISMATCH=0
record() {
  local step="$1" got="$2" want="$3" verdict=ok
  [ "$got" = "$want" ] || { verdict=MISMATCH; MISMATCH=$((MISMATCH + 1)); }
  printf '%s\t%s\t%s\t%s\n' "$step" "$got" "$want" "$verdict" >> "$EXITS"
  printf -- '- %s: %s (expected %s) %s\n' "$step" "$got" "$want" "$verdict" >> "$OUT"
}
changed() { git status --porcelain | wc -l | tr -d ' '; }
run() {
  local step="$1" want="$2"; shift 2
  printf '\n### %s\n\n```\n$ %s\n' "$step" "$*" >> "$OUT"
  "$@" > "$SCRATCH/last.log" 2>&1
  local code=$?
  grep -vE '^    |^gh label create|^npm warn|^$' "$SCRATCH/last.log" | cut -c1-200 | tail -40 >> "$OUT"
  printf 'exit %s\n```\n\n' "$code" >> "$OUT"
  record "$step" "$code" "$want"
}
commit() {
  local step="$1" message="$2"
  git add -A
  if [ "${U6E_GIT_IDENTITY:-scratch}" = own ]; then
    run "$step" 0 git commit -F "$message"
  else
    run "$step" 0 git -c user.email=scratch@example.com -c user.name=scratch commit -F "$message"
  fi
}
message() {
  local file="$SCRATCH/msg/$1" title="$2" body="$3" heading="$4" item="$5" source="$6"
  printf '%s\n\n%s\n\n### %s\n\n1. %s\n\nSource: U6e rehearsal | %s\nCo-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>\n' \
    "$title" "$body" "$heading" "$item" "$source" > "$file"
  printf '%s' "$file"
}

printf '\n## Step 2: update\n' >> "$OUT"
run '2.1 update --check on the clone' 1 hancrafted update --check
run '2.2 update without flags refuses the two conflicts' 1 hancrafted update
printf 'files changed after the refused run: %s\n' "$(changed)" >> "$OUT"
record '2.2 files changed' "$(changed)" 0
run '2.3 update --force=.fallowrc.json,evals/harness/metadata.pure.ts' 0 \
  hancrafted update --force=.fallowrc.json,evals/harness/metadata.pure.ts
commit '2.4 commit the update through the hooks' "$(message update \
  'chore(dogfood): hancrafted update to the current binary' \
  "First update of this repo, made by a binary from before the manifest. Ran with --force=.fallowrc.json,evals/harness/metadata.pure.ts: the shipped .fallowrc.json holds the whole F6 hand fix and adds evals/harness to entry, and only metadata.pure.ts itself used the three functions the shipped kit file drops." \
  Changed 'CI workflows, the check:docs script and the grader kit match the binary; .hancrafted/manifest.json, the eval script and the example skill and suite are added.' \
  'hancrafted update')"
run '2.5 second update' 0 hancrafted update
record '2.5 files changed' "$(changed)" 0
run '2.6 update --check' 0 hancrafted update --check

printf '\n## Step 3: refresh and hand fixes\n' >> "$OUT"
printf '!evals/skills/*/fixtures/*/.scratch/\n' >> .gitignore
commit '3.1 hand fix F19: track the fixture sessions' "$(message f19 \
  "chore(dogfood): hand fix — F19 track the suite's fixture sessions" \
  "The .scratch/ line init writes for the refine work area has no leading slash, so it also hides every evals/skills/*/fixtures/*/.scratch/ folder, and the commit hook's snapshot fails fixtures.test.ts. A negation line puts the fixture folders back." \
  Fixed "The refine fixtures' Session folders are tracked." 'hand fix for F19')"
rm -rf skills/refine evals/skills/refine
cp -R "$HERE/skills/refine" skills/refine
cp "$HERE/skills/markdown-harness.config.yaml" skills/refine/
rsync -a --exclude results "$HERE/evals/skills/refine/" evals/skills/refine/
run '3.2 oxfmt --check on the copied skill and suite (F10)' 0 npx oxfmt --check skills/refine evals/skills/refine
commit '3.3 commit the unedited refine copy' "$(message refresh \
  "feat(dogfood): refresh refine and its suite from cli $REV" \
  "Replaced skills/refine and evals/skills/refine with skills/refine and evals/skills/refine at cli $REV, plus skills/markdown-harness.config.yaml. Unedited copy; hand fixes follow as their own commits." \
  Changed 'The refine suite holds 44 cases in cases/<suite>/<suite>.json with the tightened graders.' 'refine refresh')"
run '3.4 verify push before F18 (expect knip and boundaries to fail)' 1 hancrafted verify push
git rm -q evals/skills/refine/graders/llm-judge/*/rubric.live.test.ts
commit '3.5 hand fix F18: drop the rubric live tests' "$(message f18 \
  'chore(dogfood): hand fix — F18 rubric live tests need the cli checkout' \
  'The four rubric.live.test.ts files import harness/testing/rubric-judge.ts, which stages the judge shim against the cli checkout through @hancrafted/host and @hancrafted/kernel. No kit ships it, so knip and fallow report 4 unresolved imports. The tests run only under EVALS_LIVE; hancrafted evals refine grades the rubrics through its own judge shim.' \
  Removed 'The four rubric live tests; rubric.md and the examples stay.' 'hand fix for F18')"
git rm -q evals/harness/ports.ts
commit '3.6 drop the F3 ports.ts' "$(message ports \
  'chore(dogfood): drop the F3 ports.ts the grader kit made obsolete' \
  "The F3 hand fix vendored evals/harness/ports.ts for the old metadata.pure.ts. The kit's metadata.pure.ts imports tool-call.types.ts instead, and nothing imports ports.ts now." \
  Removed 'evals/harness/ports.ts.' 'F3 retired by the grader kit')"
run '3.7 take the tsconfig offer' 0 hancrafted update --force=tsconfig.json
commit '3.8 commit the tsconfig offer' "$(message tsconfig \
  'chore(dogfood): take the tsconfig offer for evals and skills' \
  'hancrafted update offered the template include list, which adds evals and skills. Taken with update --force=tsconfig.json, since the file was never edited.' \
  Changed 'tsc covers evals/ and skills/.' 'tsconfig offer')"
rm -rf evals/skills/fake-cli/cases evals/skills/fake-cli/promptfooconfig.yaml
rsync -a --exclude results "$EVAL/evals/skills/fake-cli/" evals/skills/fake-cli/
commit '3.9 refresh fake-cli' "$(message fakecli \
  "test(dogfood): refresh the fake-cli suite from cli $REV" \
  "The phase 1 copy named its provider by file path and kept its case flat. The suite in packages/evals at cli $REV uses the hancrafted:provider id and cases/echo/echo.json." \
  Changed 'evals/skills/fake-cli matches packages/evals.' 'fake-cli refresh')"

printf '\n## Step 4: predicates\n' >> "$OUT"
run '4.1 verify push' 0 hancrafted verify push
run '4.2 markdown check --each skills' 0 hancrafted markdown check --each skills
perl -0pi -e 's/^## (.*)$/## Renamed $1/m' skills/refine/SKILL.md
record '4.3 plant changed SKILL.md' "$(git diff --name-only | tr -d '\n')" skills/refine/SKILL.md
run '4.3 planted SKILL.md heading violation' 1 hancrafted markdown check --each skills
git checkout -q skills/refine/SKILL.md
run '4.4 markdown check after the revert' 0 hancrafted markdown check --each skills
run '4.5 evals fake-cli' 0 hancrafted evals fake-cli
run '4.6 evals refine without EVALS_LIVE refuses' 1 hancrafted evals refine
grep -q 'set EVALS_LIVE=1 to opt in' "$SCRATCH/last.log"
record '4.6 refusal names EVALS_LIVE' "$?" 0
mkdir -p .scratch
cp "$HERE/scripts/claude-stand-in.mjs" .scratch/claude-stub.mjs
chmod +x .scratch/claude-stub.mjs
PASSING=0
CASES=0
for id in $(jq -r '.[].metadata.id' evals/skills/refine/cases/*/*.json); do
  CASES=$((CASES + 1))
  echo "$id" > .scratch/case-id
  EVALS_CLAUDE_BIN="$DOG/.scratch/claude-stub.mjs" hancrafted evals refine -- --filter-providers '^claude$' --filter-metadata "id=$id" > ".scratch/offline-$id.log" 2>&1 \
    && grep -qE "^\| claude \| $id .*\(all graders\).*pass\^3 yes" ".scratch/offline-$id.log" && PASSING=$((PASSING + 1))
done
printf '\n### 4.7 refine on the scripted claude, known-good rounds, one case per run\n\n%s of %s cases pass^3 on (all graders)\n' "$PASSING" "$CASES" >> "$OUT"
record '4.7 cases passing on good rounds' "$PASSING/$CASES" 26/26
RED=0
for id in CAL01 EXP01 INT01 SPC03 WF02; do
  echo "$id" > .scratch/case-id
  STUB_ROUND=bad EVALS_CLAUDE_BIN="$DOG/.scratch/claude-stub.mjs" hancrafted evals refine -- --filter-providers '^claude$' --filter-metadata "id=$id" > ".scratch/bad-$id.log" 2>&1 \
    || { grep -qE "^\| claude \| $id .*\(all graders\).*pass\^3 no" ".scratch/bad-$id.log" && RED=$((RED + 1)); }
done
printf '\n### 4.8 control: known-bad rounds of 5 cases\n\n%s of 5 red\n' "$RED" >> "$OUT"
record '4.8 controls red' "$RED" 5
run '4.9 vitest over evals and skills' 0 npx vitest run evals skills
run '4.10 actionlint' 0 actionlint .github/workflows/ci.yml .github/workflows/nightly.yml .github/workflows/security.yml
run '4.11 third update' 0 hancrafted update
record '4.11 files changed' "$(changed)" 0
run '4.12 update --check' 0 hancrafted update --check
grep -q '^offer\|^conflict\|^replace\|^create' "$SCRATCH/last.log"
record '4.12 nothing offered or planned' "$?" 1

printf '\n## Step 3 close: DOGFOOD.md\n' >> "$OUT"
{
  printf '\n## U6e update and refresh\n\n'
  printf 'Binary `hancrafted version` %s, cli commit %s. `hancrafted update` brought this repo to the binary, then skills/refine, evals/skills/refine and evals/skills/fake-cli were copied again from packages/evals at that commit (the 26-case suite). Every commit ran the hooks; none used `HUSKY=0`. The rehearsal script is `scripts/dogfood-rehearsal.sh` in the cli repo.\n\n' "$("$BIN" version)" "$REV"
  printf '| Id | Now | Evidence |\n| --- | --- | --- |\n'
  printf '| F1 | still a hand fix | hooks call `hancrafted` from PATH; a symlink outside the repo (U7 install) |\n'
  printf '| F2 | by design | every commit written to the commit-msg contract |\n'
  printf '| F3 | gone | the grader kit ships graders/, guards.pure.ts and metadata.pure.ts; update took metadata.pure.ts with --force; ports.ts dropped |\n'
  printf '| F4 | gone | refine in packages/evals has no workspace imports |\n'
  printf '| F5 | gone | the kit ships human-rating.md |\n'
  printf '| F6 | gone | the shipped .fallowrc.json holds the hand fix; taken with --force |\n'
  printf '| F7 | gone | init ignores promptfoo in knip.json when eval is chosen; update records knip.json as the tool'"'"'s |\n'
  printf '| F8 | gone | the kit ships ends-with-line-containing |\n'
  printf '| F9 | gone | the eval output lines are template lines the manifest owns |\n'
  printf '| F10 | gone | `oxfmt --check` is clean on the copied skill and suite |\n'
  printf '| F11 | gone as a route | `EVALS_CLAUDE_BIN=<stand-in> hancrafted evals refine -- --filter-providers '"'"'^claude$'"'"'` runs offline; the stand-in is a script kept in the cli repo |\n'
  printf '| F12 | still | no stored run ships, so `--regrade` needs a run first |\n'
  printf '| F13 | gone | 26 cases ran on the stand-in without EVALS_LIVE |\n'
  printf '| F14 | not rechecked | no `npm audit` (network) |\n'
  printf '| F15 | still | workflows download the cli release asset for hancraftedVersion; none exists until U7, and the step now says so |\n'
  printf '| F16 | gone | update wrote the eval script, the example skill and suite, and hancraftedVersion |\n'
  printf '| F17 | still a hand fix | refine copied from packages/evals; skills-lock.json has no refine |\n'
  printf '| F18 | new, hand fix | the 4 rubric.live.test.ts import harness/testing/rubric-judge.ts, which needs the cli checkout and no kit ships; dropped |\n'
  printf '| F19 | new, hand fix | init writes `.scratch/` with no leading slash, which hides the fixture Session folders; a negation line |\n'
  printf '| F20 | new | `markdown check --each skills` lists skills/example, which update wrote, as ungoverned (exit 0) |\n'
  printf '| F21 | new | `update --force=a --force=b` keeps only the last path, with no warning; the comma form works |\n'
  printf '| F22 | new | `hancrafted evals` exits 0 when the filters select no row ("no results in this run") |\n'
  printf '\n### Predicate checks after the update\n\n| Step | Exit | Expected | Verdict |\n| --- | --- | --- | --- |\n'
  grep '^4\.' "$EXITS" | awk -F'\t' '{ printf "| %s | %s | %s | %s |\n", $1, $2, $3, $4 }'
} >> DOGFOOD.md
npx oxfmt DOGFOOD.md > /dev/null 2>&1
commit '3.10 commit DOGFOOD.md' "$(message dogfood \
  'docs(dogfood): record the U6e update, refresh and predicates' \
  'DOGFOOD.md gains the friction status after hancrafted update and the refresh from packages/evals, and the measured predicate table.' \
  Added 'A U6e section: F1 to F17 now, F18 to F22 new, predicate exits.' 'U6e record')"
run '4.13 update --check after the record' 0 hancrafted update --check
run '4.14 verify push after the record' 0 hancrafted verify push

printf '\n## Summary\n\n```\ngh calls: %s\ncommits on top of the source:\n%s\n```\n' \
  "$(wc -l < "$SCRATCH/gh-calls.log" 2>/dev/null | tr -d ' ')" "$(git log --oneline "$(git -C "$SRC" rev-parse HEAD)"..HEAD)" >> "$OUT"
printf '\nmismatches: %s\n' "$MISMATCH" >> "$OUT"
cat "$EXITS"
printf 'mismatches: %s\ntranscript: %s\n' "$MISMATCH" "$OUT"
[ "$MISMATCH" -eq 0 ]
