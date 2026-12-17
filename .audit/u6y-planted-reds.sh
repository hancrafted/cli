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

P=packages/init/src/update/prepare.pure.ts
PREPARE="npx vitest run --project init packages/init/src/update/husky-prepare-effect.test.ts"
RENDER="npx vitest run --project init packages/init/src/render/render.test.ts"
STAGED="npx vitest run --project verify packages/verify/src/facts/git-facts.test.ts"
PARITY="npm run -s build:bin >/dev/null 2>&1 && npm run -s parity:init >/dev/null 2>&1"
U=packages/init/src/update
R8="U6y update below the root plans and runs npm run prepare when it writes the folder pattern, and never at the root"
R9="U6y init render reports gitFolder (empty), allowlisted in parity-init as an intended difference"
R10="U6y manual verify commit reads the staged paths relative to its folder"
plantswap "$R8" "update never plans the prepare effect" "$PREPARE" "$U/effects.pure.ts" "(prepareDue(entries, hooksPath) ? [{ kind: 'prepare' } as const] : [])" "[]"
plantswap "$R8" "update plans the prepare effect at the root too" "$PREPARE" "$P" "if (shipped === undefined || !isFolderPrepare(shipped)) return undefined;" "if (shipped === undefined) return undefined;"
plantswap "$R8" "update runs npx husky in place of npm run prepare" "$PREPARE" "$U/effects.impure.ts" "{ kind: 'runCommand', command: 'npm', args: ['run', 'prepare'] }" "{ kind: 'runCommand', command: 'npx', args: ['husky'] }"
plantswap "$R9" "the render report drops gitFolder" "$RENDER" "packages/init/src/render/report.pure.ts" "const { existing, ...facts } = input.facts;" "const { existing, gitFolder: _gitFolder, ...facts } = input.facts;"
plantswap "$R9" "the render report keeps the folder it ran from" "$RENDER" "packages/init/src/render/render.impure.ts" "{ ...(await detect(ports, cwd)), gitFolder: '' }" "await detect(ports, cwd)"
plantswap "$R9" "the gitFolder difference is not allowlisted" "$PARITY" "scripts/parity-init.allowlist.json" "report facts[gitFolder]: added" "report facts[gitFolderX]: added"
plantswap "$R10" "the staged paths are read from the root" "$STAGED" "$V/facts/git-facts.impure.ts" "args: ['diff', '--cached', '--name-only', '--relative']" "args: ['diff', '--cached', '--name-only']"

SKIPPED="npx vitest run --project init packages/init/src/command/init-existing.test.ts"
RB=packages/init/src/apply/rollback.impure.ts
R11="U6y update plans npm run prepare from git state: the folder prepare script and a core.hooksPath that is not the folder's husky hooks"
R12="U6y update runs npm install before npm run prepare when husky arrives in the same update"
R13="U6y update says the hooks will not run when a kept prepare script cannot set the folder's hooks"
R14="U6y init --keep leaves npm run prepare off the skipped list when its effect ran"
R15="U6y a failed npm run prepare puts back the files, the manifest, core.hooksPath and .husky/_"
plantswap "$R11" "the effect ignores core.hooksPath" "$PREPARE" "$P" "if (prepare === undefined || hooksOf(hooksPath) !== 'unset') return false;" "if (prepare === undefined) return false;"
plantswap "$R11" "a deleted core.hooksPath is not planned on a folder prepare script already in place" "$PREPARE" "$P" "return prepare.written || (prepare.current !== undefined && isFolderPrepare(prepare.current));" "return prepare.written;"
plantswap "$R11" "a local core.hooksPath that is not husky's counts as unset" "$PREPARE" "$P" "return hooksPath.scope === 'inherited' ? 'unset' : 'owned';" "return 'unset';"
plantswap "$R12" "the prepare effect runs before the npm install" "$PREPARE" "$U/effects.pure.ts" "    ...(specs.length > 0 ? [{ kind: 'npm', specs } as const] : []),
    ...(prepareDue(entries, hooksPath) ? [{ kind: 'prepare' } as const] : []),
" "    ...(prepareDue(entries, hooksPath) ? [{ kind: 'prepare' } as const] : []),
    ...(specs.length > 0 ? [{ kind: 'npm', specs } as const] : []),
"
plantswap "$R13" "a kept old prepare script prints no note" "$PREPARE" "$P" "if (prepare?.current === undefined || hooksOf(hooksPath) !== 'unset' || prepareDue(entries, hooksPath)) return [];" "return [];"
plantswap "$R13" "the note prints with the hooks already set" "$PREPARE" "$P" "if (prepare?.current === undefined || hooksOf(hooksPath) !== 'unset' || prepareDue(entries, hooksPath)) return [];" "if (prepare?.current === undefined || prepareDue(entries, hooksPath)) return [];"
plantswap "$R14" "init --keep lists npm run prepare though its effect ran" "$SKIPPED" "$C/skipped-commands.pure.ts" "!(prepareRan && isPrepare(action))" "true"
plantswap "$R15" "the rollback leaves git's config as the failed prepare left it" "$PREPARE" "$RB" "    restoreConfig();
" ""
