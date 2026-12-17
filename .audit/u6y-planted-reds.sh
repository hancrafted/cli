#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6y-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

INIT="npx vitest run --project init packages/init/src/command/init-existing.test.ts"
DETECT="npx vitest run --project init packages/init/src/detect/detect.test.ts"
FOLDER="npx vitest run --project init packages/init/src/integrations/husky-subfolder.test.ts"
HOOK="npx vitest run --project verify packages/verify/src/snapshot/hook-folder.test.ts"
SIGNALS="npx vitest run packages/eval/evals/skills/hancrafted-setup/signals.test.ts"
D=packages/init/src/detect
C=packages/init/src/command
H=packages/init/src/integrations/husky.pure.ts
V=packages/verify/src

R1="U6y init in a folder below the git root reads that folder from git's toplevel"
R2="U6y husky below the root gets prepare as cd up to the root and husky <folder>/.husky, one .. per level"
R3="U6y each hook block starts with a cd into the folder from the git toplevel, and the root writes none"
R4="U6y init below the root runs npm run prepare, not npx husky"
R5="U6y a root that runs husky 8 gets the root's reason from a subfolder"
R6="U6y a folder name the shell would change is refused, and the note names the folder's husky path"
R7="U6y verify --from-hook runs in the folder below the root and reads its config and changes there"

plantswap "$R1" "the folder is always the root" "$DETECT" "$D/detect.impure.ts" "const folder = relative(realPathOf(ports.fs, root), realPathOf(ports.fs, cwd)).split(sep).join('/');" "const folder = '';"
plantswap "$R1" "the folder is always the root (init writes the root pattern below the root)" "$INIT" "$D/detect.impure.ts" "const folder = relative(realPathOf(ports.fs, root), realPathOf(ports.fs, cwd)).split(sep).join('/');" "const folder = '';"
plantswap "$R2" "prepare stays husky below the root" "$FOLDER" "$H" "if (folder === '') return 'husky';" "return 'husky';"
plantswap "$R2" "prepare stays husky below the root (init command)" "$INIT" "$H" "if (folder === '') return 'husky';" "return 'husky';"
plantswap "$R2" "prepare goes up one folder however deep the package is" "$FOLDER" "$H" "folder.split('/').map(() => '..')" "['..']"
plantswap "$R3" "no hook block moves into the folder" "$FOLDER" "$H" "folder === '' ? '' : \`cd" "true ? '' : \`cd"
plantswap "$R3" "the move is relative to where the hook runs, so a second block fails" "$FOLDER" "$H" "\"\$(git rev-parse --show-toplevel)\"/" ""
plantswap "$R3" "the root gets a move too" "$FOLDER" "$H" "folder === '' ? '' : \`cd" "false ? '' : \`cd"
plantswap "$R4" "init below the root runs npx husky" "$INIT" "$H" ": { kind: 'runCommand', command: 'npm', args: ['run', 'prepare'] }" ": { kind: 'runCommand', command: 'npx', args: ['husky'] }"
plantswap "$R5" "the root's husky 8 folder is never told apart" "$DETECT" "$D/facts.pure.ts" "if (realPath === husky.rootHusky8Hooks)" "if (realPath === husky.folder)"
plantswap "$R5" "the root's husky 8 folder gets the unset advice again" "$INIT" "$D/facts.pure.ts" "if (realPath === husky.rootHusky8Hooks)" "if (realPath === husky.folder)"
plantswap "$R5" "the reason line drifts from the setup skill's signal" "$SIGNALS" "$C/hooks-path.pure.ts" "would point git at" "would write hooks at"
plantswap "$R6" "a folder name the shell would change passes" "$INIT" "$C/hooks-path.pure.ts" "!UNSAFE_FOLDER_CHARACTERS.test(folder)" "true"
plantswap "$R6" "the note names the root's husky path below the root" "$INIT" "$C/hooks-path.pure.ts" "once husky sets \${huskyFolder(folder)}/_ in this repository" "once husky sets .husky/_ in this repository"
plantswap "$R7" "the config is read from the root of the tree" "$HOOK" "$V/facts/config.impure.ts" "\`\${treeish}:./\${CONFIG_FILE}\`" "\`\${treeish}:\${CONFIG_FILE}\`"
plantswap "$R7" "the steps run at the root of the worktree" "$HOOK" "$V/snapshot/hook.impure.ts" "const folder = join(worktree, await folderInRepository(ports, cwd)) as AbsolutePath;" "const folder = worktree;"
plantswap "$R7" "a relative core.hooksPath is read from the folder" "$HOOK" "$V/facts/checkout-facts.impure.ts" "join(top === '' ? checkout : top, hooksPath)" "join(checkout, hooksPath)"
plantswap "$R7" "the pushed changes are read from the root" "$HOOK" "$V/facts/git-facts.impure.ts" "['diff', '--name-only', '--relative', base.stdout, commit]" "['diff', '--name-only', base.stdout, commit]"
plantswap "$R7" "the staged changes are read from the root" "$HOOK" "$V/snapshot/snapshot-git.impure.ts" "['diff', '--name-only', '--relative', range.base, range.tree]" "['diff', '--name-only', range.base, range.tree]"
