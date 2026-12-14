#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6d-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

INIT=packages/init/src/integrations
MODULES="npx vitest run --project init $INIT/ci-modules.test.ts"
LINT="npx vitest run --config vitest.slow.config.ts --project init $INIT/ci-actionlint.slow.test.ts"
ASSET="rm -f dist/hancrafted-linux-x64; node packages/cli/src/main.ts verify build"

R1="1 a module selected is written"
plantswap "$R1" "nightly is selected and writes nothing" "$MODULES" "$INIT/nightly.pure.ts" "    return [
      { kind: 'writeFile', path: '.github/workflows/nightly.yml', contents: nightlyWorkflow(ctx), overwrite: true },
    ];" "    return [];"
plantswap "$R1" "dependabot is selected and writes nothing" "$MODULES" "$INIT/dependabot.pure.ts" "    return [{ kind: 'writeFile', path: '.github/dependabot.yml', contents: DEPENDABOT, overwrite: true }];" "    return [];"
plantswap "$R1" "eval-manual writes the workflow to another path" "$MODULES" "$INIT/eval-manual.pure.ts" "path: '.github/workflows/eval.yml'" "path: '.github/workflows/evals.yml'"
plantswap "$R1" "github-ci also writes nightly.yml" "$MODULES" "$INIT/github-ci.pure.ts" "    return [{ kind: 'writeFile', path: '.github/workflows/ci.yml', contents: ciWorkflow(ctx), overwrite: true }];" "    return [
      { kind: 'writeFile', path: '.github/workflows/ci.yml', contents: ciWorkflow(ctx), overwrite: true },
      { kind: 'writeFile', path: '.github/workflows/nightly.yml', contents: ciWorkflow(ctx), overwrite: true },
    ];"

R2="2 eval-manual never triggers on a change"
plantswap "$R2" "the eval workflow triggers on push" "$MODULES" "$INIT/eval-manual-workflow.pure.ts" "  'on:',
  '  workflow_dispatch:'," "  'on:',
  '  push:',
  '  workflow_dispatch:',"
plantswap "$R2" "the eval workflow triggers on a schedule" "$MODULES" "$INIT/eval-manual-workflow.pure.ts" "  'on:',
  '  workflow_dispatch:'," "  'on:',
  '  schedule:',
  '    - cron: 0 3 * * *',
  '  workflow_dispatch:',"
plantswap "$R2" "the live opt-in is dropped" "$MODULES" "$INIT/eval-manual-workflow.pure.ts" "    'env:',
    \"  EVALS_LIVE: '1'\",
" ""
plantswap "$R2" "the provider filter input is dropped" "$MODULES" "$INIT/eval-manual-workflow.pure.ts" "  '      providers:',
" "  '      provider:',
"
plantswap "$R2" "the run step echoes a secret" "$MODULES" "$INIT/eval-manual-workflow.pure.ts" "    exit(run.status ?? 1);" "    console.log(env.ANTHROPIC_API_KEY); exit(run.status ?? 1);"
plantswap "$R2" "a secret reaches an earlier step" "$MODULES" "$INIT/eval-manual-workflow.pure.ts" "  '- name: Install the agent CLIs',
" "  '- name: Install the agent CLIs',
  '  env:',
  '    ANTHROPIC_API_KEY: \${{ secrets.ANTHROPIC_API_KEY }}',
"

R3="3 every job calls the binary"
plantswap "$R3" "the unit job runs npm test" "$MODULES" "$INIT/github-ci-workflow.pure.ts" "\`  run: \${verifyCommand('unit')}\`" "'  run: npm test'"
plantswap "$R3" "the nightly slow job runs npm test" "$MODULES" "$INIT/github-ci-nightly.pure.ts" "\`    run: \${verifyCommand('nightly')}\`" "'    run: npm test'"
plantswap "$R3" "the mutation job runs fallow directly" "$MODULES" "$INIT/github-ci-nightly.pure.ts" "\`    run: \${verifyCommand('mutation', '--gate')}\`" "'    run: npx fallow mutation'"

R4="4 the binary step works before a release exists"
plantswap "$R4" "a missing asset is not an error" "$MODULES" "$INIT/github-ci-steps.pure.ts" "if (!response.ok) throw" "if (response.ok === undefined) throw"
plantswap "$R4" "the message no longer names U7" "$MODULES" "$INIT/github-ci-steps.pure.ts" "release pipeline (U7) publishes" "release pipeline publishes"
plantswap "$R4" "the message no longer names the override" "$MODULES" "$INIT/github-ci-steps.pure.ts" "and set \${BINARY_OVERRIDE} to the file" "and set it to the file"
plantswap "$R4" "the downloaded asset is arm64" "$MODULES" "$INIT/github-ci-steps.pure.ts" "const HANCRAFTED_LINUX_ASSET = 'hancrafted-linux-x64';" "const HANCRAFTED_LINUX_ASSET = 'hancrafted-linux-arm64';"
plantswap "$R4" "the supplied binary is ignored" "$MODULES" "$INIT/github-ci-steps.pure.ts" "\`    if (env.\${BINARY_OVERRIDE}) {\`," "'    if (false) {',"
plantswap "$R4" "the install no longer reaches the path" "$MODULES" "$INIT/github-ci-steps.pure.ts" "env.GITHUB_PATH, env.RUNNER_TEMP" "env.GITHUB_PATHS, env.RUNNER_TEMP"
plantswap "$R4" "the pinned version is not read" "$MODULES" "$INIT/github-ci-steps.pure.ts" "+ hancraftedVersion + '/" "+ '0.0.0' + '/"
plantswap "$R4" "the install exits zero after a failed download" "$MODULES" "$INIT/github-ci-steps.pure.ts" "\"      console.error('::error::' + error.message);\",
  '      exit(1);'," "\"      console.error('::error::' + error.message);\",
  '      exit(0);',"

R5="5 actionlint stays clean on every module"
plantswap "$R5" "the gate needs a job that does not exist" "$LINT" "$INIT/github-ci-workflow.pure.ts" "'needs: [static, unit, build]'," "'needs: [static, unit, builds]',"
plantswap "$R5" "the eval workflow uses an unknown context" "$LINT" "$INIT/eval-manual-workflow.pure.ts" "'    SKILL: \${{ inputs.skill }}'," "'    SKILL: \${{ inputz.skill }}',"
plantswap "$R5" "the nightly report needs an unknown job" "$LINT" "$INIT/github-ci-nightly.pure.ts" "'slow, mutation'" "'slow, mutations'"

R6="6 the build produces the linux-x64 asset"
plantswap "$R6" "the cross-compile target is dropped" "$ASSET" "package.json" "--target=bun-linux-x64 " ""
plantswap "$R6" "the asset is written under another name" "$ASSET" "package.json" "--outfile dist/hancrafted-linux-x64" "--outfile dist/hancrafted-linux"
plantswap "$R6" "the verify build plan no longer builds it" "$ASSET" "harness.config.json" '"args": ["run", "-s", "build:bin:linux-x64"]' '"args": ["run", "-s", "build:bin"]'
