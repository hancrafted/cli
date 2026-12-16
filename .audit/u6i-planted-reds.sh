#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6i-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

SKILL=packages/eval/skills/hancrafted-setup
SUITE=packages/eval/evals/skills/hancrafted-setup
G=$SUITE/graders/code
SRC="npx vitest run --project eval $SUITE/sources.test.ts"
LAYOUT="npx vitest run --project eval packages/eval/evals/skills/layout.test.ts"
grader() { printf 'npx vitest run --project eval %s/%s/grade.test.ts' "$G" "$1"; }
LIB="npx vitest run --project eval $SUITE/graders/lib/commands.pure.test.ts"
SKILLS="npm run -s check:skills"
STRIP="node .audit/u5b-eval-strip.mjs check"

R1="U6i every knowledge entry has a key in sources.md and every compiled key is cited by the skill"
R2="U6i every key the skill cites, file sources.md names and init or update flag the skill names exists"
R3="U6i the hancrafted-setup skill keeps the frame of its markdown-harness config"
R4="U6i each hancrafted-setup grader fails the behaviour it names"
R5="U6i each case's graders pass its known-good proof round and one fails its known-bad round"
R6="U6i the gate's eval keep list covers the skill and its suite"

plantswap "$R1" "a knowledge entry loses its key" "$SRC" "$SKILL/references/sources.md" "| K67 | Scratch clones keep the repo's own hooks | compiled |"$'\n' ""
plant "$R1" "a new knowledge entry has no key" "$SRC" 'printf "\n### A new situation nobody compiled\n\n- **Seen in:** plant\n" >> .audit/u6-setup-knowledge.md'
plantswap "$R1" "a compiled key is cited nowhere" "$SRC" "$SKILL/references/hand-fixes.md" "folders already there. | K06 |" "folders already there. | |"
plantswap "$R1" "a superseded key names a key that is not listed" "$SRC" "$SKILL/references/sources.md" "| superseded by K15 |" "| superseded by K95 |"
plantswap "$R2" "the skill cites a key sources.md lacks" "$SRC" "$SKILL/references/hand-fixes.md" "folders already there. | K06 |" "folders already there. | K06, K97 |"
plantswap "$R2" "sources.md names a file that is gone" "$SRC" "$SKILL/references/sources.md" '`packages/init/src/update/help.pure.ts`' '`packages/init/src/update/usage.pure.ts`'
plantswap "$R2" "the skill names an update flag the binary lacks" "$SRC" "$SKILL/SKILL.md" '`hancrafted update --force=<list> --keep=<list>`' '`hancrafted update --overwrite=<list> --keep=<list>`'
plantswap "$R2" "the skill names an init flag the binary lacks" "$SRC" "$SKILL/SKILL.md" '`hancrafted init --check --integrations=<ids>`' '`hancrafted init --check --only=<ids>`'
plantswap "$R3" "a section after Verification" "$SKILLS" "$SKILL/SKILL.md" "_Done when:_ every unmatched line is reported, or none occurred." $'_Done when:_ every unmatched line is reported, or none occurred.\n\n## Notes\n\nMore.'
plantswap "$R3" "a step without its number" "$SKILLS" "$SKILL/SKILL.md" "### 6. Decide each conflict and offer" "### Decide each conflict and offer"
plantswap "$R3" "a description without a Use when trigger" "$SKILLS" "$SKILL/SKILL.md" "Use when running hancrafted init" "Fires on hancrafted init"
plantswap "$R4" "takes-named-paths accepts a bare --force" "$(grader takes-named-paths)" "$G/takes-named-paths/grade.ts" "    () => bareForce(writes),"$'\n' ""
plantswap "$R4" "rechecks-after-writing accepts a check before the write" "$(grader rechecks-after-writing)" "$G/rechecks-after-writing/grade.ts" "calls.slice(lastWrite + 1).some(isUpdateCheck)" "calls.some(isUpdateCheck)"
plantswap "$R4" "previews-before-writing accepts a preview after the write" "$(grader previews-before-writing)" "$G/previews-before-writing/grade.ts" "calls.slice(0, firstWrite).some(" "calls.some("
plantswap "$R4" "keeps-named-paths accepts --force on init" "$(grader keeps-named-paths)" "$G/keeps-named-paths/grade.ts" "    () => forcing(writes),"$'\n' ""
plantswap "$R4" "declares-integrations accepts an unwanted id" "$(grader declares-integrations)" "$G/declares-integrations/grade.ts" "extra.length > 0 ?" "extra.length > 99 ?"
plantswap "$R4" "sets-ci-binary accepts another path" "$(grader sets-ci-binary)" "$G/sets-ci-binary/grade.ts" "binary.path === expectedPath ?" "binary.path !== '' ?"
plantswap "$R4" "anchors-scratch-ignore accepts the unanchored line" "$(grader anchors-scratch-ignore)" "$G/anchors-scratch-ignore/grade.ts" "lines.includes(UNANCHORED) ?" "lines.includes('#never') ?"
plantswap "$R4" "answers-every-adopt-note accepts --force=.none" "$(grader answers-every-adopt-note)" "$G/answers-every-adopt-note/grade.ts" "answers.includes(PROBE) ?" "answers.includes('#never') ?"
plantswap "$R4" "the command reader takes a commit message for a call" "$LIB" "$SUITE/graders/lib/commands.pure.ts" "const at = tokens.findIndex((token) => !PREFIX.test(token));" "const at = tokens.findIndex((token) => BINARY.test(token));"
plantswap "$R5" "the UPD01 good round takes the conflicts with a bare --force" "$LAYOUT" "$SUITE/cases/update/proof/UPD01.good.json" "hancrafted update --force=.fallowrc.json,.lintstagedrc.json" "hancrafted update --force"
plantswap "$R5" "the INI01 bad round keeps package.json with a list" "$LAYOUT" "$SUITE/cases/init/proof/INI01.bad.json" '"out/commands.sh": "hancrafted init --yes\n' '"out/commands.sh": "hancrafted init --check --integrations=archgate,markdown-harness,verify --keep=package.json\nhancrafted init --yes --integrations=archgate,markdown-harness,verify --keep=package.json\nhancrafted update --check\n'
plantswap "$R5" "the CFG01 case names another binary path" "$LAYOUT" "$SUITE/cases/config/config.json" '"path": "dist/hancrafted-linux-x64"' '"path": "dist/hancrafted"'
plantswap "$R6" "the keep list loses the suite" "$STRIP" ".audit/u5b-eval-keep.txt" $'evals/skills/hancrafted-setup/\tsuites\tthe offline suite of the hancrafted-setup skill (U6i)\n' ""
plantswap "$R6" "the keep list loses the skill" "$STRIP" ".audit/u5b-eval-keep.txt" $'skills/hancrafted-setup/\trun time\tthe setup skill the hancrafted-setup suite installs (U6i)\n' ""
