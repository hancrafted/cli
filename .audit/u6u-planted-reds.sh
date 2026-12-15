#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6u-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

UNIT="npx vitest run packages/verify/src/schedule/build-lock.test.ts"
SLOW="npx vitest run -c vitest.slow.config.ts packages/cli/src/lib/build-lock.slow.test.ts"
RUN_PLAN=packages/verify/src/schedule/run-plan.impure.ts
PURE=packages/verify/src/schedule/build-lock.pure.ts
IMPURE=packages/verify/src/schedule/build-lock.impure.ts
R1="U6u two verify runs in one folder never run a phase that holds an outputs step at the same time; the second waits and says who holds it"
R2="U6u a build lock whose holder process is gone, by exit, kill or a reused pid, is taken over"
R3="U6u a build lock is released when its phase ends, passed or failed"
R4="U6u the build lock is keyed by the folder the steps run in, so other folders never wait"

plantswap "$R1" "the outputs phase skips the lock" "$SLOW -t 'makes the second run wait'" "$RUN_PLAN" "  if (!writesOutputs(phase)) return runPhase(phase, scope);" "  if (writesOutputs(phase)) return runPhase(phase, scope);"
plantswap "$R1" "the outputs phase skips the lock (unit)" "$UNIT -t 'says who'" "$RUN_PLAN" "  if (!writesOutputs(phase)) return runPhase(phase, scope);" "  if (writesOutputs(phase)) return runPhase(phase, scope);"
plantswap "$R1" "the waiting line is not printed" "$UNIT -t 'says who'" "$IMPURE" "  if (verdict === 'wait') io.out" "  if (verdict === 'never') io.out"
plantswap "$R2" "a gone holder is waited for, not taken over" "$SLOW -t 'SIGKILL'" "$PURE" "? 'take-over' : 'wait'" "? 'wait' : 'wait'"
plantswap "$R2" "the start time is not compared, so a reused pid keeps the lock" "$UNIT -t 'started later'" "$PURE" "startUtc: holder.startUtc }, now)" "startUtc: undefined }, now)"
plantswap "$R3" "release is dropped" "$UNIT -t 'releases the build lock when its phase ends'" "$IMPURE" "    release(seat, holding);" "    void holding;"
plantswap "$R3" "release is dropped (failed phase)" "$UNIT -t 'step of its phase fails'" "$IMPURE" "    release(seat, holding);" "    void holding;"
plantswap "$R4" "every folder shares one lock" "$UNIT -t 'another folder'" "$IMPURE" "lockFolderName(ports.hash.sha256(real))" "lockFolderName(ports.hash.sha256(String(real.length > 0)))"
