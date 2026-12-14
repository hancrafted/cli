#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"


UPDATE=packages/init/src/update
COMMAND=$UPDATE/update-command.impure.ts
WRITEALL=$UPDATE/write-all.impure.ts
PROPOSE=$UPDATE/propose.impure.ts
RUN="npx vitest run --project init"
CMDTEST="$RUN $UPDATE/update-command.test.ts"
SUITE="$RUN $UPDATE"
ROLLBACK=packages/init/src/apply/rollback.impure.ts
CONTRACT="npx vitest run packages/host/src/lib/ports-contract.test.ts"

R1="1 a forced seed keeps the user's skills-lock entries"
R2="2 the put-back goes past a failure"
R3="3 links converge"
R4="4 union deletions are respected"
R7="7 a real signal puts the project back"
R8="8 retired blocks keep their comment style"
R9="9 the command line"
R10="10 check:docs keeps the learnings check"

retired "$R1" "skill parts are decided like tool parts" "U6c-5 decides skill parts, so the interim rule this plant removed (leave with current text) no longer exists; the skill rows of update-command.test.ts and u6c5-planted-reds.sh guard the replacement"
plantswap "$R1" "a left part that is absent is not removed again" "$SUITE" "$UPDATE/edits.pure.ts" "    .filter(({ decision }) => decision.do === 'leave')" "    .filter(({ decision, current }) => decision.do === 'leave' && current !== undefined)"
plantswap "$R1" "a file part's diff is masked again" "$CMDTEST" "$UPDATE/report.pure.ts" "  return [before ?? '', forcedFileText(entry, entries, before) ?? ''];" "  return [current ?? '', canonical(part.locator, part.shipped.text)];"
plantswap "$R2" "unchanged files are written back" "$CMDTEST" "$ROLLBACK" "    for (const prior of priors.filter((candidate) => !isRestored(ports, cwd, candidate))) {" "    for (const prior of priors) {"
plantswap "$R2" "the put-back stops at the first failed write" "$CMDTEST" "$ROLLBACK" "      attempt(() => putBack(ports, cwd, prior));" "      putBack(ports, cwd, prior);"
plantswap "$R2" "the git checkout is skipped" "$CMDTEST" "$ROLLBACK" "    if (changed.length > 0) await gitResult(ports, cwd, ['checkout', '--', ...changed]);
" ""
plantswap "$R2" "what is left over is not reported" "$CMDTEST" "$ROLLBACK" "    if (left.length > 0) throw" "    if (left.length < 0) throw"
plantswap "$R3" "a link is read through realPath" "$CMDTEST" "$UPDATE/observe.impure.ts" "kind === 'symlink' ? fs.readLink(link) : undefined" "kind === 'symlink' ? fs.realPath(link) : undefined"
plantswap "$R3" "a link checked out as a file is not a link" "$CMDTEST" "$UPDATE/observe.impure.ts" "  if (kind === 'file') return fileText(fs, cwd, path);
" ""
plantswap "$R3" "a forced link does not remove the file in its place" "$CMDTEST" "$UPDATE/write-edits.impure.ts" "    ...[...links.keys()].map((path): Action => ({ kind: 'remove', path })),
" ""
plantswap "$R3" "the memory fs reads no link target" "$CONTRACT" "packages/host/src/lib/memory-fs.impure.ts" "    readLink: (path) => linkTarget(entries, path)," "    readLink: () => undefined,"
plantswap "$R4" "a removed union entry is added back" "$SUITE" "$UPDATE/decide.pure.ts" "  return base === undefined || force === 'named' ? CREATE : LEAVE;" "  return CREATE;"
plantswap "$R4" "a bare --force adds removed entries back" "$SUITE" "$UPDATE/decide.pure.ts" "base === undefined || force === 'named'" "base === undefined || force !== 'off'"
plantswap "$R4" "union entries are not recorded" "$SUITE" "$UPDATE/record.pure.ts" "  if ('retired' in shipped) return recordRetired(decision, base);" "  if (policy === 'union') return undefined;
  if ('retired' in shipped) return recordRetired(decision, base);"
plantswap "$R4" "the bootstrap reads no union base" "$CMDTEST" "$UPDATE/bootstrap.impure.ts" "  for (const part of parts) {" "  for (const part of parts.filter(({ policy }) => policy !== 'union')) {"
plantswap "$R4" "kept removed is not printed" "$CMDTEST" "$UPDATE/report.pure.ts" "  return removed ? [\`kept removed \${part.key}\`] : retiredDependency(entry);" "  return removed ? [] : retiredDependency(entry);"
plantswap "$R4" "a retired union record is built as a tool part" "$SUITE" "$UPDATE/retired.pure.ts" "recorded.policy === 'kept' ? 'tool' : recorded.policy" "recorded.policy === 'seed' ? 'seed' : 'tool'"
plantswap "$R7" "update waits for no signal after the writes" "$CMDTEST" "$WRITEALL" "      await ports.clock.sleep(SIGNAL_LANDING_MILLISECONDS);
" ""
plantswap "$R7" "the handler is removed before the writes end" "$CMDTEST" "$WRITEALL" "      await writeThenEffects({ proposal, actions }, context, session);" "      stop();
      await writeThenEffects({ proposal, actions }, context, session);"
retired "$R8" "a retired block's style is guessed from its path" "the path guess is now the fallback for a record with no style (U6c fix 3b), so the plant removes the intended behavior; u6c5 plants R8 guard it"
plantswap "$R8" "a block record carries no style" "$SUITE" "$UPDATE/record.pure.ts" "locator.kind === 'block' ? { policy, digest, comment: locator.comment } : { policy, digest }" "{ policy, digest }"
retired "$R8" "a kept retired block is refused" "a block record with no style is no longer refused (U6c fix 3b); the kept case is covered by the retired.test.ts kept record test"
plantswap "$R8" "a removed block always leaves a blank line" "$SUITE" "$UPDATE/inject.pure.ts" "\${blank ? '\\n\\n' : '\\n'}" "\\n\\n"
plantswap "$R9" "a path both kept and forced is accepted" "$RUN $UPDATE/args.test.ts" "$UPDATE/args.pure.ts" "  if (both.length > 0) return usage(" "  if (both.length < 0) return usage("
plantswap "$R9" "an unshipped --force path is not warned" "$CMDTEST" "$PROPOSE" "  warnUnshipped(args, parts, session);
" ""
plantswap "$R10" "check:docs lacks the learnings check" "$CMDTEST" "packages/init/src/integrations/markdown-harness.pure.ts" "  if (has(input, 'skills')) runs.push(LEARNINGS_CHECK);
" ""
