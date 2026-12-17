#!/usr/bin/env bash
set -euo pipefail
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
root=$(pwd -P)
logs=/private/tmp/u6j-copilot/plants
mkdir -p "$logs"
OUT="$root/.audit/u6j-planted-reds.tsv"
phase=${1:-all}
case "$phase" in before|after|all) ;; *) exit 2 ;; esac
work=$(mktemp -d "$root/.audit/u6j-reds.XXXXXXXX")
trap 'node -e "require(\"node:fs\").rmSync(process.argv[1], {recursive:true,force:true})" "$work"' EXIT
old="$work/before"
new="$work/after"
mkdir -p "$old"/{.archgate,packages/{kernel,host,slots,verify,markdown,adr,init,cli}} "$new"/packages/{kernel,host,slots,verify,markdown,adr,init,cli}
if [ "$phase" != after ]; then
  git archive 683c2003ae6380e425c9d37901ee182d573681f8 packages/eval/evals packages/eval/skills packages/eval/package.json vitest.config.ts vitest.setup.ts scripts/timeout-scale.ts package.json | tar -x -C "$old"
fi
if [ "$phase" != before ]; then
  tar --exclude=results --exclude=.promptfoo --exclude='promptfooconfig.run-*' -cf - packages/eval/evals packages/eval/skills packages/eval/package.json packages/init/src packages/init/package.json vitest.config.ts vitest.setup.ts scripts/timeout-scale.ts package.json .archgate/config.json .archgate/adrs/EVL-* harness.config.json | tar -x -C "$new"
fi
evals=packages/eval/evals
refine=$evals/skills/refine
cal=$refine/cases/calibration/calibration.json
grader=$refine/graders/code/asks-workflow
judge=$refine/graders/llm-judge
layout=$evals/skills/layout.test.ts
proof=$evals/harness/proofs.test.ts
if [ "$phase" != after ]; then printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"; fi

run() {
  case "$1" in
    EVL-*) "$root/node_modules/.bin/archgate" check --adr "$1" --output json ;;
    update-command.test.ts) "$root/node_modules/.bin/vitest" run --project init "$1" -t 'an older example eval suite the user deleted' ;;
    *) "$root/node_modules/.bin/vitest" run --project eval "$1" ;;
  esac
}

in_copy() (
  local tree=$1 check=$2 key=$3 name=$4 file=$5 change=$6
  local log="$logs/$(basename "$tree")-$name.log" clean="$work/$(basename "$check").clean" code=0
  cd "$tree"
  if [ ! -f "$clean" ]; then
    run "$check" > "$clean" 2>&1 || { head -30 "$clean"; exit 1; }
    cp "$clean" "$logs/$(basename "$check").clean.log"
  fi
  if [ -f "$file" ]; then
    cp "$file" "$work/save"
    trap 'mv "$work/save" "$file"' EXIT
  else
    mkdir -p "$(dirname "$file")"
    trap 'rm -f "$file"; rmdir -p "$(dirname "$file")" 2>/dev/null || true' EXIT
  fi
  case "$change" in
    add) test ! -f "$file"; printf 'unexpected\n' > "$file" ;;
    copy) cp "$7" "$file" ;;
    delete) rm "$file" ;;
    replace)
      original=$(cat "$file")
      changed=$(node -e 'process.stdout.write(process.argv[1].replaceAll(process.argv[2], () => process.argv[3]))' -- "$original" "$7" "$8")
      test "$original" != "$changed"
      swap "$file" "$original" "$changed" ;;
  esac
  run "$check" > "$log" 2>&1 || code=$?
  if [[ "$check" = EVL-* ]]; then
    grep -Fq "($check [$key])" "$log" && matched=yes || matched=no
  else
    grep -Fq "$key" "$log" && matched=yes || matched=no
  fi
  result=$(plant_verdict 0 "$code")
  if [ "$code" -ne 1 ] || [ "$matched" != yes ]; then result=UNPROVEN; fi
  plant_row "$key" "$name" "$check" 0 "$code" "$result"
  if [ "$result" != RED ]; then head -25 "$log"; exit 1; fi
)

