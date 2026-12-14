#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6a-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

INIT_SRC=packages/init/src/integrations
HARNESS=packages/eval/evals/harness
INIT_TEST="npx vitest run --project init $INIT_SRC/eval.test.ts"
PIN_TEST="npx vitest run scripts/promptfoo-pin.test.ts"
KIT_CHECK="node scripts/gen-grader-kit.ts --check"
STANDALONE="npx vitest run --project eval $HARNESS/skills-standalone.test.ts"
CONFIG_TEST="npx vitest run --project eval $HARNESS/promptfoo/run-config.pure.test.ts"
FILTER_TEST="npx vitest run --project eval $HARNESS/promptfoo/provider-filter.pure.test.ts"
VERSION_TEST="npx vitest run --project eval $HARNESS/promptfoo/promptfoo-version.pure.test.ts"
ROUTE="npx vitest run --config vitest.slow.config.ts $HARNESS/promptfoo/adopter-route.slow.test.ts"
ADOPTER="npm run -s gen:embedded >/dev/null && npm run -s build:bin >/dev/null && node scripts/adopter-eval.ts dist/hancrafted"
EVALPURE=$INIT_SRC/eval.pure.ts
TEMPLATE=$INIT_SRC/eval-template.pure.ts
FALLOW=$INIT_SRC/fallow.pure.ts
KNIP=$INIT_SRC/knip.pure.ts
CONFIG=$HARNESS/promptfoo/run-config.pure.ts
FILTER=$HARNESS/promptfoo/provider-filter.pure.ts
VERSION=$HARNESS/promptfoo/promptfoo-version.pure.ts
TOOLING=$HARNESS/promptfoo/tooling-check.ts
RUN=$HARNESS/promptfoo/run.ts

R1="1 init pins promptfoo and writes an eval script"
plantswap "$R1" "promptfoo is installed unpinned" "$INIT_TEST" "$EVALPURE" 'dev: [`promptfoo@${PROMPTFOO_VERSION}`]' "dev: ['promptfoo']"
plantswap "$R1" "the eval script is not written" "$INIT_TEST" "$EVALPURE" "{ kind: 'mergePackageJson', patch: { scripts: { eval: 'hancrafted eval' } } }," ""
plantswap "$R1" "init pins another promptfoo than eval is built against" "$PIN_TEST" "$EVALPURE" "PROMPTFOO_VERSION = '0.127.0'" "PROMPTFOO_VERSION = '0.128.0'"
plantswap "$R1" "eval is built against another promptfoo than init pins" "$PIN_TEST" "$VERSION" "PROMPTFOO_BUILT_AGAINST = '0.127.0'" "PROMPTFOO_BUILT_AGAINST = '0.128.0'"

R2="2 init ignores the eval outputs"
plantswap "$R2" "evals/.promptfoo/ is not ignored" "$INIT_TEST" "$EVALPURE" "['evals/.promptfoo/', 'evals/skills/*/results/']" "['evals/skills/*/results/']"
plantswap "$R2" "the results folders are not ignored" "$INIT_TEST" "$EVALPURE" "['evals/.promptfoo/', 'evals/skills/*/results/']" "['evals/.promptfoo/']"
plantswap "$R2" "a real run leaves the tree dirty" "$ADOPTER" "$EVALPURE" "{ kind: 'appendLines', path: '.gitignore', lines: EVAL_GITIGNORE_LINES }," ""

R3="3 init renders the grader kit as tool-owned files from the one in packages/eval"
plantswap "$R3" "the kit is not rendered" "$INIT_TEST" "$EVALPURE" "      ...kit," ""
plantswap "$R3" "the kit files are seeded, not tool-owned" "$INIT_TEST" "$EVALPURE" '      contents,
      overwrite: true,
    }));
    const template' '      contents,
      overwrite: false,
    }));
    const template'
plantswap "$R3" "the kit README is not rendered" "$INIT_TEST" "$EVALPURE" "{ kind: 'writeFile', path: \`\${GRADER_KIT_FOLDER}/README.md\`, contents: KIT_README, overwrite: true }," ""
plantswap "$R3" "a kit source file changes without its copy" "$KIT_CHECK" "$HARNESS/graders/verdict.pure.ts" "NOT_GRADED_PREFIX = 'not graded:'" "NOT_GRADED_PREFIX = 'ungraded:'"
plantswap "$R3" "a kit file leaves the manifest" "$KIT_CHECK" "$HARNESS/grader-kit.json" '    "guards.pure.ts",' ""
plantswap "$R3" "a kit file imports the kernel, which an adopter lacks" "$INIT_TEST" "$HARNESS/tool-call.types.ts" "export interface ToolCall" "import type { AbsolutePath } from '@hancrafted/kernel';

export interface ToolCall"
plantswap "$R3" "a kit file imports a file outside the kit" "$INIT_TEST" "$HARNESS/graders/grader.types.ts" "import type { Verdict } from './verdict.pure.ts';" "import type { Verdict } from './verdict.pure.ts';
import type { Agent } from '../ports.ts';"
plantswap "$R3" "a grader of the adopter check does not import the kit" "$ADOPTER" "$EVALPURE" "      ...kit," ""

R4="4 init scaffolds skills/ and evals/skills/ with a suite that runs"
plantswap "$R4" "the example grader does not import the kit" "$INIT_TEST" "$TEMPLATE" "const GRADE = \`import type { Grader } from '../../../../../harness/graders/grader.types.ts';" "const GRADE = \`import type { Grader } from './grader.types.ts';"
plantswap "$R4" "the example suite uses the old file provider id" "$INIT_TEST" "$TEMPLATE" "  - id: hancrafted:provider" "  - id: file://../../harness/promptfoo/provider.ts"
plantswap "$R4" "the example skill is not scaffolded" "$INIT_TEST" "$TEMPLATE" '  [`skills/${TEMPLATE_SKILL}/SKILL.md`]: SKILL_MD,' ""
plantswap "$R4" "the example test loses the import group line" "$INIT_TEST" "$TEMPLATE" "import { describe, expect, it } from 'vitest';

