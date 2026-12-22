#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6l-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

SRC=packages/verify/src
RUN="npx vitest run --project verify"
EXEC_CHECK='if (problems.length === 0) return run;'
EXEC_OFF='return run;'
LOST_BINARY='swap package.json "--outfile dist/hancrafted && node" "--outfile dist/hancrafted && rm dist/hancrafted && node"'
UNDECLARE="python3 -c 'p=\"harness.config.json\";t=open(p).read();n=t.replace(\",\\n      \\\"outputs\\\": [\\\"dist/hancrafted\\\"]\",\"\");assert n!=t;open(p,\"w\").write(n)'"
BUILD='rm -f dist/hancrafted; o=$(node packages/cli/src/main.ts verify build 2>&1); c=$?; [ $c = 0 ] || printf "%s" "$o" | grep -q "build-bin exited 0 but left no dist/hancrafted, a file it declares in outputs"'
RETRY_CHECK='if (first.problems.length === 0) return first.run;'
RETRY_OFF='if (first.problems.length >= 0) return failedOnOutputs(step, first.run, first.problems);'
WARNING_ON='second.problems), warning: retryWarning(step, problems) };'
WARNING_OFF='second.problems) };'
PHASE_END_ON='  const rerun = await Promise.all(ran.map((outcome) => rerunLost(outcome, since, scope)));
  return rerun.map((outcome) => failLost(outcome, since, scope));'
PHASE_END_OFF='  return ran;'
STALE_ON="return modified + TIMESTAMP_SLACK_MILLISECONDS < since ? { output, reason: 'stale' } : undefined;"
STALE_OFF='return undefined;'
EXIT_ON='if (run.code !== 0) return [];'
DIRECTORY_ON="if (kind === 'directory') return { output, reason: 'directory' };"
COUNT_ON='io.out(passLine(plan.label, warningNote(all)));'
COUNT_OFF='io.out(passLine(plan.label, []));'
ANNOTATE_ON="GITHUB_ACTIONS === 'true'"
ANNOTATE_OFF="GITHUB_ACTIONS === 'never'"
PATHS_ON='const problem = outputProblem(output);'
PATHS_OFF='const problem = undefined;'
EMPTY_ON="if (outputs.length === 0) fail(where, 'must name at least one file, or be left out');"
ONCE_MARK="$(mktemp -d)/lost-once"
LOST_ONCE="swap package.json \"--outfile dist/hancrafted && node\" \"--outfile dist/hancrafted && if [ ! -e $ONCE_MARK ]; then touch $ONCE_MARK; rm dist/hancrafted; fi && node\""
BUILD_ONCE="rm -f dist/hancrafted $ONCE_MARK; bash -ec '$LOST_ONCE'; o=\$(node packages/cli/src/main.ts verify build 2>&1); c=\$?; git checkout -q HEAD -- package.json; [ \$c = 0 ] && printf '%s' \"\$o\" | grep -q '⚠ outputs retry: build-bin exited 0 but left no dist/hancrafted; ran it once more'"

LOGS="$(mktemp -d)"
echo "replay logs: $LOGS" >&2
SIBLING_MARK="$LOGS/sibling-once"
SIBLING_ONCE="swap package.json '\"build:bin:linux-x64\": \"bun build' '\"build:bin:linux-x64\": \"sleep 3 && if [ ! -e $SIBLING_MARK ]; then touch $SIBLING_MARK; rm -f dist/hancrafted; fi && bun build'"
SIBLING="rm -f $SIBLING_MARK; bash -ec \"\$SIBLING_ONCE\"; o=\$(node packages/cli/src/main.ts verify build 2>&1); c=\$?; git checkout -q HEAD -- package.json; printf '%s' \"\$o\" > $LOGS/sibling-exit-\$c.log; [ \$c = 0 ] && printf '%s' \"\$o\" | grep -q '⚠ outputs retry: build-bin exited 0 but left no dist/hancrafted; ran it once more'"
STALE_BUILD="swap package.json '\"build:bin\": \"bun build --compile packages/cli/src/main.ts --outfile dist/hancrafted && node scripts/sign-binary.ts dist/hancrafted\"' '\"build:bin\": \"node scripts/sign-binary.ts dist/hancrafted\"'"
STALE="python3 -c 'import os,time; t=time.time()-60; os.utime(\"dist/hancrafted\",(t,t))'; bash -ec \"\$STALE_BUILD\"; o=\$(node packages/cli/src/main.ts verify build 2>&1); c=\$?; git checkout -q HEAD -- package.json; printf '%s' \"\$o\" > $LOGS/stale-exit-\$c.log; [ \$c != 0 ] && printf '%s' \"\$o\" | grep -q 'build-bin exited 0 but left dist/hancrafted from before it started, a file it declares in outputs'"
export SIBLING_ONCE STALE_BUILD

U1="U6l a step that exits 0 without a file it declares fails"
U2="U6l verify build passes only with dist/hancrafted, or fails at build-bin naming it"
U3="U6l a step that exits 0 without a declared file runs once more under a warning and passes when the rerun writes it"
U4="U6l a declared file a sibling removes before its phase ends reruns its step before the next phase"
U5="U6l a declared file older than its step's start counts as not written"
U6="U6l outputs name files under the root, and a step that exits non-zero is not rerun"
U7="U6l each rerun is counted on the PASS line and annotated in GitHub Actions"

