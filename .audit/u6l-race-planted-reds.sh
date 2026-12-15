#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6l-race-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

GUARD="npx vitest run packages/cli/src/lib/repo-plans.test.ts -t 'no two bun compiles in one phase'"
R1="U6l no verify plan runs two bun compiles in one phase, since bun names their temp file in the shared working directory from the clock"
LINUX_STEP=$'"args": ["run", "-s", "build:bin:linux-x64"],\n      "plans": ["build"],\n      "lane": "code",\n      "phase": 2,'

plantswap "$R1" "build-bin-linux-x64 goes back to phase 1 of build, beside build-bin" "$GUARD" harness.config.json "$LINUX_STEP" "${LINUX_STEP/\"phase\": 2/\"phase\": 1}"
plantswap "$R1" "build-bin-linux-x64 also joins all, in phase 3 beside build-bin" "$GUARD" harness.config.json "$LINUX_STEP" $'"args": ["run", "-s", "build:bin:linux-x64"],\n      "plans": ["build", "all"],\n      "lane": "code",\n      "phase": 3,'
plantswap "$R1" "build-bin-linux-x64 also joins push, in phase 5 beside build-bin" "$GUARD" harness.config.json "$LINUX_STEP" $'"args": ["run", "-s", "build:bin:linux-x64"],\n      "plans": ["build", "push"],\n      "lane": "code",\n      "phase": 5,'
plantswap "$R1" "a step runs bun build --compile directly, not through npm, in phase 1 of build" "$GUARD" harness.config.json '"extraVerifySteps": [' '"extraVerifySteps": [
    { "name": "build-bin-direct", "command": "bun", "args": ["build", "--compile", "--target=bun-linux-x64", "packages/cli/src/main.ts", "--outfile", "dist/hancrafted-direct"], "plans": ["build"], "lane": "code", "phase": 1 },'
plant "$R1" "the build:bin:linux-x64 script is renamed and the step follows it, so only package.json says it compiles" "$GUARD" "$(node_edit package.json "p.scripts['make:linux']=p.scripts['build:bin:linux-x64']") && swap harness.config.json '\"build:bin:linux-x64\"],
      \"plans\": [\"build\"],
      \"lane\": \"code\",
      \"phase\": 2,' '\"make:linux\"],
      \"plans\": [\"build\"],
      \"lane\": \"code\",
      \"phase\": 1,'"
