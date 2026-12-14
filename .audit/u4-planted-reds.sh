#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
export W="$PWD"
OUT=.audit/u4-planted-reds.tsv
export U4_SCRATCH="${U4_SCRATCH:-${TMPDIR:-/tmp}/u4-plant-scratch}"
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
MISSING_EXIT=77
revert() {
  git checkout -q HEAD -- packages .archgate .claude scripts
  git clean -qfd packages scripts .archgate .claude/rules >/dev/null
}
plant() {
  local rule="$1" what="$2" check="$3" doit="$4"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  bash -c "$check" >/dev/null 2>&1; local clean=$?
  bash -c "$doit"; local planted_ok=$?
  if [ "$planted_ok" -ne 0 ]; then
    revert
    printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "-" "MISSING" | tee -a "$OUT"
    return 0
  fi
  local log; log=$(bash -c "$check" 2>&1); local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$v" | tee -a "$OUT"
}
swap() {
  python3 -c '
import sys
path, old, new = sys.argv[1:4]
try:
    text = open(path).read()
except OSError:
    sys.exit(77)
if old not in text:
    sys.exit(77)
open(path, "w").write(text.replace(old, new, 1))
' "$1" "$2" "$3"
}
export -f swap
plantswap() { export PLANT_FILE="$4" PLANT_OLD="$5" PLANT_NEW="$6"; plant "$1" "$2" "$3" 'swap "$PLANT_FILE" "$PLANT_OLD" "$PLANT_NEW"'; }

scratch() { mktemp -d "${TMPDIR:-/tmp}/u4-plant-XXXXXX"; }
fresh_commit() {
  local t; t=$(scratch); cd "$t" || return 9
  (cd "$W" && npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null) || return 9
  export PATH="$W/dist:$PATH"
  git init -q && git config user.email plant@example.com && git config user.name plant
  hancrafted init --yes >/dev/null 2>&1 || return 9
  mkdir -p src
  printf 'export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));\n' > src/clamp.ts
  printf '%s\n' "$1" > src/clamp.test.ts
  git add -A >/dev/null 2>&1
  printf 'feat: first\n\n### Added\n1. clamp\n\nSource: plant | u4 planted red\n' > "$t/message"
  git commit -q -F "$t/message" >"$t/commit.log" 2>&1
  echo $? >"$t/commit.code"
  FRESH_DIR="$t"
}
PLAIN_TEST="import { describe, expect, it } from 'vitest';
import { clamp } from './clamp.ts';

describe('clamp', () => {
  it('keeps a value in range', () => {
    expect(clamp(5, 0, 10)).toBe(5);
  });
});"
CONFORMING_TEST="import { describe, expect, it } from 'vitest';
import { clamp } from './clamp.ts';

describe('success cases', () => {
  it('keeps a value in range', () => {
    // ARRANGE
    const value = 5;
    // ACT
    const actual = clamp(value, 0, 10);
    // ASSERT
    expect(actual).toBe(5);
  });
});

describe('failure cases', () => {
  it('clamps a value above the range', () => {
    // ARRANGE
    const value = 50;
    // ACT
    const actual = clamp(value, 0, 10);
    // ASSERT
    expect(actual).toBe(10);
  });
});

