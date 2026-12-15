#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6p-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

SRC=packages/init/src
RUN="npx vitest run"
CI_TESTS="$RUN $SRC/integrations/github-ci.test.ts"
BIN_TESTS="$RUN $SRC/integrations/ci-binary.test.ts"
CHOICES_TESTS="$RUN $SRC/update/choices.test.ts"
UPDATE_TESTS="$RUN $SRC/update/update-command.test.ts -t ciBinary"
INVALID_TESTS="$RUN $SRC/update/update-command.test.ts -t 'an invalid ciBinary'"
CHECK_REPO='dist/hancrafted update --check >/dev/null 2>&1'

V1="U6p the build job always runs and the gate never counts a skipped job as a pass"
V2="U6p ciBinary builds the binary from the commit in every workflow and downloads no release"
V3="U6p ciBinary is validated where config is read"
V4="U6p update carries ciBinary into the rendered workflows and keeps ci.yml managed"

plantswap "$V1" "the build job gets its build-script condition back" "$CI_TESTS" "$SRC/integrations/github-ci-workflow.pure.ts" $'    ...needsBinary(binary),\n    \'runs-on: ubuntu-latest\',' $'    ...needsBinary(binary),\n    ...(id === \'build\' ? ["if: needs.static.outputs.build == \'true\'"] : []),\n    \'runs-on: ubuntu-latest\','
plantswap "$V1" "the gate lets a skipped build pass" "$CI_TESTS" "$SRC/integrations/github-ci-workflow.pure.ts" "|| needs.build.result != 'success'\";" "|| (needs.build.result != 'success' && needs.build.result != 'skipped')\";"
plantswap "$V1" "the gate stops checking the build result" "$CI_TESTS" "$SRC/integrations/github-ci-workflow.pure.ts" " || needs.build.result != 'success'\";" "\";"

plantswap "$V2" "the install step ignores ciBinary and downloads the release" "$BIN_TESTS" "$SRC/integrations/github-ci-steps.pure.ts" "binary === undefined ? INSTALL_HANCRAFTED : installBuilt(binary)" "INSTALL_HANCRAFTED"
plantswap "$V2" "setup-bun is pinned by a tag, not a commit SHA" "$BIN_TESTS" "$SRC/integrations/github-ci-steps.pure.ts" "oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6" "oven-sh/setup-bun@v2"
plantswap "$V2" "the consumer jobs stop needing the binary job" "$BIN_TESTS" "$SRC/integrations/github-ci-steps.pure.ts" "const ids = [...(binary === undefined ? [] : [BINARY_JOB]), ...others];" "const ids = [...others];"
plantswap "$V2" "the nightly report stops waiting for the binary job" "$BIN_TESTS" "$SRC/integrations/github-ci-nightly.pure.ts" "...(binary === undefined ? [] : ['binary']), 'slow'" "'slow'"
plantswap "$V2" "the eval workflow ignores ciBinary" "$BIN_TESTS" "$SRC/integrations/eval-manual-workflow.pure.ts" "setupSteps(has(input, 'archgate'), binary)" "setupSteps(has(input, 'archgate'))"
plantswap "$V2" "the build command is not quoted for YAML" "$BIN_TESTS" "$SRC/integrations/github-ci-steps.pure.ts" '`  run: ${yamlQuote(binary.command)}`' '`  run: ${binary.command}`'
plantswap "$V2" "the artifact is looked up by its full path, not its file name" "$BIN_TESTS" "$SRC/integrations/github-ci-steps.pure.ts" "posix.basename(binary.path.replaceAll('\\\\', '/'))" "binary.path"
plantswap "$V2" "the upload no longer fails when the file is missing" "$BIN_TESTS" "$SRC/integrations/github-ci-steps.pure.ts" "'    if-no-files-found: error'," "'    if-no-files-found: ignore',"

