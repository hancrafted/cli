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
R5="U6u an I/O error in the build lock never fails a run: it prints a warning and the phase runs without the lock"
R6="U6u a waiter whose claim stalled never builds beside a later generation it did not see"
R7="U6u a lost claim backs off one poll before the next try"
R8="U6u a waiter says again who it waits for every five minutes"
FAIL_OPEN="    if (code === undefined) throw error;"

plantswap "$R1" "the outputs phase skips the lock" "$SLOW -t 'makes the second run wait'" "$RUN_PLAN" "  if (!writesOutputs(phase)) return runPhase(phase, scope);" "  if (writesOutputs(phase)) return runPhase(phase, scope);"
plantswap "$R1" "the outputs phase skips the lock (unit)" "$UNIT -t 'says who'" "$RUN_PLAN" "  if (!writesOutputs(phase)) return runPhase(phase, scope);" "  if (writesOutputs(phase)) return runPhase(phase, scope);"
plantswap "$R1" "the waiting line is not printed" "$UNIT -t 'says who'" "$IMPURE" "  if (verdict === 'wait') io.out" "  if (verdict === 'never') io.out"
plantswap "$R2" "a gone holder is waited for, not taken over" "$SLOW -t 'SIGKILL'" "$PURE" "? 'take-over' : 'wait'" "? 'wait' : 'wait'"
plantswap "$R2" "the start time is not compared, so a reused pid keeps the lock" "$UNIT -t 'started later'" "$PURE" "startUtc: holder.startUtc }, now)" "startUtc: undefined }, now)"
plantswap "$R3" "release is dropped" "$UNIT -t 'releases the build lock when its phase ends'" "$IMPURE" "    if (taken !== undefined) await failingOpen(request, unreleasedLine, () => release(taken.seat, taken.holding));" "    void taken;"
plantswap "$R3" "release is dropped (failed phase)" "$UNIT -t 'step of its phase fails'" "$IMPURE" "    if (taken !== undefined) await failingOpen(request, unreleasedLine, () => release(taken.seat, taken.holding));" "    void taken;"
plantswap "$R4" "every folder shares one lock" "$UNIT -t 'another folder'" "$IMPURE" "lockFolderName(ports.hash.sha256(real))" "lockFolderName(ports.hash.sha256(String(real.length > 0)))"
plantswap "$R5" "a lock error fails the run (mkdir)" "$UNIT -t 'cannot be made'" "$IMPURE" "$FAIL_OPEN" "    throw error;"
plantswap "$R5" "a lock error fails the run (release)" "$UNIT -t 'releasing the build lock fails'" "$IMPURE" "$FAIL_OPEN" "    throw error;"
plantswap "$R5" "a lock error fails the run (sweep)" "$UNIT -t 'cannot be removed'" "$IMPURE" "$FAIL_OPEN" "    throw error;"
plantswap "$R5" "a lock error fails the run (read-only state folder)" "$SLOW -t 'state folder cannot be written'" "$IMPURE" "$FAIL_OPEN" "    throw error;"
plantswap "$R5" "a run waits for its own unreleased holder record" "$UNIT -t 'does not wait for itself'" "$PURE" "  if (holder === undefined || holder.pid === ownPid) return 'free';" "  if (holder === undefined) return 'free';"
plantswap "$R6" "a claim is not checked against later generations" "$UNIT -t 'claim stalled'" "$IMPURE" "  if (!laterGenerationExists(generationNames(seat), generation)) return true;" "  return true;"
plantswap "$R7" "a lost claim retries at once" "$UNIT -t 'backs off'" "$IMPURE" "      if (claim(seat, generation)) return generation;" $'      if (claim(seat, generation)) return generation;\n      continue;'
plantswap "$R8" "the waiting line is printed once only" "$UNIT -t 'every five minutes'" "$PURE" "  return observed.verdict === 'wait' && now - previous.at >= REANNOUNCE_MILLISECONDS;" "  return false;"
