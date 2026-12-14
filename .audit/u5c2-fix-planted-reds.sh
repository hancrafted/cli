#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5c2-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate .audit >/dev/null
}

H=packages/eval/evals/harness
REFINE=packages/eval/skills/refine/scripts
RULES=.archgate/adrs/HCODE-006-escalated-tech-debt.rules.ts
LINT='npx oxlint --type-aware .'
BOUNDS='npm run -s boundaries'
ARCH='npx archgate check'
DEBT_TEST='npx vitest run --project archgate HCODE-006'
RUN_SLOW='npx vitest run --config vitest.slow.config.ts --project eval run.slow'
INTERRUPT='npx vitest run --config vitest.slow.config.ts --project eval cli-malformed-traces'
SELFTEST='scratch=$(mktemp -d) && git clone -q . "$scratch" && cp .audit/lib/plant.sh "$scratch/.audit/lib/plant.sh" && cd "$scratch" && git -c user.name=p -c user.email=p@p commit -qam plant --allow-empty && bash .audit/lib/plant-selftest.sh >/dev/null 2>&1; code=$?; rm -rf "$scratch"; exit $code'
write() { printf 'printf %q > %q' "$2" "$1"; }

plantswap "1 debt line read from its start" "the rule reads every unit id on the line again" "$DEBT_TEST" $RULES "const units = leadingUnits(line);" "const units = line.match(UNIT_MENTION_RE) ?? [];"
plantswap "1 debt line read from its start" "a two-unit leading list whose second unit is ticked" "$ARCH" .audit/hancrafted-monorepo.debt.md "Removing unit: U5e, the live refine run" "Removing unit: U5e and U5b, the live refine run"
plantswap "1 debt line read from its start" "a removing-unit line that opens with prose" "$ARCH" .audit/hancrafted-monorepo.debt.md "Removing unit: U5e, the live refine run" "Removing unit: the live refine run, U5e"
plant "2 eval:test covers only refine script tests" "a non-test refine script imports host" "$BOUNDS" "$(write $REFINE/probe.ts $'import \'@hancrafted/host\';\n')"
plantswap "3 regrade replay keyed by case id and prompt" "the case-id key drops the prompt" 'npx vitest run --project eval replay.pure' $H/regrade/replay.pure.ts '`${provider}\nid ${id}\n${prompt}`' '`${provider}\nid ${id}`'
plantswap "4 run config removed on SIGINT/SIGTERM" "the interrupt handler keeps the run config" "$INTERRUPT" $H/promptfoo/run.ts $'    interruptedBy = signal;\n    fs.remove(prepared.transient);' '    interruptedBy = signal;'
plantswap "4 run config removed on SIGINT/SIGTERM" "an interrupted run exits by promptfoo's code" "$INTERRUPT" $H/promptfoo/run.ts '    if (interruptedBy !== undefined) return EXIT_ON_SIGNAL[interruptedBy];' ''
plant "5 no-path-resolve" "resolve named from node:path/posix" "$LINT" "$(write $H/probe.ts $'import { resolve } from \'node:path/posix\';\nexport const probe = resolve(\'a\');\n')"
plant "5 no-path-resolve" "path.resolve through an alias" "$LINT" "$(write $H/probe.ts $'import path from \'node:path\';\nconst p = path;\nexport const probe = p.resolve(\'a\');\n')"
plant "5 no-path-resolve" "resolve read off an awaited import" "$LINT" "$(write $H/probe.ts $'export const probe = (await import(\'node:path\')).resolve(\'a\');\n')"
plant "5 no-path-resolve" "Reflect.get(path, 'resolve')" "$LINT" "$(write $H/probe.ts $'import path from \'node:path\';\nexport const probe = Reflect.get(path, \'resolve\');\n')"
plant "5 no-global-alias" "the process through an alias of globalThis" "$LINT" "$(write $H/probe.ts $'const g = globalThis;\nexport const probe = g.process;\n')"
plant "5 no-global-alias" "Reflect.get(globalThis, 'process')" "$LINT" "$(write $H/probe.ts $'export const probe = Reflect.get(globalThis, \'process\');\n')"
plant "5 no-cross-skill-import" "a template-literal import into another skill" "$LINT" "$(write $REFINE/probe.ts $'export const probe = await import(`../../drive/scripts/home.ts`);\n')"
plantswap "6 plant rows survive a revert" "plant_restore lets the revert reset the output file" "$SELFTEST" .audit/lib/plant.sh $'  revert\n  cp "$rows" "$OUT"' '  revert'
plantswap "7 errors name hancrafted eval" "the no-runs error names npm run evals again" "$RUN_SLOW" $H/results-folder.ts 'run \`hancrafted eval <skill>\` first' 'run \`npm run evals -- <skill>\` first'
plantswap "7 errors name the ref" "a missing ref fails with git's message" "$RUN_SLOW" $H/promptfoo/run.ts "    throw new Error(\`cannot find the ref '\${ref}' in \${repo}; name a branch, tag or commit with --ref\`);" '    throw new Error(`no such revision in ${repo}`);'