plantswap "$V2" "the HANCRAFTED_BINARY value is not quoted for YAML" "$BIN_TESTS" "$SRC/integrations/github-ci-steps.pure.ts" "\`    \${BINARY_OVERRIDE}: \${yamlQuote(\`\${binaryDirectory}/\${posix.basename(binary.path.replaceAll('\\\\', '/'))}\`)}\`," "\`    \${BINARY_OVERRIDE}: \${binaryDirectory}/\${posix.basename(binary.path.replaceAll('\\\\', '/'))}\`,"
plantswap "$V2" "a re-run is not allowed to overwrite the artifact" "$BIN_TESTS" "$SRC/integrations/github-ci-steps.pure.ts" "'    overwrite: true'," "'    overwrite: false',"
plantswap "$V2" "the artifact downloads into another directory than the one HANCRAFTED_BINARY names" "$BIN_TESTS" "$SRC/integrations/github-ci-steps.pure.ts" "\`    path: \${binaryDirectory}\`," "\`    path: \${binaryDirectory}-x\`,"

plantswap "$V3" "an absolute path is accepted" "$CHOICES_TESTS" "$SRC/plan/ci-binary.pure.ts" "if (posix.isAbsolute(path) || win32.isAbsolute(path))" "if (false)"
plantswap "$V3" "a path through .. is accepted" "$CHOICES_TESTS" "$SRC/plan/ci-binary.pure.ts" "if (path.split(/[\\\\/]/).includes('..'))" "if (false)"
plantswap "$V3" "an empty command is accepted" "$CHOICES_TESTS" "$SRC/plan/ci-binary.pure.ts" "if (command.trim() === '')" "if (false)"
plantswap "$V3" "an unknown key is accepted" "$CHOICES_TESTS" "$SRC/plan/ci-binary.pure.ts" "if (unknown.length > 0)" "if (false)"
plantswap "$V3" "choicesOf never reads the problem" "$CHOICES_TESTS" "$SRC/update/choices.pure.ts" "problemOf(binary)]" "undefined]"

plantswap "$V3" "a path holding an expression is accepted" "$CHOICES_TESTS" "$SRC/plan/ci-binary.pure.ts" "if (path.includes('\${{'))" "if (false)"
plantswap "$V3" "a path with a glob character is accepted" "$CHOICES_TESTS" "$SRC/plan/ci-binary.pure.ts" "if (/[*?[\\]{}]/.test(path))" "if (false)"
plantswap "$V3" "a path ending in a dot is accepted" "$CHOICES_TESTS" "$SRC/plan/ci-binary.pure.ts" "if (path.split(/[\\\\/]/).at(-1) === '.')" "if (false)"
plantswap "$V3" "a command holding an expression is accepted" "$CHOICES_TESTS" "$SRC/plan/ci-binary.pure.ts" "if (command.includes('\${{'))" "if (false)"
plantswap "$V3" "update runs with a glob path in ciBinary" "$INVALID_TESTS" "$SRC/plan/ci-binary.pure.ts" "if (/[*?[\\]{}]/.test(path))" "if (false)"

plantswap "$V4" "answersOf drops ciBinary" "$UPDATE_TESTS" "$SRC/update/choices.pure.ts" "  ...(ciBinary === undefined ? {} : { ciBinary })," ""
plantswap "$V4" "inference drops ciBinary" "$UPDATE_TESTS" "$SRC/update/infer.impure.ts" "    ...(declared.ciBinary === undefined ? {} : { ciBinary: declared.ciBinary })," ""
plantswap "$V4" "the declared choices drop ciBinary" "$UPDATE_TESTS" "$SRC/update/choices.pure.ts" "    ...('ciBinary' in binary ? { ciBinary: binary.ciBinary } : {})," ""
plantswap "$V4" "this repo's ciBinary key is removed, so ci.yml no longer matches" "$CHECK_REPO" harness.config.json '  "ciBinary": { "command": "npm run -s build:bin:linux-x64", "path": "dist/hancrafted-linux-x64" },
' ''
plantswap "$V4" "this repo's ci.yml is edited by hand (the bun version)" "$CHECK_REPO" .github/workflows/ci.yml "bun-version: 1.3.14" "bun-version: 1.3.13"