pair() {
  if [ "$phase" != after ]; then in_copy "$old" "$layout" "$3" "${@:4}"; fi
  if [ "$phase" != before ]; then in_copy "$new" "$1" "$2" "${@:4}"; fi
}

pair EVL-001 suite-files 'keeps the cases' loose "$refine/cases/loose.json" add
pair EVL-001 suite-files 'keeps the cases' missing-suite "$refine/cases/orphan/proof/round.md" add
pair EVL-001 suite-files 'keeps the cases' wrong-stem "$refine/cases/intent/other.json" add
pair EVL-002 case-identity 'gives every case' id "$cal" replace '"id": "CAL01"' '"id": "c1"'
pair EVL-002 case-identity 'gives every case' description "$cal" replace 'CAL01 ·' 'CAL99 ·'
pair EVL-002 case-identity 'gives every case' suite "$cal" replace '"suite": "calibration"' '"suite": "elsewhere"'
pair EVL-002 case-identity 'gives every case' reason "$cal" replace '"why":' '"other":'
pair EVL-002 case-identity 'gives every case' sentence "$cal" replace '"why": "' '"why": "One. Two '
pair EVL-002 case-identity 'gives every case' length "$cal" replace '"why": "' "\"why\": \"$(printf '%0201d' 1)"
pair EVL-002 case-identity 'gives every case' multiline "$cal" replace '"why": "' '"why": "First\n'
pair EVL-002 case-identity 'gives every case' duplicate "$cal" replace CAL02 CAL01
pair EVL-002 case-identity 'gives every case' mixed "$cal" replace CAL02 XYZ02
pair EVL-002 case-identity 'gives every case' shared-code "$refine/cases/intent/intent.json" replace INT0 CAL9
pair EVL-002 case-scoring 'gives no assertion' zero "$cal" replace '"type": "javascript"' '"weight": 0, "type": "javascript"'
for marker in proof labeled-outputs examples/ /proof/; do
  pair EVL-002 case-scoring 'holds no metadata.proof' "leak-${marker//\//path}" "$cal" replace '"why":' "\"$marker\": true, \"why\":"
