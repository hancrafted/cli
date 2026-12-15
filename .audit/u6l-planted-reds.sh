#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6l-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

SRC=packages/verify/src
RUN="npx vitest run --project verify"
EXEC_CHECK='if (run.code !== 0) return run;'
EXEC_OFF='if (run.code !== 0 || run.code === 0) return run;'
LOST_BINARY='swap package.json "--outfile dist/hancrafted\"," "--outfile dist/hancrafted && rm dist/hancrafted\","'
UNDECLARE="python3 -c 'p=\"harness.config.json\";t=open(p).read();n=t.replace(\",\\n      \\\"outputs\\\": [\\\"dist/hancrafted\\\"]\",\"\");assert n!=t;open(p,\"w\").write(n)'"
BUILD='rm -f dist/hancrafted; o=$(node packages/cli/src/main.ts verify build 2>&1); c=$?; [ $c = 0 ] || printf "%s" "$o" | grep -q "build-bin exited 0 but left no dist/hancrafted"'

U1="U6l a step that exits 0 without a file it declares fails"
U2="U6l verify build passes only with dist/hancrafted, or fails at build-bin naming it"

plantswap "$U1" "the outputs check is skipped" "$RUN $SRC/schedule/run-plan.test.ts" "$SRC/schedule/exec-step.impure.ts" "$EXEC_CHECK" "$EXEC_OFF"
plantswap "$U1" "the config drops outputs" "$RUN $SRC/plan/config.test.ts" "$SRC/plan/config.pure.ts" '...outputsOf(value.outputs, `${where}.outputs`),' ''
plantswap "$U1" "the plan step drops outputs" "$RUN $SRC/plan/plans.test.ts" "$SRC/plan/plans.pure.ts" '...(outputs === undefined ? {} : { outputs })' ''
export EXEC_CHECK EXEC_OFF SRC
plant "$U2" "build:bin exits 0 and its binary is gone, with the outputs check skipped" "$BUILD" "$LOST_BINARY && swap \"\$SRC/schedule/exec-step.impure.ts\" \"\$EXEC_CHECK\" \"\$EXEC_OFF\""
plant "$U2" "build:bin exits 0 and its binary is gone, with dist/hancrafted undeclared" "$BUILD" "$LOST_BINARY && $UNDECLARE"

echo "control: build:bin exits 0 and its binary is gone, fix in place" >&2
bash -ec "$LOST_BINARY"
rm -f dist/hancrafted
node packages/cli/src/main.ts verify build > "${PLANT_CONTROL_LOG:-/dev/stderr}" 2>&1
printf 'control\tbuild:bin exits 0 and its binary is gone, fix in place\tverify build\t-\t%s\t%s\n' "$?" "$(grep -c 'build-bin exited 0 but left no dist/hancrafted' "${PLANT_CONTROL_LOG:-/dev/null}")" | tee -a "$OUT"
git checkout -q HEAD -- package.json
bash -c "$PLANT_REBUILD"
