#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=plain
OUT=.audit/u6s-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"

HOOKS="npx vitest run --project init packages/init/src/integrations/husky-skipped.test.ts"
WARNS="npx vitest run --project verify packages/verify/src/facts/skipped-hooks.test.ts"
NOTES="npx vitest run --project init packages/init/src/update/skipped-hook-note.test.ts"
FORMAT="npx vitest run --project verify packages/verify/src/skipped-hook/skipped-hook.test.ts"
H=packages/init/src/integrations/husky.pure.ts
S=packages/verify/src/skipped-hook/skipped-hook.pure.ts
V=packages/verify/src

R1="U6s a hook that skips a missing tool leaves a marker, per hook, naming the tool and the command"
R2="U6s the marker lives under the git directory of the worktree, never in the working tree, and is not shared between worktrees"
R3="U6s a passing hook run with the tool present clears the marker, and a failing run keeps it"
R4="U6s the first skip wins, and head names the commit before every unchecked one: HEAD for pre-commit, the remote-tracking tip @{push} for pre-push (empty without an upstream)"
R5="U6s a marker that cannot be written or removed never fails the hook"
R6="U6s verify warns on stderr for every marker and keeps its exit code"
R7="U6s update and update --check note every marker and keep their exit codes"
R8="U6s one hook's run clears only its own marker"
R9="U6s the warning names the hook, the command, the time, the tool, the head and how to clear it"

plantswap "$R1" "the skip writes no marker" "$HOOKS" "$S" '`  if [ -n ${MARKER_VARIABLE} ] && [ ! -f ${MARKER_VARIABLE} ]; then`' '`  if false; then`'
plantswap "$R1" "the marker never names the tool" "$FORMAT" "$S" "tool: valueOf('tool')," "tool: UNKNOWN,"
plantswap "$R2" "the marker goes in the working tree" "$HOOKS" "$S" '--git-path ${gitPath} 2>/dev/null)"' '--show-toplevel 2>/dev/null)/${hook}"'
plantswap "$R2" "the marker goes in the common git directory, shared by every worktree" "$HOOKS" "$S" '--git-path ${gitPath} 2>/dev/null)"' '--git-common-dir 2>/dev/null)/${gitPath}"'
plantswap "$R3" "a passing run does not clear the marker" "$HOOKS" "$S" '|| rm -f ${MARKER_VARIABLE} 2>/dev/null || :`' '|| :`'
plantswap "$R3" "a failing run clears the marker" "$HOOKS" "$H" '${exitOnFailure(command)}\n${marker.onPass}' '${marker.onPass}\n${exitOnFailure(command)}'
plantswap "$R4" "a later skip overwrites the marker" "$HOOKS" "$S" '&& [ ! -f ${MARKER_VARIABLE} ]; then' '&& true; then'
plantswap "$R5" "a failing marker write aborts the hook under sh -e" "$HOOKS" "$S" '${MARKER_VARIABLE}; } 2>/dev/null || :`' '${MARKER_VARIABLE}; } 2>/dev/null`'
plantswap "$R5" "clearing a marker that cannot be removed fails a passing run" "$HOOKS" "$S" 'rm -f ${MARKER_VARIABLE} 2>/dev/null || :`' 'rm -f ${MARKER_VARIABLE}`'
plantswap "$R6" "verify prints no warning" "$WARNS" "$V/command/verify-command.impure.ts" "    await warnSkippedHooks(session);
" ""
plantswap "$R6" "verify reads the common git directory, so a worktree sees no marker" "$WARNS" "$V/facts/skipped-hooks.impure.ts" "'--git-path',
    SKIPPED_HOOKS_GIT_PATH," "'--git-common-dir',"
plantswap "$R6" "verify prints the warning on stdout" "$WARNS" "$V/command/verify-command.impure.ts" 'io.err(`warning: ${line}\n`)' 'io.out(`warning: ${line}\n`)'
plantswap "$R6" "a failing verify exits 0 once it has warned" "$WARNS" "$V/command/verify-command.impure.ts" "    await warnSkippedHooks(session);
    return await execute(request, session);" "    if ((await readSkippedHooks(session.ports, session.cwd)).length > 0) return 0;
    return await execute(request, session);"
plantswap "$R7" "update prints no note" "$NOTES" "packages/init/src/update/skipped-hooks.impure.ts" "if (line !== undefined) notes.push" "if (false) notes.push"
plantswap "$R7" "update --check counts the marker as drift" "$NOTES" "packages/init/src/update/propose.impure.ts" "|| based.lines.length > 0," "|| based.lines.length > 0 || hooks.notes.length > 0,"
plantswap "$R7" "update deletes the marker once it has noted it" "$NOTES" "packages/init/src/update/skipped-hooks.impure.ts" "    if (line !== undefined) notes.push" "    if (line !== undefined) ports.fs.remove(file);
    if (line !== undefined) notes.push"
plantswap "$R8" "a passing push clears the pre-commit marker too" "$HOOKS" "$S" '|| rm -f ${MARKER_VARIABLE} 2>/dev/null || :`' '|| rm -f "$(dirname ${MARKER_VARIABLE})"/* 2>/dev/null || :`'
plantswap "$R9" "the warning drops how to clear it" "$FORMAT" "$S" ', or delete ${path}`' '`'
plantswap "$R9" "the warning drops the commit range" "$FORMAT" "$S" "const range = head === undefined ? 'commits' : \`commits since \${head}\`;" "const range = 'commits';"

R10="U6s a marker that exists but cannot be read is reported by verify and by update, naming the hook and the path, and never dropped"
plantswap "$R4" "the pre-push marker records HEAD, the pushed tip, so head..HEAD is empty" "$HOOKS" "$S" "'pre-push': \"'@{push}'\" }" "'pre-push': 'HEAD' }"
plantswap "$R4" "the pre-push marker records HEAD, per the unit test of the shell" "$FORMAT" "$S" "'pre-push': \"'@{push}'\" }" "'pre-push': 'HEAD' }"
plantswap "$R10" "verify drops a marker it cannot read" "$WARNS" "$V/facts/skipped-hooks.impure.ts" "const line = skippedHookLine(hook, file, ports.fs.read(file));" "const read = ports.fs.read(file);
    const line = read.kind === 'text' ? skippedHookLine(hook, file, read) : undefined;"
plantswap "$R10" "update drops a marker it cannot read" "$NOTES" "packages/init/src/update/skipped-hooks.impure.ts" "const line = skippedHookLine(hook, file, ports.fs.read(file));" "const read = ports.fs.read(file);
    const line = read.kind === 'text' ? skippedHookLine(hook, file, read) : undefined;"
plantswap "$R10" "the wording of an unreadable marker is dropped" "$FORMAT" "$S" "if (read.kind === 'failed') {" "if (false) {"
