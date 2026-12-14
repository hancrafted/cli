#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6d-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

def() {
  local text
  IFS= read -r -d '' text || true
  printf -v "$1" '%s' "${text%$'\n'}"
}

INIT=packages/init/src/integrations
MODULES="npx vitest run --project init $INIT/ci-modules.test.ts"
GITHUB_CI="npx vitest run --project init $INIT/github-ci.test.ts"
LINT="npx vitest run --config vitest.slow.config.ts --project init $INIT/ci-actionlint.slow.test.ts"
ASSET="npx vitest run --project tooling scripts/linux-asset-check.test.ts"
BUILD="rm -f dist/hancrafted-linux-x64; node packages/cli/src/main.ts verify build"
EVAL=$INIT/eval-manual-workflow.pure.ts

R1="1 a secret is scoped to the run step"
def OLD <<'EOT'
    "  EVALS_LIVE: '1'",
EOT
def NEW <<'EOT'
    "  EVALS_LIVE: '1'",
    '  ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}',
EOT
plantswap "$R1" "ANTHROPIC_API_KEY in the eval job env" "$MODULES" "$EVAL" "$OLD" "$NEW"
def OLD <<'EOT'
  'concurrency:',
EOT
def NEW <<'EOT'
  'env:',
  '  ANTHROPIC_API_KEY: ${{ secrets.ANTHROPIC_API_KEY }}',
  'concurrency:',
EOT
plantswap "$R1" "ANTHROPIC_API_KEY in the workflow env" "$MODULES" "$EVAL" "$OLD" "$NEW"
def OLD <<'EOT'
  '- name: Install the agent CLIs',
EOT
def NEW <<'EOT'
  '- name: Install the agent CLIs',
  '  env:',
  '    COPILOT_GITHUB_TOKEN: ${{ secrets.COPILOT_GITHUB_TOKEN }}',
EOT
plantswap "$R1" "COPILOT_GITHUB_TOKEN on the install step" "$MODULES" "$EVAL" "$OLD" "$NEW"

R2="2 permissions are exact"
def OLD <<'EOT'
  'permissions:',
  '  contents: read',
EOT
def NEW <<'EOT'
  'permissions:',
  '  contents: write',
EOT
plantswap "$R2" "eval contents write" "$MODULES" "$EVAL" "$OLD" "$NEW"
def NEW <<'EOT'
  'permissions: write-all',
EOT
plantswap "$R2" "eval write-all" "$MODULES" "$EVAL" "$OLD" "$NEW"
def OLD <<'EOT'
    '  contents: read',
EOT
def NEW <<'EOT'
    '  contents: write',
EOT
plantswap "$R2" "ci contents write" "$MODULES" "$INIT/github-ci-workflow.pure.ts" "$OLD" "$NEW"
def OLD <<'EOT'
  'permissions:',
  '  contents: read',
EOT
def NEW <<'EOT'
  'permissions:',
  '  contents: read',
  '  issues: write',
EOT
plantswap "$R2" "nightly issues write at the workflow level" "$MODULES" "$INIT/github-ci-nightly.pure.ts" "$OLD" "$NEW"
def OLD <<'EOT'
    'steps:',
    '  - name: File the failure',
EOT
def NEW <<'EOT'
    'steps:',
    '  - name: File the failure',
    '    permissions: write-all',
EOT
plantswap "$R2" "a nightly step claims write-all" "$MODULES" "$INIT/github-ci-nightly.pure.ts" "$OLD" "$NEW"

R3="3 the eval job runs under an environment"
def OLD <<'EOT'
    'environment: evals',
EOT
plantswap "$R3" "the environment is dropped" "$MODULES" "$EVAL" "$OLD" ""

R4="4 inputs are validated before hancrafted eval runs"
def OLD <<'EOT'
  `    if (!/${SKILL_PATTERN}/.test(env.SKILL)) refuse('the skill input must match ${SKILL_PATTERN}');`,
EOT
plantswap "$R4" "skill=--trace-content is not refused" "$MODULES" "$EVAL" "$OLD" ""
def OLD <<'EOT'
  "    if (!fs.existsSync('evals/skills/' + env.SKILL + '/promptfooconfig.yaml')) refuse('the skill input names no folder under evals/skills');",
EOT
plantswap "$R4" "skill=export is not refused" "$MODULES" "$EVAL" "$OLD" ""
def OLD <<'EOT'
  `    if (!/${PROVIDERS_PATTERN}/.test(env.PROVIDERS)) refuse('the providers input must match ${PROVIDERS_PATTERN}');`,
