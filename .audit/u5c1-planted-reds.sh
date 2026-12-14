#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5c1-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate >/dev/null
}

H=packages/eval/evals/harness
S=packages/eval/evals/skills
TSC='npx tsc --noEmit'
LINT='npx oxlint --type-aware .'
FMT='npx oxfmt --check'
BOUNDS='npm run -s boundaries'
KNIP='npm run -s knip'
DEAD='npx fallow dead-code'
ARCH='npx archgate check'
FAST='npx vitest run --project eval'
SLOW='npx vitest run --config vitest.slow.config.ts --project eval'
write() { printf 'printf %q > %q' "$2" "$1"; }

plant "U5c1 eval under tsc" "a type error in a harness file" "$TSC" "$(write $H/probe.ts $'export const probe: number = \'a\';\n')"
plant "U5c1 eval under oxlint" "a core file imports a node builtin" "$LINT" "$(write $H/probe.ts $'import { readFileSync } from \'node:fs\';\nexport const probe = readFileSync;\n')"
plant "U5c1 eval under oxlint" "a skill file reads the process" "$LINT" "$(write $S/refine/probe.ts $'export const probe = process.cwd();\n')"
plant "U5c1 eval under oxfmt" "a misformatted harness file" "$FMT" "$(write $H/probe.ts $'export const   probe=1\n')"
plant "U5c1 core never imports the promptfoo package" "a core file imports promptfoo" "$LINT" "$(write $H/probe.ts $'import \'promptfoo\';\n')"
plant "U5c1 core never imports an adapter" "a core file imports an adapter" "$BOUNDS" "$(write $H/probe.ts $'import \'./adapters/claude.ts\';\n')"
plant "U5c1 core never imports an adapter" "a core file imports the promptfoo entry folder" "$BOUNDS" "$(write $H/probe.ts $'import \'./promptfoo/cli.ts\';\n')"
plant "U5c1 harness imports no skill" "a harness file imports a skill grader" "$BOUNDS" "$(write $H/probe.ts $'import \'../skills/fake-cli/graders/code/saw-note/grade.ts\';\n')"
plant "U5c1 harness imports no skill" "an adapter imports a skill grader" "$BOUNDS" "$(write $H/adapters/probe.ts $'import \'../../skills/fake-cli/graders/code/saw-note/grade.ts\';\n')"
plant "U5c1 a skill imports only its own files" "refine imports a fake-cli grader" "$BOUNDS" "$(write $S/refine/probe.ts $'import \'../fake-cli/graders/code/saw-note/grade.ts\';\n')"
plant "U5c1 a Verdict only from verdict()" "an as Verdict assertion in a grader" "$LINT" "$(write $S/fake-cli/graders/code/saw-note/probe.ts $'import type { Verdict } from \'../../../../../harness/graders/verdict.pure.ts\';\nexport const probe = { pass: true } as Verdict;\n')"
plant "U5c1 eval under knip" "an unused export in a harness file" "$KNIP" "$(write $H/probe.ts $'export const probe = 1;\n')"
plant "U5c1 eval under knip" "an undeclared dependency in a harness file" "$KNIP" "$(write $H/results-folder-probe.ts $'import \'left-pad\';\n')"
plant "U5c1 eval under fallow" "an unreachable harness file" "$DEAD" "$(write $H/probe.ts $'export const probe = 1;\n')"
plant "U5c1 HCODE-003 on eval" "a prose comment in a harness file" "$ARCH" "$(write $H/probe.ts $'// a note\nexport const probe = 1;\n')"
plant "U5c1 HCODE-003 on eval" "a SETUP marker in a grader" "$ARCH" "printf '// SETUP\n' >> $S/fake-cli/graders/code/saw-note/grade.ts"
plant "U5c1 HCODE-004 on eval" "a debt pointer to a missing record" "$ARCH" "printf '// debt: .audit/none.md\nexport const probe = 1;\n' > $H/probe.ts"
plant "U5c1 HTEST-002 on grader tests" "a grader test with a fourth top-level describe" "$ARCH" "printf \"\ndescribe('asks-everything', () => {});\n\" >> $S/refine/graders/code/asks-everything/grade.test.ts"
plant "U5c1 HTEST-002 on live tests" "a live test with one block and no sibling" "$ARCH" "$(write $H/probe.live.test.ts $'describe(\'success cases\', () => {});\n')"
plant "U5c1 ARCH-004 on eval" "a new eval file reads import.meta.dirname" "$ARCH" "$(write $H/probe.ts $'export const probe = import.meta.dirname;\n')"
plant "U5c1 HMOD-004 on eval" "a pure eval file calls path.resolve" "$ARCH" "$(write $H/probe.pure.ts $'import path from \'node:path\';\nexport const probe = path.resolve(\'a\');\n')"
plant "U5c1 ARCH-003 on eval" "eval depends on host" "$ARCH" "$(node_edit packages/eval/package.json "p.dependencies={'@hancrafted/host':'*'}")"
plant "U5c1 grader shape tool" "a grader describe renamed away from its folder" "$FAST evals/skills/layout.test.ts" "sed -i '' \"s/describe('asks-everything'/describe('other'/\" $S/refine/graders/code/asks-everything/grade.test.ts"
plant "U5c1 fast lane" "a failing eval test" "$FAST" "$(write $H/probe.test.ts $'import { describe, expect, it } from \'vitest\';\ndescribe(\'success cases\', () => {\n  it(\'x\', () => {\n    // ARRANGE\n    // ACT\n    // ASSERT\n    expect(1).toBe(2);\n  });\n});\n')"
plant "U5c1 slow lane" "a failing eval slow test" "$SLOW" "$(write $H/probe.slow.test.ts $'import { describe, expect, it } from \'vitest\';\ndescribe(\'success cases\', () => {\n  it(\'x\', () => {\n    // ARRANGE\n    // ACT\n    // ASSERT\n    expect(1).toBe(2);\n  });\n});\n')"
plantswap "U5c1 slow lane" "run.slow.test.ts back in the slow lane" "$SLOW" vitest.slow.config.ts "          exclude: [...configDefaults.exclude, 'evals/harness/promptfoo/run.slow.test.ts']," "          exclude: [...configDefaults.exclude],"
plantswap "U5c1 live lane" "the live guard removed" '! env -u EVALS_LIVE node -e "import(\"./vitest.live.setup.ts\").then((module) => module.setup())" >/dev/null 2>&1' vitest.live.setup.ts "process.env.EVALS_LIVE !== '1'" "false"
plantswap "U5c1 live lane" "live tests in the slow lane" '! npx vitest list --config vitest.slow.config.ts --project eval | grep -qF ".live.test.ts"' vitest.slow.config.ts "include: ['evals/**/*.slow.test.ts']," "include: ['evals/**/*.{slow,live}.test.ts'],"
plantswap "U5c1 live lane" "live tests in the fast lane" '! npx vitest list --project eval | grep -qE "^\[eval\] [^ ]*\.live\.test\.ts"' vitest.config.ts "'evals/**/*.live.test.ts'" "'evals/**/*.nothing.test.ts'"
plant "U5c1 fallowrc generated" "a zone widened without regenerating" 'npm run -s gen:fallowrc:check' "$(node_edit harness.config.json "p.zoneGlobs['eval:core'].allow=['eval:edge']")"
plantswap "U5c1 HTEST-002 pairing" "the .live lane dropped from the pairing" 'npx vitest run --project archgate HTEST-002' .archgate/adrs/HTEST-002-test-shape.rules.ts "['', '.slow', '.build', '.live']" "['', '.slow', '.build']"
plantswap "U5c1 HTEST-003 pack" "the pack edited without adr sync" 'node packages/cli/src/main.ts adr sync --check' packages/adr/packs/adrs/HTEST-003-test-lanes.md "a .live lane that only an explicit opt-in runs" "a .live lane"
plantswap "U5c1 init parity" "the HTEST-002 allowlist entry removed" 'npm run -s parity:init' scripts/parity-init.allowlist.json '"difference": "tree .archgate/adrs/HTEST-002-test-shape.md: content"' '"difference": "tree .archgate/adrs/HTEST-002-test-shape.md: contentx"'
