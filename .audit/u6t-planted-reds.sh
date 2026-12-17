#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6t-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

PINS="npx vitest run --project init packages/init/src/integrations/action-pins.test.ts packages/init/src/integrations/action-pins-guard.test.ts"
GUARD="npx vitest run --project init packages/init/src/integrations/action-pins-guard.test.ts"
TABLE="npx vitest run --project init packages/init/src/integrations/action-pins.test.ts"
UPDATE_CHECK="node packages/cli/src/main.ts update --check"
PARITY="npm run -s build:bin >/dev/null 2>&1 && npm run -s parity:init >/dev/null 2>&1"
I=packages/init/src/integrations
T=$I/action-pins.pure.ts

R1="U6t a rendered workflow holds no uses: without a 40-hex commit"
R2="U6t no source file outside the pin table writes an action reference by hand"
R3="U6t the rendered line is uses: <repository>@<commit> # <version>, valid YAML"
R4="U6t the table holds 40 lowercase hex commits and v<major>.<minor>.<patch> versions"
R5="U6t this repository's workflows match what update renders"
R7="U6t dependabot ignores minor and patch releases of every action"
R6="U6t the workflow text change is an allowlisted parity difference"

plantswap "$R1" "checkout back to a tag in the shared steps" "$GUARD" "$I/github-ci-steps.pure.ts" "\`- uses: \${actionUses('checkout')}\`" "\`- uses: actions/checkout@v7\`"
plantswap "$R1" "download-artifact back to a tag in the binary install" "$GUARD" "$I/github-ci-steps.pure.ts" "\${actionUses('downloadArtifact')}" "actions/download-artifact@v8"
plantswap "$R1" "github-script back to a tag in the nightly report" "$GUARD" "$I/github-ci-nightly.pure.ts" "\${actionUses('githubScript')}" "actions/github-script@v8"
plantswap "$R1" "cache back to a tag in the nightly mutation job" "$GUARD" "$I/github-ci-nightly.pure.ts" "\${actionUses('cache')}" "actions/cache@v6"
plantswap "$R1" "upload-artifact back to a tag in the eval workflow" "$GUARD" "$I/eval-manual-workflow.pure.ts" "\${actionUses('uploadArtifact')}" "actions/upload-artifact@v7"
plantswap "$R1" "trivy checkout back to inline text" "$GUARD" "$I/trivy.pure.ts" "- uses: \${actionUses('checkout')}" "- uses: actions/checkout@v7"
plantswap "$R1" "trivy action back to inline text" "$GUARD" "$I/trivy.pure.ts" "warn only)
        uses: \${actionUses('trivy')}" "warn only)
        uses: aquasecurity/trivy-action@v0.36.0"
plantswap "$R1" "a local action passes as if pinned" "$GUARD" "$I/github-ci-steps.pure.ts" "\`- uses: \${actionUses('checkout')}\`" "\`- uses: ./.github/actions/checkout\`"
plantswap "$R1" "a docker ref passes as if pinned" "$GUARD" "$I/github-ci-steps.pure.ts" "\`- uses: \${actionUses('checkout')}\`" "\`- uses: docker://alpine:3\`"
plantswap "$R1" "the trivy commit truncated to 39 characters" "$GUARD" "$T" "ed142fd0673e97e23eac54620cfb913e5ce36c25'" "ed142fd0673e97e23eac54620cfb913e5ce36c2'"
plantswap "$R2" "setup-node written by hand with its commit and no table" "$GUARD" "$I/github-ci-steps.pure.ts" "\`- uses: \${actionUses('setupNode')}\`" "\`- uses: actions/setup-node@8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce # v7.2.0\`"
plantswap "$R2" "setup-bun back to its hand-written commit" "$GUARD" "$I/github-ci-steps.pure.ts" "\${actionUses('setupBun')}" "oven-sh/setup-bun@0c5077e51419868618aeaa5fe8019c62421857d6"
plantswap "$R3" "the version comment dropped" "$TABLE" "$T" "\`\${repository}@\${commit} # \${version}\`" "\`\${repository}@\${commit}\`"
plantswap "$R3" "the comment glued to the commit, so YAML reads it as the ref" "$PINS" "$T" "\`\${repository}@\${commit} # \${version}\`" "\`\${repository}@\${commit}#\${version}\`"
plantswap "$R4" "the trivy commit truncated to 39 characters (table)" "$TABLE" "$T" "ed142fd0673e97e23eac54620cfb913e5ce36c25'" "ed142fd0673e97e23eac54620cfb913e5ce36c2'"
plantswap "$R4" "an uppercase commit" "$PINS" "$T" "3d3c42e5aac5ba805825da76410c181273ba90b1'" "3D3C42E5AAC5BA805825DA76410C181273BA90B1'"
plantswap "$R4" "a major-only version" "$TABLE" "$T" "version: 'v7.0.1'" "version: 'v7'"
plantswap "$R5" "the pinned checkout version moves, this repository's ci.yml does not" "$UPDATE_CHECK" "$T" "version: 'v7.0.1'" "version: 'v7.0.2'"
plantswap "$R6" "the security.yml parity entry removed" "$PARITY" scripts/parity-init.allowlist.json '  {
    "difference": "tree .github/workflows/security.yml: content",
    "reason": "U6t pins every third-party action by full commit SHA with the version as a trailing comment; the entry is whole-file, so it admits any later security.yml change too"
  },
' ''
DEPENDABOT_TEST="npx vitest run --project init packages/init/src/integrations/ci-modules.test.ts"
plantswap "$R7" "the ignore block removed" "$DEPENDABOT_TEST" "$I/dependabot.pure.ts" "    ignore:
      - dependency-name: '*'
        update-types:
          - 'version-update:semver-minor'
          - 'version-update:semver-patch'
" ""
plantswap "$R7" "the minor update type dropped" "$DEPENDABOT_TEST" "$I/dependabot.pure.ts" "          - 'version-update:semver-minor'
" ""
plantswap "$R2" "a second pin table holds a bare commit with no uses: and no owner/repo@" "$GUARD" "$I/github-ci-steps.pure.ts" "const BUN_VERSION = '1.3.14';" "const BUN_VERSION = '1.3.14';
export const CHECKOUT_COMMIT = '3d3c42e5aac5ba805825da76410c181273ba90b1';"
plantswap "$R7" "an extra key silences dependabot" "$DEPENDABOT_TEST" "$I/dependabot.pure.ts" "      interval: weekly
" "      interval: weekly
    open-pull-requests-limit: 0
"