EOT
plantswap "$R4" "providers=--trace-content is not refused" "$MODULES" "$EVAL" "$OLD" ""
def OLD <<'EOT'
const PROVIDERS_PATTERN = '^([A-Za-z0-9][A-Za-z0-9._|()*+?-]*)?$';
EOT
def NEW <<'EOT'
const PROVIDERS_PATTERN = '^.*$';
EOT
plantswap "$R4" "the providers charset is any text" "$MODULES" "$EVAL" "$OLD" "$NEW"

R5="5 the report is uploaded and the traces are not"
def OLD <<'EOT'
    path: evals/skills/${{ inputs.skill }}/results/*/report.md
EOT
def NEW <<'EOT'
    path: evals/skills/${{ inputs.skill }}/results
EOT
plantswap "$R5" "the whole results folder is uploaded" "$MODULES" "$EVAL" "$OLD" "$NEW"
def OLD <<'EOT'
  '- name: Upload the report',
  '  if: always()',
EOT
def NEW <<'EOT'
  '- name: Upload the report',
EOT
plantswap "$R5" "the upload is skipped after a failed run" "$MODULES" "$EVAL" "$OLD" "$NEW"
def OLD <<'EOT'
...RUN_EVAL, ...UPLOAD_REPORT]
EOT
def NEW <<'EOT'
...RUN_EVAL]
EOT
plantswap "$R5" "no upload step" "$MODULES" "$EVAL" "$OLD" "$NEW"

R6="6 hancraftedVersion is validated as semver"
def OLD <<'EOT'
const SEMVER_TEST = '/^[0-9]+\\.[0-9]+\\.[0-9]+(-[0-9A-Za-z.]+)?$/.test(hancraftedVersion)';
EOT
def NEW <<'EOT'
const SEMVER_TEST = 'true';
EOT
plantswap "$R6" "a ../ version builds a url" "$MODULES" "$INIT/github-ci-steps.pure.ts" "$OLD" "$NEW"

R7="7 the installed binary is executable"
def OLD <<'EOT'
  '      fs.chmodSync(binary, 0o755);',
EOT
def NEW <<'EOT'
  '      fs.statSync(binary);',
EOT
plantswap "$R7" "chmodSync is dropped" "$MODULES" "$INIT/github-ci-steps.pure.ts" "$OLD" "$NEW"

R8="8 no step prints a secret"
def OLD <<'EOT'
  '    exit(run.status ?? 1);',
EOT
def NEW <<'EOT'
  '    process.stdout.write(env.ANTHROPIC_API_KEY);',
  '    exit(run.status ?? 1);',
EOT
plantswap "$R8" "process.stdout.write of a secret" "$MODULES" "$EVAL" "$OLD" "$NEW"
def NEW <<'EOT'
  "    console.log(Buffer.from(env.COPILOT_GITHUB_TOKEN).toString());",
  '    exit(run.status ?? 1);',
EOT
plantswap "$R8" "console.log of a secret" "$MODULES" "$EVAL" "$OLD" "$NEW"
def NEW <<'EOT'
  '    spawnSync("printenv", { stdio: "inherit" });',
  '    exit(run.status ?? 1);',
EOT
plantswap "$R8" "printenv from the run step" "$MODULES" "$EVAL" "$OLD" "$NEW"

R9="9 a missing workflow fails the test"
def OLD <<'EOT'
      { kind: 'writeFile', path: '.github/workflows/nightly.yml', contents: nightlyWorkflow(ctx), overwrite: true },
EOT
plantswap "$R9" "nightly.yml is not written" "$GITHUB_CI" "$INIT/nightly.pure.ts" "$OLD" ""
plantswap "$R9" "the check script reads another default asset" "$ASSET" "scripts/linux-asset-check.ts" "'dist/hancrafted-linux-x64'" "'dist/hancrafted'"
plantswap "$R9" "the check script exits zero for a bad asset" "$ASSET" "scripts/linux-asset-check.ts" "process.exitCode = problems.length === 0 ? 0 : 1;" "process.exitCode = 0;"

R10="10 actionlint comes from the repository"
plantswap "$R10" "the gate needs a job that does not exist" "$LINT" "$INIT/github-ci-workflow.pure.ts" "'needs: [static, unit, build]'," "'needs: [static, unit, builds]',"
def OLD <<'EOT'
    '    SKILL: ${{ inputs.skill }}',
EOT
def NEW <<'EOT'
    '    SKILL: ${{ inputz.skill }}',
EOT
plantswap "$R10" "the eval workflow uses an unknown context" "$LINT" "$EVAL" "$OLD" "$NEW"
