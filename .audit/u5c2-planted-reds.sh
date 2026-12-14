#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u5c2-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
  git clean -qfd packages scripts .archgate .audit >/dev/null
}

H=packages/eval/evals/harness
LINT='npx oxlint --type-aware .'
BOUNDS='npm run -s boundaries'
ARCH='npx archgate check'
STRIP='node .audit/u5b-eval-strip.mjs check'
BASELINE='sh .audit/u5b-fake-cli-baseline.sh cli'
write() { printf 'printf %q > %q' "$2" "$1"; }

plant "U5c2 env read only in cli" "a core file reads process.env" "$LINT" "$(write $H/probe.ts $'export const probe = process.env.HOME;\n')"
plant "U5c2 core takes ports" "a core file imports node:fs" "$LINT" "$(write $H/probe.ts $'import { readFileSync } from \'node:fs\';\nexport const probe = readFileSync;\n')"
plant "U5c2 core takes ports" "an adapter imports node:child_process" "$LINT" "$(write $H/adapters/probe.ts $'import { spawn } from \'node:child_process\';\nexport const probe = spawn;\n')"
plant "U5c2 core takes ports" "a core file imports host" "$BOUNDS" "$(write $H/probe.ts $'import \'@hancrafted/host\';\n')"
plant "U5c2 core never imports an adapter" "a core file imports an adapter after the kernel edge" "$BOUNDS" "$(write $H/probe.ts $'import \'./adapters/claude.ts\';\n')"
plant "U5c2 eval depends only on kernel" "eval depends on cli" "$ARCH" "$(node_edit packages/eval/package.json "p.dependencies['@hancrafted/cli']='*'")"
plant "U5c2 ARCH-004 without the three entries" "an eval file reads import.meta.dirname" "$ARCH" "$(write $H/adapters/fake-probe.ts $'export const probe = import.meta.dirname;\n')"
plantswap "U5c2 debt record names an open unit" "D1 names a ticked unit" "$ARCH" .audit/hancrafted-monorepo.debt.md "Removing unit: U5e" "Removing unit: U5b"
plantswap "U5c2 debt record names an open unit" "D1 has no removing-unit line" "$ARCH" .audit/hancrafted-monorepo.debt.md "- Removing unit:" "- Remove by:"
plantswap "U5c2 run.slow.test.ts in the slow lane" "run.slow.test.ts excluded again" 'npx vitest list --config vitest.slow.config.ts --project eval | grep -qF run.slow.test.ts' vitest.slow.config.ts "include: ['evals/**/*.slow.test.ts', 'skills/**/*.slow.test.ts']," "include: ['evals/**/*.slow.test.ts', 'skills/**/*.slow.test.ts'], exclude: ['evals/harness/promptfoo/run.slow.test.ts'],"
plant "U5c2 strip check" "a kept file deleted" "$STRIP" "rm packages/eval/evals/harness/report.pure.ts && git add -A packages/eval"
plant "U5c2 strip check" "a removed file brought back" "$STRIP" "git show 4f84bbc2:packages/eval/evals/harness/process.ts > packages/eval/evals/harness/process.ts && git add -A packages/eval"
plantswap "U5c2 fake-cli baseline spans" "the CLI span renamed" "$BASELINE" packages/eval/assets/fake-cli.sh "fake_cli.interaction" "fake_cli.other"
plantswap "U5c2 fake-cli baseline rows" "the fake CLI reply changed" "$BASELINE" packages/eval/assets/fake-cli.sh "skill=\$skill_line note=\$note_line msg=\$prompt" "skill=\$skill_line msg=\$prompt"
plantswap "U5c2 provider shim" "the shim spawns the wrong subcommand" 'npx vitest run --config vitest.slow.config.ts --project eval shim' packages/eval/assets/exchange.mjs "[...args, 'eval', subcommand]" "[...args, 'evaluate', subcommand]"
plantswap "U5c2 regrade replay" "replay ignores the occurrence" 'npx vitest run --project eval replay.pure' $H/regrade/replay.pure.ts "queueOf(key)?.[occurrence]" "queueOf(key)?.[0]"
plantswap "U5c2 host Proc timeout" "the deadline never marks timedOut" 'npx vitest run --project host node-proc' packages/host/src/lib/process-group.impure.ts "fired = true;" "fired = false;"
plantswap "U5c2 eval settings in cli" "EVALS_LIVE opts in on any value" 'npx vitest run --project cli eval-settings' packages/cli/src/lib/eval-settings.pure.ts "variables.EVALS_LIVE === '1'" "variables.EVALS_LIVE !== undefined"
plantswap "U5c2 skill source from the named repo" "the archive pathspec loses the skills folder" 'npx vitest run --config vitest.slow.config.ts --project eval workspace.slow' $H/workspace.ts '`skills/${options.skill}`]' '`${options.skill}`]'