plantswap "$U1" "the outputs check is skipped" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/exec-step.impure.ts" "$EXEC_CHECK" "$EXEC_OFF"
plantswap "$U1" "the config drops outputs" "$RUN $SRC/plan/config.test.ts" "$SRC/plan/config.pure.ts" '...outputsOf(value.outputs, `${where}.outputs`),' ''
plantswap "$U1" "the plan step drops outputs" "$RUN $SRC/plan/plans.test.ts" "$SRC/plan/plans.pure.ts" '...(outputs === undefined ? {} : { outputs })' ''
plantswap "$U3" "the rerun is skipped" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/exec-step.impure.ts" "$RETRY_CHECK" "$RETRY_OFF"
plantswap "$U3" "the rerun warning is dropped" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/exec-step.impure.ts" "$WARNING_ON" "$WARNING_OFF"
export EXEC_CHECK EXEC_OFF SRC
plant "$U2" "build:bin exits 0 and its binary is gone, with the outputs check skipped" "$BUILD" "$LOST_BINARY && swap \"\$SRC/schedule/exec-step.impure.ts\" \"\$EXEC_CHECK\" \"\$EXEC_OFF\""
plant "$U2" "build:bin exits 0 and its binary is gone, with dist/hancrafted undeclared" "$BUILD" "$LOST_BINARY && $UNDECLARE"

plantswap "$U3" "build:bin exits 0 and its binary is gone once, with the rerun skipped" "$BUILD_ONCE" "$SRC/schedule/exec-step.impure.ts" "$RETRY_CHECK" "$RETRY_OFF"

plantswap "$U4" "the phase-end check is skipped" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/run-plan.impure.ts" "$PHASE_END_ON" "$PHASE_END_OFF"
plantswap "$U4" "verify build with a phase-1 sibling removing dist/hancrafted once, with the phase-end check skipped" "$SIBLING" "$SRC/schedule/run-plan.impure.ts" "$PHASE_END_ON" "$PHASE_END_OFF"
plantswap "$U5" "the mtime check is skipped" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/exec-step.impure.ts" "$STALE_ON" "$STALE_OFF"
plantswap "$U5" "verify build with build:bin true over an old dist/hancrafted, with the mtime check skipped" "$STALE" "$SRC/schedule/exec-step.impure.ts" "$STALE_ON" "$STALE_OFF"
plantswap "$U6" "outputs path validation is removed" "$RUN $SRC/plan/config.test.ts" "$SRC/plan/config.pure.ts" "$PATHS_ON" "$PATHS_OFF"
plantswap "$U6" "the empty outputs check is removed" "$RUN $SRC/plan/config.test.ts" "$SRC/plan/config.pure.ts" "$EMPTY_ON" ''
plantswap "$U6" "a directory output reads as missing" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/exec-step.impure.ts" "$DIRECTORY_ON" ''
plantswap "$U6" "a step that exits non-zero has its outputs checked" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/exec-step.impure.ts" "$EXIT_ON" ''
plantswap "$U7" "the PASS line drops the warning count" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/run-plan.impure.ts" "$COUNT_ON" "$COUNT_OFF"
plantswap "$U7" "the GitHub Actions annotation is dropped" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/run-plan.impure.ts" "$ANNOTATE_ON" "$ANNOTATE_OFF"

echo "control: a phase-1 sibling removes dist/hancrafted once, fix in place" >&2
bash -c "$SIBLING"
printf 'control\ta phase-1 sibling removes dist/hancrafted once, fix in place\tverify build exits 0 with the outputs retry warning\t-\t%s\t-\n' "$?" | tee -a "$OUT"
[ -f dist/hancrafted ] || bash -c "$PLANT_REBUILD"

echo "control: build:bin true over an old dist/hancrafted, fix in place" >&2
bash -c "$STALE"
printf 'control\tbuild:bin true over an old dist/hancrafted, fix in place\tverify build fails at build-bin naming the old dist/hancrafted\t-\t%s\t-\n' "$?" | tee -a "$OUT"
git checkout -q HEAD -- package.json
bash -c "$PLANT_REBUILD"

echo "control: build:bin exits 0 and its binary is gone once, fix in place" >&2
bash -c "$BUILD_ONCE"
printf 'control\tbuild:bin exits 0 and its binary is gone once, fix in place\tverify build exits 0 with the outputs retry warning\t-\t%s\t-\n' "$?" | tee -a "$OUT"
[ -f dist/hancrafted ] || bash -c "$PLANT_REBUILD"

echo "control: build:bin exits 0 and its binary is gone every time, fix in place" >&2
bash -ec "$LOST_BINARY"
rm -f dist/hancrafted
node packages/cli/src/main.ts verify build > "${PLANT_CONTROL_LOG:-/dev/stderr}" 2>&1
printf 'control\tbuild:bin exits 0 and its binary is gone every time, fix in place\tverify build\t-\t%s\t%s\n' "$?" "$(grep -c 'build-bin exited 0 but left no dist/hancrafted, a file it declares in outputs' "${PLANT_CONTROL_LOG:-/dev/null}")" | tee -a "$OUT"
git checkout -q HEAD -- package.json
bash -c "$PLANT_REBUILD"