done
pair EVL-003 case-fixture 'resolves each case' missing-fixture "$cal" replace saved-profile-expired saved-profile-gone
pair EVL-003 case-fixture 'names every fixture' one-word "$refine/fixtures/word/note.md" add
pair EVL-003 case-fixture 'names every fixture' deny "$refine/fixtures/stale/note.md" add
pair EVL-004 grader-references 'resolves each case' grader "$cal" replace asks-workflow/grade.ts asks-workflow/gone.ts
pair EVL-004 grader-references 'resolves each case' rubric "$cal" replace rubric.md gone.md
pair EVL-004 grader-folders 'keeps every grader' kind "$refine/graders/other/grade.ts" add
pair EVL-004 grader-folders 'holds every grader' loose-grader "$refine/graders/code/loose.ts" add
pair EVL-004 grader-folders 'holds every grader' entry "$grader/grade.test.ts" delete
pair EVL-004 grader-folders 'holds every grader' extra "$grader/other.ts" add
pair EVL-004 grader-folders 'holds every grader' no-live "$judge/flags-scope-creep/rubric.live.test.ts" delete
pair EVL-004 grader-folders 'holds every grader' human "$refine/graders/human/asks-clear-questions/instructions.test.ts" delete
pair EVL-004 grader-folders 'holds every grader' judge-entry "$judge/flags-scope-creep/rubric.md" delete
pair EVL-004 grader-folders 'holds every grader' negative "$refine/graders/code/does-not-ask/grade.ts" add
pair EVL-004 grader-folders 'keeps every grader' extension "$refine/graders/lib/wrong.md" add
pair EVL-004 grader-folders 'holds every grader' shared "$evals/harness/graders/code/ends-with-line-containing/extra.ts" add
pair EVL-004 grader-examples 'opens every case' title "$grader/grade.test.ts" replace 'passes when' 'checks that'
pair EVL-004 grader-examples 'opens every case' no-fail "$grader/grade.test.ts" replace 'fails when' 'passes when'
pair EVL-004 grader-examples 'opens every case' parameterized "$grader/grade.test.ts" replace "it('passes when a question" "it.each([1])('checks a question"
pair EVL-004 grader-examples 'opens every case' describe "$grader/grade.test.ts" replace "describe('asks-workflow'" "describe('wrong'"
pair EVL-004 grader-examples 'opens every case' unused "$grader/examples/unread.md" add
session="$refine/fixtures/explore-close-shown/.scratch/refine/2026-12-10-sentence-count"
feature="$refine/fixtures/intent-feature-source/.scratch/refine/2026-12-10-sentence-count/calibration.md"
if [ "$phase" != after ]; then
  in_copy "$old" "$layout" 'known-good round' good "$refine/cases/calibration/proof/CAL01.good.md" replace C1 XX
  in_copy "$old" "$layout" 'known-bad round' bad "$refine/cases/calibration/proof/CAL01.bad.md" copy "$refine/cases/calibration/proof/CAL01.good.md"
  in_copy "$old" "$layout" 'no proof entry' no-proof "$refine/cases/calibration/proof/proof.json" replace CAL01 CAL99
  in_copy "$old" "$refine/fixtures.test.ts" 'explore-close-shown' absence "$session/spec.brief.md" add
  in_copy "$old" "$refine/fixtures.test.ts" 'intent-bug-source' twin "$feature" replace 'C1 Workflow: Feature' 'C1 Workflow: Bug'
  in_copy "$old" "$refine/fixtures.test.ts" 'phase.sh' session-phase "$session/explore.md" delete
  in_copy "$old" "$refine/fixtures.test.ts" 'coverage.sh' missing-spec "$refine/fixtures/review-extra-story/.scratch/refine/2026-12-12-csv-export/spec.md" delete
