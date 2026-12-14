#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c02-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

SRC=packages/init/src
UPDATE=$SRC/update
RUN="npx vitest run --project init"
SLOW="npx vitest run --config vitest.slow.config.ts --project init"
ARCHGATE=$SRC/integrations/archgate.pure.ts
REPORT=$SRC/render/report.pure.ts
PARTS=$UPDATE/parts.pure.ts
INITIAL=$UPDATE/initial.pure.ts
BUILD=$SRC/plan/build-plan.pure.ts

R1="1 the archgate plan carries the full desired set"
R2="2 a seed stays a seed"
R3="3 the report names kind and policy"
R4="4 init records every part it wrote"
R5="5 the grader kit is tool-owned"
R6="6 the seed config keeps the setup choices"
R7="7 union parts are not recorded"
R8="8 init writes the manifest"
R9="9 the guard points to update"
R10="10 init output is an oxfmt fixed point"

plantswap "$R1" "the rules links are left out of the plan" "$RUN $SRC/render/render.test.ts" "$ARCHGATE" "  ...desired.links.map((link): Action => ({ kind: 'symlink', path: link.path, target: link.target })),
" ""
plantswap "$R1" "the pack ADR files are left out of the plan" "$RUN $SRC/integrations/greenfield-run.test.ts" "$ARCHGATE" "  ...desired.files.map((file): Action => ({ kind: 'writeFile', path: file.path, contents: file.text, overwrite: true })),
" ""
plantswap "$R2" "a pack seed is written as tool-owned" "$RUN $SRC/render/render.test.ts" "$ARCHGATE" "contents: file.text, overwrite: false" "contents: file.text, overwrite: true"
plantswap "$R3" "a block is reported as a file" "$RUN $SRC/render/render.test.ts" "$REPORT" "owner: { kind: 'block', policy: 'tool' }" "owner: { kind: 'file', policy: 'tool' }"
plantswap "$R3" "a file a command writes is reported as tool-owned" "$RUN $SRC/render/render.test.ts" "$REPORT" "owner: { kind: 'file', policy: 'seed' }, command" "owner: { kind: 'file', policy: 'tool' }, command"
plantswap "$R4" "the first part is left out of the manifest" "$RUN $UPDATE/init-records.test.ts" "$INITIAL" "const recorded: [PartKey, Recorded][] = parts.flatMap(" "const recorded: [PartKey, Recorded][] = parts.slice(1).flatMap("
plantswap "$R4" "seeds are left out of the manifest" "$RUN $UPDATE/init-records.test.ts" "$INITIAL" "return entry === undefined ? [] : [[part.key, entry]];" "return entry === undefined || entry.policy === 'seed' ? [] : [[part.key, entry]];"
plantswap "$R4" "the config version part is not shipped" "$RUN $UPDATE/init-records.test.ts" "$PARTS" "[...actions.flatMap(partsOfAction), ...merged, versionPart]" "[...actions.flatMap(partsOfAction), ...merged]"
plantswap "$R4" "scripts are not recorded" "$RUN $UPDATE/init-records.test.ts" "$PARTS" "    if (action.kind === 'mergePackageJson') {" "    if (false as boolean) {"
plantswap "$R5" "a rewritten file is recorded as a seed" "$RUN $UPDATE/init-records.test.ts" "$PARTS" "action.overwrite ? 'tool' : 'seed'" "'seed'"
plantswap "$R6" "oxlintRules is not seeded" "$RUN $UPDATE/init-records.test.ts" "$BUILD" "    oxlintRules: answers.oxlint?.rules ?? ALL_CLEAN_CODE_RULES,
" ""
plantswap "$R6" "huskyHooks is seeded empty" "$RUN $UPDATE/init-records.test.ts" "$BUILD" "answers.husky?.hooks ?? DEFAULT_HOOKS" "[]"
plantswap "$R7" "appended lines are recorded as tool parts" "$RUN $UPDATE/init-records.test.ts" "$PARTS" "line }, 'union', line)" "line }, 'tool', line)"
plantswap "$R8" "init does not write the manifest" "$RUN $UPDATE/init-records.test.ts" "$SRC/command/init-command.impure.ts" "    writeManifest(actions, session);
" ""
plantswap "$R9" "the guard keeps the old message" "$RUN $SRC/detect/guard.test.ts" "$SRC/detect/guard.pure.ts" "run \`hancrafted update\`" "see the docs"
plantswap "$R10" "the manifest is printed at four spaces" "$SLOW $UPDATE/init-records.slow.test.ts" "$UPDATE/manifest.pure.ts" "null, 2)}\\n\`;
}" "null, 4)}\\n\`;
}"
plantswap "$R10" "the seed config is printed unformatted" "$SLOW $UPDATE/init-records.slow.test.ts" "$SRC/plan/build-plan.pure.ts" "return formatJson(config);" "return JSON.stringify(config);"
