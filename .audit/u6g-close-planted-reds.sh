#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6g-close-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
COMMAND="$RUN $UPDATE/update-command.test.ts -t adopt"
PURE="$RUN $UPDATE/adopt.test.ts"
ARGS="$RUN $UPDATE/args.test.ts"

L1="L1 every answer note uses one separator"
L2="L2 a missing block names the file it goes into"
L3="L3 --adopt beside --check names --check"

plantswap "$L1" "a skill line's folder note goes back to a comma" "$PURE" "$UPDATE/adopt.pure.ts" 'conflict edited folder:${path}; answer with' 'conflict edited folder:${path}, answer with'
plantswap "$L1" "the same plant seen from a hand-written skill folder" "$COMMAND" "$UPDATE/adopt.pure.ts" 'conflict edited folder:${path}; answer with' 'conflict edited folder:${path}, answer with'
plantswap "$L2" "a missing block in a file that exists reports only created" "$PURE" "$UPDATE/adopt.pure.ts" "locator.kind === 'block' && textOf(path) !== undefined" "false && textOf(path) !== undefined"
plantswap "$L2" "a missing block names its file even when the file is absent" "$PURE" "$UPDATE/adopt.pure.ts" "locator.kind === 'block' && textOf(path) !== undefined" "locator.kind === 'block'"
plantswap "$L3" "the refusal blames a missing --keep or --force again" "$ARGS" "$UPDATE/args.pure.ts" "'--adopt takes no --check: a bare --adopt already writes nothing, and --keep or --force make it a write run'" "'--adopt without --keep or --force already writes nothing, so it takes no --check'"