describe('edge cases', () => {
  it('keeps the bound itself', () => {
    // ARRANGE
    const value = 10;
    // ACT
    const actual = clamp(value, 0, 10);
    // ASSERT
    expect(actual).toBe(10);
  });
});"
repro_plain_commit_refused_readably() {
  fresh_commit "$PLAIN_TEST"
  [ "$(cat "$FRESH_DIR/commit.code")" -ne 0 ] \
    && grep -q 'HTEST-002/test-body-aaa' "$FRESH_DIR/commit.log" \
    && grep -q 'src/clamp.test.ts:6' "$FRESH_DIR/commit.log" \
    && grep -q '\[error\] Test body has no ARRANGE, ACT or ASSERT markers' "$FRESH_DIR/commit.log" \
    && grep -q '.archgate/adrs/' "$FRESH_DIR/commit.log" \
    && ! grep -q '{"pass"' "$FRESH_DIR/commit.log"
}
repro_conforming_commit_lands() {
  fresh_commit "$CONFORMING_TEST"
  [ "$(cat "$FRESH_DIR/commit.code")" -eq 0 ]
}
repro_equivalence_cli() {
  REPOS="cli=$W" OUT="$U4_SCRATCH/plant-equivalence.tsv" bash "$W/.audit/u4-adr-equivalence.sh" >/dev/null 2>&1
}
repro_equivalence_missing_archgate_is_not_equal() {
  local t; t=$(scratch); cd "$t" || return 9
  (cd "$W" && npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null) || return 9
  mkdir -p .archgate/adrs && printf '{}\n' > .archgate/config.json
  git init -q
  PATH="/usr/bin:/bin" "$W/dist/hancrafted" adr check >/dev/null 2>&1
  [ $? -eq 3 ]
}
export -f scratch fresh_commit repro_plain_commit_refused_readably repro_conforming_commit_lands repro_equivalence_cli repro_equivalence_missing_archgate_is_not_equal
export PLAIN_TEST CONFORMING_TEST

A=packages/adr/src; V=packages/verify/src; I=packages/init/src
ADRT='npx vitest run --project adr src/command'
VERT='npx vitest run --project verify src/plan src/schedule src/command'
INITT='npx vitest run --project init src/command src/integrations/agent-docs.test.ts src/integrations/greenfield-run.test.ts'
packt() { printf 'node packages/cli/src/main.ts adr sync >/dev/null && npx vitest run --project archgate adrs/%s' "$1"; }

