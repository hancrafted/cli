#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6w-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

INIT="npx vitest run --project init packages/init/src/command/init-existing.test.ts"
DETECT="npx vitest run --project init packages/init/src/detect/detect.test.ts"
D=packages/init/src/detect
C=packages/init/src/command

R1="U6w an absolute core.hooksPath through a symbolic link to the root is compared by real path"
R2="U6w a relative core.hooksPath is resolved against the working tree root, not the folder init runs in"
R3="U6w the comment string is the last core.commentChar or core.commentString git reads"
R4="U6w a foreign core.hooksPath and a repo-local # that git reads last still conflict"

plantswap "$R1" "the hooks path is resolved without following symbolic links" "$INIT" "$D/detect.impure.ts" "realPath: realPathOf(ports.fs, inWorkingTree(workingTreeRoot, scoped.value)),"  "realPath: inWorkingTree(workingTreeRoot, scoped.value),"
plantswap "$R2" "a relative hooks path is resolved against the folder init runs in" "$INIT" "$D/detect.impure.ts" "(await git(ports, cwd, ['rev-parse', '--show-toplevel'])) ?? cwd" "cwd"
plantswap "$R2" "detect resolves against the folder init runs in" "$DETECT" "$D/detect.impure.ts" "(await git(ports, cwd, ['rev-parse', '--show-toplevel'])) ?? cwd" "cwd"
plantswap "$R3" "the conflict check ignores which local setting git reads last" "$INIT" "$C/comment-char.pure.ts" " || !effectiveComment(localSettings).startsWith('#')" ""
plantswap "$R3" "git's first comment setting wins instead of its last" "$INIT" "$D/facts.pure.ts" "settingsInReadOrder.at(-1)?.value" "settingsInReadOrder.at(0)?.value"
plantswap "$R3" "detect reads the first comment setting as the comment string" "$DETECT" "$D/facts.pure.ts" "settingsInReadOrder.at(-1)?.value" "settingsInReadOrder.at(0)?.value"
plantswap "$R4" "every hooks path counts as husky's own" "$INIT" "$C/hooks-path.pure.ts" "inProject(hooksPath) === HUSKY_HOOKS_PATH;" "true;"
plantswap "$R4" "the hooks path is compared by name below its folder only" "$INIT" "$C/hooks-path.pure.ts" "relative(realProjectRoot, realPath);" "relative(realProjectRoot, realPath).replace(/^(\.\.\/)+/, '');"
plantswap "$R4" "a local # comment string that git reads last passes" "$INIT" "$C/comment-char.pure.ts" "!effectiveComment(localSettings).startsWith('#')" "!effectiveComment(localSettings).startsWith('#!')"
