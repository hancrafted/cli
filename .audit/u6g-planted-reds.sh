#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6g-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
COMMAND="$RUN $UPDATE/update-command.test.ts -t adopt"
PURE="$RUN $UPDATE/adopt.test.ts"
ARGS="$RUN $UPDATE/args.test.ts"
SCRATCH="${U6G_PROOF_SCRATCH:-$(mktemp -d)}"
PROOF="npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null && bash .audit/u6g-adopt-proof.sh $SCRATCH"

R1="1 adopt takes no base from git"
R2="2 a bare adopt records nothing"
R3="3 the report names each part by what is on disk"
R4="4 adopt refuses a repo that has a manifest, and --check"
R5="5 a hand-written file is never read as shipped text"
R6="6 a present union part with no base is recorded"
R7="7 the report says which parts need an answer"
RECORD="$RUN $UPDATE/record.test.ts"

if [ -z "${FIX_ONLY:-}" ]; then
plantswap "$R1" "adopt reads the base from the init commit like a plain update" "$COMMAND" "$UPDATE/propose.impure.ts" "  return adoptedBase(session);" "  return baseOf(shipped, recorded, session);"
plantswap "$R1" "the same plant seen from the scratch clone proof" "$PROOF" "$UPDATE/propose.impure.ts" "  return adoptedBase(session);" "  return baseOf(shipped, recorded, session);"
plantswap "$R2" "a bare adopt runs as a write run" "$COMMAND" "$UPDATE/update-command.impure.ts" "if (reportsOnly(args)) {" "if (reportsOnly(args) && args.keep.length < 0) {"
plantswap "$R3" "an absent part reads as a match" "$PURE" "$UPDATE/adopt.pure.ts" "if (current === undefined) return 'missing';" "if (current === undefined) return 'match';"
plantswap "$R3" "a present union entry with other text reads as differs" "$PURE" "$UPDATE/adopt.pure.ts" "  if (part.policy === 'union') return 'match';
" ""
plantswap "$R3" "a differing part reads as a match" "$COMMAND" "$UPDATE/adopt.pure.ts" "=== digest(current) ? 'match' : 'differs'" "=== digest(current) ? 'match' : 'match'"
plantswap "$R4" "a repo with a manifest is adopted again" "$COMMAND" "$UPDATE/propose.impure.ts" "  if (recorded !== undefined) throw new UpdateStop(2, ALREADY_ADOPTED);
" ""
plantswap "$R4" "--adopt is accepted beside --check" "$ARGS" "$UPDATE/args.pure.ts" "  if (adopt)
    return '--adopt takes" "  if (adopt && force.kind === 'named')
    return '--adopt takes"
plantswap "$R5" "a part with no base reads as ours, so a hand-written tool file is replaced" "$COMMAND" "$UPDATE/decide.pure.ts" "if (base === undefined || base.policy === 'kept') return 'unknown';" "if (base === undefined) return 'ours';
  if (base.policy === 'kept') return 'unknown';"
plantswap "$R5" "the same plant seen from the scratch clone proof" "$PROOF" "$UPDATE/decide.pure.ts" "if (base === undefined || base.policy === 'kept') return 'unknown';" "if (base === undefined) return 'ours';
  if (base.policy === 'kept') return 'unknown';"
fi

plantswap "$R6" "a present union part with no base is left unrecorded again" "$RECORD" "$UPDATE/record.pure.ts" "  WRITES.has(decision.do) || (policy === 'union' && base === undefined);" "  WRITES.has(decision.do);"
plantswap "$R6" "the same plant seen from an adopt and a later removal" "$COMMAND" "$UPDATE/record.pure.ts" "  WRITES.has(decision.do) || (policy === 'union' && base === undefined);" "  WRITES.has(decision.do);"
plantswap "$R7" "a refused tool part reads like a seed" "$COMMAND" "$UPDATE/adopt.pure.ts" "  if (decision.do !== 'conflict') return [];" "  if (decision.do === decision.do) return [];"
plantswap "$R7" "the count leaves out the skill folders" "$PURE" "$UPDATE/adopt.pure.ts" "=== 'conflict').length + folders.length," "=== 'conflict').length,"
plantswap "$R7" "a skill line hides its folder conflict" "$COMMAND" "$UPDATE/adopt.pure.ts" "  if (locator.kind !== 'skill') return [];" "  if (locator.kind === locator.kind) return [];"
plantswap "$R7" "a missing tool part hides the --keep exception" "$COMMAND" "$UPDATE/adopt.pure.ts" "  const unless = policy === 'tool' ? " "  const unless = policy === 'none' ? "
plantswap "$R7" "a report with nothing to answer asks for an answer" "$COMMAND" "$UPDATE/update-command.impure.ts" "io.err(answer > 0 ? ADOPT_UNANSWERED" "io.err(answer >= 0 ? ADOPT_UNANSWERED"