R1='R1 adr check shows a readable report by default and keeps a machine format behind --output'
plantswap "$R1" "the default format is json" "$ADRT" $A/command/args.pure.ts "const output = outputs[0] ?? 'console';" "const output = outputs[0] ?? 'json';"
plantswap "$R1" "the chosen format is not passed to archgate" "$ADRT" $A/check/archgate.impure.ts ", '--output', output]" ']'
plantswap "$R1" "any --output value is accepted" "$ADRT" $A/command/args.pure.ts "!isOutput(output)" 'false'
plantswap "$R1" "a second --output is accepted" "$ADRT" $A/command/args.pure.ts "outputs.length > 1 ||" ''
plantswap "$R1" "the refusal hint is dropped" "$ADRT" $A/check/archgate.impure.ts "if (refused(result.code) && output === 'console') io.err(REFUSED_HINT);" ''
plantswap "$R1" "the refusal hint also lands in the machine format" "$ADRT" $A/check/archgate.impure.ts " && output === 'console'" ''
plantswap "$R1" "the refusal hint no longer names the ADR folder" "$ADRT" $A/check/archgate.impure.ts 'read it in .archgate/adrs/' 'read it'
plantswap "$R1" "an archgate rule error (exit 2) is an environment failure again" "$ADRT" $A/check/archgate.impure.ts 'const ARCHGATE_RULE_ERROR = 2;' 'const ARCHGATE_RULE_ERROR = 99;'
plantswap "$R1" "an archgate crash counts as a refusal" "$ADRT" $A/check/archgate.impure.ts '(code === 0 ? 0 : refused(code) ? 1 : 3)' '(code === 0 ? 0 : 1)'
plantswap "$R1" "adr check forgets the project's own archgate (PATH before node_modules/.bin)" 'npx vitest run --project host src/lib/node-proc.test.ts' packages/host/src/lib/node-proc.impure.ts "const folders = [join(cwd, 'node_modules', '.bin'), ...(process.env.PATH ?? '').split(delimiter)];" "const folders = [...(process.env.PATH ?? '').split(delimiter), join(cwd, 'node_modules', '.bin')];"
plantswap "$R1" "adr check forgets the project's own archgate (memory ports)" "$ADRT" packages/host/src/lib/memory-ports.impure.ts '    which(tool, cwd) {' '    which(tool) {'
plantswap "$R1" "no archgate at all is not exit 3 (scratch repro)" 'repro_equivalence_missing_archgate_is_not_equal' $A/check/archgate.impure.ts "not installed (looked in node_modules/.bin and on PATH)\\n\`);
    return 3;" "not installed (looked in node_modules/.bin and on PATH)\\n\`);
    return 1;"
plantswap "$R1" "adr check adds no --base (scope drifts from every file)" "$ADRT" $A/check/archgate.impure.ts "'--base', base ?? BASE_THAT_NEVER_RESOLVES, " ''
plantswap "$R1" "hancrafted prints archgate's json in the default format (equivalence script, cli repo)" 'repro_equivalence_cli' $A/check/archgate.impure.ts "'--output', output]" "'--output', 'json']"
plantswap "$R1" "hancrafted maps archgate's pass to a failure (equivalence script, cli repo)" 'repro_equivalence_cli' $A/check/archgate.impure.ts '(code === 0 ? 0 :' '(code === 5 ? 0 :'

R2='R2 verify shows archgate readably and names the failing rule and file'
plantswap "$R2" "the archgate step goes back to the JSON line" "$VERT" $V/plan/plans.pure.ts "const CONSOLE_REPORT = ['--output', 'console'];" 'const CONSOLE_REPORT: string[] = [];'
plantswap "$R2" "the commit plan's archgate step drops the console report" "$VERT" $V/plan/plans.pure.ts "args: ['check', ...CONSOLE_REPORT]," "args: ['check'],"
plantswap "$R2" "the every-ADR archgate step drops the console report" "$VERT" $V/plan/plans.pure.ts "args: ['check', '--base', BASE_THAT_NEVER_RESOLVES, ...CONSOLE_REPORT]," "args: ['check', '--base', BASE_THAT_NEVER_RESOLVES],"
plantswap "$R2" "the failure hint is not printed" "$VERT" $V/schedule/step-report.pure.ts '${run.output}${failureHint(step, run)}' '${run.output}'
plantswap "$R2" "the failure hint runs onto the last output line" "$VERT" $V/schedule/step-report.pure.ts "output.endsWith('\\n') || output === '' ? '' : '\\n'" "''"
plantswap "$R2" "the failure hint is not set on the archgate step" "$VERT" $V/plan/plans.pure.ts "  failureHint: ARCHGATE_HINT,
});
const ARCHGATE_EVERY_ADR" "});
const ARCHGATE_EVERY_ADR"
plantswap "$R2" "the failure hint no longer names the ADR folder" "$VERT" $V/plan/plans.pure.ts 'read in .archgate/adrs/' 'read'
plantswap "$R2" "tool() drops the failure hint" "$VERT" $V/plan/plans.pure.ts "  ...(failureHint === undefined ? {} : { failureHint })," ''
plantswap "$R2" "a plain describe/it first commit is no longer refused readably (scratch repro)" 'repro_plain_commit_refused_readably' $V/plan/plans.pure.ts "const CONSOLE_REPORT = ['--output', 'console'];" 'const CONSOLE_REPORT: string[] = [];'
plantswap "$R2" "the first-commit refusal loses its ADR pointer (scratch repro)" 'repro_plain_commit_refused_readably' $V/plan/plans.pure.ts 'read in .archgate/adrs/' 'read'

R3='R3 the HTEST-002 message tells a new user what to add'
plantswap "$R3" "an unmarked body prints an empty list again" "$(packt HTEST-002-test-shape.rules.test.ts)" packages/adr/packs/adrs/HTEST-002-test-shape.rules.ts "body.markers.length === 0 ? 'has no ARRANGE, ACT or ASSERT markers' :" "body.markers.length < 0 ? 'x' :"
plantswap "$R3" "a partly marked body is no longer named by its markers" "$(packt HTEST-002-test-shape.rules.test.ts)" packages/adr/packs/adrs/HTEST-002-test-shape.rules.ts 'carries ${body.markers.join(' 'carries [${body.markers.join('
plantswap "$R3" "an unmarked body prints an empty list again (scratch repro)" 'repro_plain_commit_refused_readably' packages/adr/packs/adrs/HTEST-002-test-shape.rules.ts "body.markers.length === 0 ? 'has no ARRANGE, ACT or ASSERT markers' :" "body.markers.length < 0 ? 'x' :"

R4='R4 the generated formatter config leaves the ADR markdown alone'
plantswap "$R4" "oxfmt no longer ignores the ADR markdown" "$INITT" $I/integrations/oxfmt.pure.ts "...(has(input, 'archgate') ? [ARCHGATE_ADR_DOCS] : [])" ''
plantswap "$R4" "the ignore glob matches nothing" "$INITT" $I/integrations/ignores.pure.ts "export const ARCHGATE_ADR_DOCS = '.archgate/adrs/*.md';" "export const ARCHGATE_ADR_DOCS = '.archgate/adrs/*.mdx';"
plantswap "$R4" "the ignore is written without archgate too" "$INITT" $I/integrations/oxfmt.pure.ts "...(has(input, 'archgate') ? [ARCHGATE_ADR_DOCS] : [])" '...[ARCHGATE_ADR_DOCS]'
plantswap "$R4" "a conforming first commit is blocked by a reformatted ADR (scratch repro)" 'repro_conforming_commit_lands' $I/integrations/oxfmt.pure.ts "...(has(input, 'archgate') ? [ARCHGATE_ADR_DOCS] : [])" ''

R5='R5 pack selection is visible in help and the generated docs'
plantswap "$R5" "adr --help drops how a pack is recorded" "$ADRT" $A/command/args.pure.ts 'records it in harness.config.json under "adrPacks".' 'records it.'
plantswap "$R5" "adr --help drops what init --yes installs" "$ADRT" $A/command/args.pure.ts '  init --yes installs the core pack only' '  init installs the core pack only'
plantswap "$R5" "adr --help drops the machine format" "$ADRT" $A/command/args.pure.ts '--output json prints' 'prints'
plantswap "$R5" "adr --help prints the one-line usage only" "$ADRT" $A/index.ts 'io.out(HELP);' 'io.out(`${USAGE}\n`);'
plantswap "$R5" "an error usage grows to the full help" "$ADRT" $A/command/args.pure.ts "export const USAGE =
  'usage: hancrafted adr check" "export const USAGE =
  'usage: hancrafted adr check
"
plantswap "$R5" "init --help prints the one-line usage only" "$INITT" $I/index.ts 'io.out(HELP);' 'io.out(`${USAGE}\n`);'
plantswap "$R5" "init --help drops the integration list" "$INITT" $I/command/help.pure.ts '${INSTALLS}' ''
plantswap "$R5" "init --help drops the core-only statement" "$INITT" $I/command/help.pure.ts 'init --yes installs the core ADR pack only' 'init --yes installs ADR packs'
plantswap "$R5" "init --help drops the pack listing command" "$INITT" $I/command/help.pure.ts 'hancrafted adr packs list shows' 'it shows'
plantswap "$R5" "CODING_STANDARDS.md loses its ADR packs section" "$INITT" $I/integrations/agent-docs.pure.ts '## ADR packs' '## Notes'
plantswap "$R5" "CODING_STANDARDS.md stops naming the installed packs" "$INITT" $I/integrations/agent-docs.pure.ts 'Installed: ${installed}.' 'Using: ${installed}.'
plantswap "$R5" "CODING_STANDARDS.md stops listing the optional packs" "$INITT" $I/integrations/agent-docs.pure.ts 'const choices = optional.map(' "const choices = ''; optional.map("
plantswap "$R5" "CODING_STANDARDS.md drops the --yes statement" "$INITT" $I/integrations/agent-docs.pure.ts 'installs the core pack only.' 'installs packs.'
plantswap "$R5" "AGENTS.md stops pointing at the pack choice" "$INITT" $I/integrations/agent-docs.pure.ts 'It also says how the optional ADR packs are chosen and kept.' ''