import grade" "import { describe, expect, it } from 'vitest';
import grade"

R5="5 fallow and knip accept evals, skills, the kit, promptfoo and the binary"
plantswap "$R5" "fallow does not accept evals/ and skills/" "$INIT_TEST" "$FALLOW" "const unzoned = has(input, 'eval') ? [...UNZONED_ROOT_FILES, ...EVAL_UNZONED] : UNZONED_ROOT_FILES;" "const unzoned = UNZONED_ROOT_FILES;"
plantswap "$R5" "fallow does not take the kit as entry" "$INIT_TEST" "$FALLOW" "      ...(has(input, 'eval') ? EVAL_ENTRIES : [])," ""
plantswap "$R5" "knip flags promptfoo as unused" "$INIT_TEST" "$KNIP" "    ...(has(input, 'eval') ? ['promptfoo'] : [])," ""
plantswap "$R5" "eval is not counted as calling the binary" "$INIT_TEST" "packages/init/src/plan/verify-command.pure.ts" "['verify', 'mutation', 'markdown-harness', 'eval']" "['verify', 'mutation', 'markdown-harness']"

R6="6 the provider id is not a path"
plantswap "$R6" "hancrafted:provider is not recognised" "$CONFIG_TEST" "$CONFIG" "value === id || (typeof" "(typeof"
plantswap "$R6" "the old file:// provider id stops working" "$CONFIG_TEST" "$CONFIG" "value.startsWith(FILE_PREFIX) && value.endsWith(suffix)" "false"
plantswap "$R6" "hancrafted:judge is not recognised" "$CONFIG_TEST" "$CONFIG" "isId(id, JUDGE_ID, JUDGE_SUFFIX)" "isId(id, 'judge-id-nobody-writes', JUDGE_SUFFIX)"
plantswap "$R6" "the provider label is dropped" "$CONFIG_TEST" "$CONFIG" "...(typeof label === 'string' ? { label } : {})" ""

R7="7 eval warns on another promptfoo version and names the install command"
plantswap "$R7" "a different version does not warn" "$VERSION_TEST" "$VERSION" "if (installed === PROMPTFOO_BUILT_AGAINST) return undefined;" "return undefined;"
plantswap "$R7" "the matching version warns" "$VERSION_TEST" "$VERSION" "if (installed === PROMPTFOO_BUILT_AGAINST) return undefined;" "if (installed === undefined) return undefined;"
plantswap "$R7" "the missing error does not name the install command" "$VERSION_TEST" "$VERSION" 'run \`${PROMPTFOO_INSTALL}\` (${PROMPTFOO_BUILT_AGAINST} is the version hancrafted eval is built against)' "add it to the project's dependencies"
plantswap "$R7" "eval never checks the installed version" "$ROUTE" "$TOOLING" "  const versionNotice = await installedVersionWarning(ports, promptfoo, run.repo);" "  const versionNotice = undefined;"
TOOLING_CALL="  const tooling = await checkTooling(ports, settings, { repo: target.repo, providers: configured.providers, args });"
export TOOLING_CALL RUN
plant "$R7" "eval creates the results folder before it looks for promptfoo" "$ROUTE" 'swap "$RUN" "$TOOLING_CALL
" "" && swap "$RUN" "  return { target, run, regradeFrom, sha, transient, ...tooling };" "$TOOLING_CALL
  return { target, run, regradeFrom, sha, transient, ...tooling };"'

R8="8 --filter-providers applies before a real CLI is refused"
plantswap "$R8" "the filter is ignored" "$FILTER_TEST" "$FILTER" "  if (regex === undefined) return providers;
  return providers.filter" "  return providers.filter"
plantswap "$R8" "the filter drops providers that match" "$FILTER_TEST" "$FILTER" "regex.test(id) || (label !== undefined && regex.test(label))" "!(regex.test(id) || (label !== undefined && regex.test(label)))"
plantswap "$R8" "the filter reads the label only" "$FILTER_TEST" "$FILTER" "regex.test(id) || (label !== undefined" "(label !== undefined"
plantswap "$R8" "--filter-targets is not read" "$FILTER_TEST" "$FILTER" "const FLAGS = ['--filter-providers', '--filter-targets'];" "const FLAGS = ['--filter-providers'];"
plantswap "$R8" "eval refuses every configured provider again" "$ROUTE" "$TOOLING" "  const chosen = providersToRun(run.providers, run.args.passthrough);" "  const chosen = run.providers;"

R9="9 skill script tests import no workspace package"
plantswap "$R9" "the skill test helper imports the kernel again" "$STANDALONE" "packages/eval/skills/refine/scripts/test-helpers.ts" "import { spawn } from 'node:child_process';" "import { spawn } from 'node:child_process';
import type { AbsolutePath } from '@hancrafted/kernel';"

R10="10 the adopter check runs on a real init project"
plantswap "$R10" "the check stubs npm again" "$ADOPTER" "scripts/adopter-eval.ts" "const STUBBED_TOOLS = ['gh'];" "const STUBBED_TOOLS = ['gh', 'npm'];"
plantswap "$R10" "init installs promptfoo unpinned" "$ADOPTER" "$EVALPURE" 'dev: [`promptfoo@${PROMPTFOO_VERSION}`]' "dev: ['promptfoo@latest']"
