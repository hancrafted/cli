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

plantswap "$R1" "the hooks path is resolved without following symbolic links" "$INIT" "$D/detect.impure.ts" "hooksTargetOf(real(inWorkingTree(workingTreeRoot, scoped.value)), husky)" "hooksTargetOf(inWorkingTree(workingTreeRoot, scoped.value), husky)"
plantswap "$R2" "a relative hooks path is resolved against the folder init runs in" "$INIT" "$D/detect.impure.ts" "(await git(ports, cwd, ['rev-parse', '--show-toplevel'])) ?? cwd" "cwd"
plantswap "$R2" "detect resolves against the folder init runs in" "$DETECT" "$D/detect.impure.ts" "(await git(ports, cwd, ['rev-parse', '--show-toplevel'])) ?? cwd" "cwd"
plantswap "$R3" "the conflict check ignores which local setting git reads last" "$INIT" "$C/comment-char.pure.ts" " || !effectiveComment(localSettings).startsWith('#')" ""
plantswap "$R3" "git's first comment setting wins instead of its last" "$INIT" "$D/facts.pure.ts" "settingsInReadOrder.at(-1)?.value" "settingsInReadOrder.at(0)?.value"
plantswap "$R3" "detect reads the first comment setting as the comment string" "$DETECT" "$D/facts.pure.ts" "settingsInReadOrder.at(-1)?.value" "settingsInReadOrder.at(0)?.value"
plantswap "$R4" "every hooks path counts as husky's own" "$INIT" "$C/hooks-path.pure.ts" "target.kind === 'husky';" "true;"
retired "$R4" "the hooks path is compared by name below its folder only" "U6w fix round: the name comparison below the folder is gone; detect compares real paths for equality, planted by the next line"
plantswap "$R4" "any hooks path that ends in .husky/_ counts as husky's own" "$INIT" "$D/facts.pure.ts" "if (realPath === husky.ownHooks)" "if (realPath.endsWith('/.husky/_'))"
plantswap "$R4" "a local # comment string that git reads last passes" "$INIT" "$C/comment-char.pure.ts" "!effectiveComment(localSettings).startsWith('#')" "!effectiveComment(localSettings).startsWith('#!')"

R5="U6w a linked .husky is judged by the real path of the folder it points to"
R6="U6w the root's husky folder from a subfolder gets its own reason, not the advice to unset it"
R7="U6w the comment settings are read through include.path, in the order git reads them"
R8="U6w core.hooksPath is read as a path, with ~ as the home folder"
SIGNALS="npx vitest run packages/eval/evals/skills/hancrafted-setup/signals.test.ts"

plantswap "$R5" "husky's own folder is not resolved through links" "$INIT" "$D/detect.impure.ts" "ownHooks: real(join(cwd, HUSKY_HOOKS_FOLDER))," "ownHooks: join(cwd, HUSKY_HOOKS_FOLDER),"
plantswap "$R5" "detect does not resolve husky's own folder through links" "$DETECT" "$D/detect.impure.ts" "ownHooks: real(join(cwd, HUSKY_HOOKS_FOLDER))," "ownHooks: join(cwd, HUSKY_HOOKS_FOLDER),"
plantswap "$R5" "the husky 8 folder is not resolved through links" "$INIT" "$D/detect.impure.ts" "husky8Hooks: real(join(cwd, HUSKY_8_HOOKS_FOLDER))," "husky8Hooks: join(cwd, HUSKY_8_HOOKS_FOLDER),"
plantswap "$R6" "the root's husky folder is never told apart" "$INIT" "$D/facts.pure.ts" "if (realPath === husky.rootHooks)" "if (realPath === husky.folder)"
plantswap "$R6" "detect never tells the root's husky folder apart" "$DETECT" "$D/facts.pure.ts" "if (realPath === husky.rootHooks)" "if (realPath === husky.folder)"
plantswap "$R6" "the root's husky reason says to unset core.hooksPath" "$INIT" "$C/hooks-path.pure.ts" "'    leave husky out with --integrations'," "'    run \`git config --local --unset core.hooksPath\`, or leave husky out with --integrations',"
plantswap "$R6" "the reason line drifts from the setup skill's signal" "$SIGNALS" "$C/hooks-path.pure.ts" "the husky folder of its root;" "the root's husky folder;"
plantswap "$R7" "the local comment settings skip include.path" "$INIT" "$D/detect.impure.ts" "['--local', '--includes']" "['--local']"
plantswap "$R7" "detect reads the local comment settings without include.path" "$DETECT" "$D/detect.impure.ts" "['--local', '--includes']" "['--local']"
plantswap "$R8" "the local core.hooksPath is read as a plain string" "$INIT" "$D/detect.impure.ts" "'--local', '--type=path', '--get'" "'--local', '--get'"
