#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6v-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

UNIT="npx vitest run packages/markdown/src/packages/cli/lib/each/each-response.test.ts"
SLOW="npx vitest run packages/markdown/src/packages/cli/tests/each-config.test.ts"
PURE=packages/markdown/src/packages/cli/lib/each/each-response.pure.ts
R1="U6v a folder that --each fails because its config governs no file prints one stderr line naming the folder and the config"
R2="U6v the line is printed for a governs-nothing run only, and after that run's own stderr"
R3="U6v the exit code and the envelope of a governs-nothing run are unchanged by the line"

plantswap "$R1" "the line is never printed (unit)" "$UNIT -t 'prints one stderr line'" "$PURE" "  return answer.governsNothing === true" "  return answer.governsNothing === undefined"
plantswap "$R1" "the line is never printed (binary)" "$SLOW -t 'prints one stderr line for each folder'" "$PURE" "  return answer.governsNothing === true" "  return answer.governsNothing === undefined"
plantswap "$R1" "the line names the root twice and drops the config" "$UNIT -t 'prints one stderr line'" "$PURE" '`${answer.root}: ${answer.config} governs' '`${answer.root}: ${answer.root} governs'
plantswap "$R1" "the line loses the design-ADR pointer" "$SLOW -t 'prints one stderr line for each folder'" "$PURE" "governs no file (design-ADR 0012 §5); move or scope the config" "governs no file"
plantswap "$R2" "the line is printed for every run" "$UNIT -t 'prints one stderr line'" "$PURE" "  return answer.governsNothing === true" "  return answer.exit === 0 || answer.governsNothing === true"
plantswap "$R2" "the line comes before the run stderr" "$UNIT -t 'before the governs-nothing line'" "$PURE" "attributed(run) + governsNothingLine(answer)" "governsNothingLine(answer) + attributed(run)"
plantswap "$R3" "the exit of a governs-nothing run stays 0" "$UNIT -t 'fails a folder whose config governs no file'" "$PURE" "exit: empty ? CORPUS_IS_WRONG : run.code," "exit: run.code,"