fi
if [ "$phase" = before ]; then exit 0; fi
in_copy "$new" EVL-001 eval-parts extra-test "$refine/other.test.ts" add
in_copy "$new" EVL-001 eval-parts no-config "$refine/promptfooconfig.yaml" delete
in_copy "$new" EVL-001 eval-parts smoke-extra "$evals/harness/smoke/comment.md" add
in_copy "$new" EVL-003 case-fixture swapped "$cal" replace saved-profile-expired saved-profile-in-date
in_copy "$new" EVL-003 fixture-coverage hidden "$refine/fixtures/saved-profile-in-date/.hidden/input" add
in_copy "$new" rubric.test.ts flags-scope-creep scope "$judge/flags-scope-creep/rubric.md" replace US-3 US-4
in_copy "$new" rubric.test.ts flags-untestable-criterion criterion "$judge/flags-untestable-criterion/rubric.md" replace AC-4 AC-5
in_copy "$new" rubric.test.ts reports-clean-review clean "$judge/reports-clean-review/rubric.md" replace 'every story' 'no story'
in_copy "$new" rubric.test.ts asks-update-or-another-concern concern "$judge/asks-update-or-another-concern/rubric.md" replace 'another concern' 'another ticket'
in_copy "$new" "$proof" 'known-good round' good "$refine/cases/calibration/proof/CAL01.good.md" replace C1 XX
in_copy "$new" "$proof" 'known-bad round' bad "$refine/cases/calibration/proof/CAL01.bad.md" copy "$refine/cases/calibration/proof/CAL01.good.md"
in_copy "$new" "$proof" 'no proof entry' no-proof "$refine/cases/calibration/proof/proof.json" replace CAL01 CAL99
in_copy "$new" "$proof" 'ECHO01' smoke-proof "$evals/harness/smoke/cases/echo/proof/proof.json" delete
profile=docs/agents/skill-home/refine/local
in_copy "$new" "$proof" 'explore-close-shown' intent "$session/intent.md" replace 'No grammar analysis' 'Grammar analysis'
in_copy "$new" "$proof" 'saved-profile-expired' expired "$refine/fixtures/saved-profile-expired/$profile/calibration.md" replace 2020-01-01 2099-12-31
in_copy "$new" "$proof" 'saved-profile-in-date' valid "$refine/fixtures/saved-profile-in-date/$profile/calibration.md" replace 2099-12-31 2020-01-01
in_copy "$new" "$proof" 'saved-profile-with-local-rule' local "$refine/fixtures/saved-profile-with-local-rule/$profile/grilling-format.md" replace 'End every round' 'Start every round'
in_copy "$new" "$proof" 'explore-close-shown' absence "$session/spec.brief.md" add
in_copy "$new" "$proof" 'intent-bug-source' twin "$feature" replace 'C1 Workflow: Feature' 'C1 Workflow: Bug'
in_copy "$new" "$proof" 'explore-close-shown' session-phase "$session/explore.md" delete
in_copy "$new" "$proof" 'review-extra-story' missing-spec "$refine/fixtures/review-extra-story/.scratch/refine/2026-12-12-csv-export/spec.md" delete
in_copy "$new" "$proof" 'Phase:' phase "$refine/fixtures/fixtures.json" replace 'Phase: explore' 'Phase: intent'
in_copy "$new" "$proof" 'coverage.sh' coverage "$refine/fixtures/fixtures.json" replace '{skill}/assets/SPEC.md' '{skill}/assets/BUG.md'
in_copy "$new" "$proof" 'intent-bug-source' holder "$refine/fixtures/fixtures.json" replace '"heldBy": "intent-bug-source"' '"heldBy": "intent-feature-source"'
in_copy "$new" "$proof" 'did not grade the known-good round' unobservable "$refine/cases/workflow/proof/WF02.good.json" replace '"toolCallsObserved": true' '"toolCallsObserved": false'
in_copy "$new" "$proof" 'ECHO01: graders/code/wrote-result/grade.ts fails' grouped "$evals/harness/smoke/cases/echo/echo.json" replace $'"type": "javascript",\n        "value": "file://graders/code/saw-note/grade.ts"' '"type": "assert-set", "assert": [{"type":"javascript","value":"file://graders/code/wrote-result/grade.ts"}]'
index="$refine/fixtures/fixtures.json"
marker='.scratch/refine/2026-12-10-sentence-count'
in_copy "$new" EVL-003 fixture-coverage alias "$index" replace "\"path\": \"$marker/spec.brief.md\"" "\"path\": \"./$marker/explore.md\""
in_copy "$new" "$proof" 'not canonical' alias-runtime "$index" replace "\"path\": \"$marker/spec.brief.md\"" "\"path\": \"./$marker/explore.md\""
in_copy "$new" "$proof" 'expects only the phase marker' unrelated "$index" replace "\"$marker/explore.md\"]" "\"$marker/explore.md\", \"$marker/intent.md\"]"
in_copy "$new" EVL-003 fixture-coverage phase-only "$index" replace "\"$marker/intent.md\"]" "\"$marker/explore.md\"]"
mkdir -p "$new/evals/skills"
cp -R "$new/$evals/harness/smoke" "$new/evals/skills/example"
rm "$work/EVL-003.clean"
in_copy "$new" EVL-003 fixture-coverage nested-root 'evals/skills/example/fixtures/note-present/evals/skills/inner/cases/s/s.json' add
in_copy "$new" update-command.test.ts 'is not recreated' deleted-seed packages/init/src/update/seed-suite.pure.ts replace 'evals/skills/example' 'evals/skills/other'
awk -F '\t' 'NR>1 {if ($6!="RED") exit 1; if ($3 ~ /(layout|fixtures).test.ts/) old[$2]++; else current[$2]++}
  END {for (name in old) if (old[name]!=1 || current[name]!=1) exit 1}' "$OUT"
