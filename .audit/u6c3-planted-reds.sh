#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c3-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

UPDATE=packages/init/src/update
COMMAND=$UPDATE/update-command.impure.ts
RUN="npx vitest run --project init"
CMDTEST="$RUN $UPDATE/update-command.test.ts"

R4="4 --check writes nothing"
R5="5 all or nothing"
R8="8 an edited seed is never written"
R9="9 the manifest and the tree converge"
R10="10 a dirty tree is refused"
R11="11 a failed or stopped update is put back"
R12="12 retired parts are deleted"
R13="13 keep and force name paths"
R14="14 the command line"
R15="15 the repo ahead of the binary"
R16="16 line endings are not edits"

plantswap "$R4" "--check applies the changes" "$CMDTEST" "$COMMAND" "  if (args.check) return changes > 0 || conflicts > 0 ? 1 : 0;" "  if (args.check) {
    if (changes > 0) await writeAll(proposal, session);
    return changes > 0 || conflicts > 0 ? 1 : 0;
  }"
plantswap "$R5" "the safe changes are applied beside a conflict" "$CMDTEST" "$COMMAND" "    session.io.err(REFUSED);
    return 1;" "    session.io.err(REFUSED);
    if (changes > 0) await writeAll(proposal, session);
    return 1;"
plantswap "$R8" "--force writes an edited seed" "$CMDTEST" "$UPDATE/decide.pure.ts" "  if (origin !== 'ours') return LEAVE;" "  if (origin !== 'ours') return force === 'off' ? LEAVE : REPLACE;"
plantswap "$R9" "the manifest keeps its old records" "$CMDTEST" "$UPDATE/next-manifest.pure.ts" "    else parts.set(part.key, recorded);" "    else if (!parts.has(part.key)) parts.set(part.key, recorded);"
plantswap "$R10" "a dirty tree is written to" "$CMDTEST" "$COMMAND" "  if (!tree.clean) throw new HarnessStop(DIRTY);" ""
plantswap "$R11" "no checkpoint is taken, so a stop restores nothing" "$CMDTEST" "$COMMAND" "  const restore = await checkpoint(ports, cwd, { tree, actions });" "  const restore = async (): Promise<void> => undefined;"
plantswap "$R11" "the interrupt is not read before the manifest" "$CMDTEST" "$UPDATE/write-edits.impure.ts" "  guarded(context);
" ""
plantswap "$R12" "retired parts are not built from the manifest" "$CMDTEST" "$COMMAND" "  return nestParts([...shipped, ...retiredParts(manifest, shipped)]);" "  return nestParts([...shipped]);"
plantswap "$R12" "emptied folders are left behind" "$CMDTEST" "$UPDATE/write-edits.impure.ts" "  pruneEmptyFolders(context.ports.fs, context.cwd, removed);" ""
plantswap "$R13" "--keep is ignored when deciding" "$CMDTEST" "$UPDATE/reconcile.pure.ts" "  return kept ? KEPT : manifest.parts[part.key];" "  return manifest.parts[part.key] ?? (kept ? KEPT : undefined);"
plantswap "$R13" "--force=<path> forces every path" "$CMDTEST" "$UPDATE/reconcile.pure.ts" "  return spec.kind === 'named' && spec.paths.includes(pathOf(part.locator)) ? 'named' : 'off';" "  return spec.kind === 'named' ? 'named' : 'off';"
plantswap "$R14" "--check takes --force" "$RUN $UPDATE/args.test.ts" "$UPDATE/args.pure.ts" "  if (check && (force.kind !== 'off' || keep.length > 0)) {" "  if (check && keep.length > 0) {"
plantswap "$R14" "an unknown integration is accepted" "$RUN $UPDATE/choices.test.ts" "$UPDATE/choices.pure.ts" "  const unknown = allowed === undefined ? [] : value.filter((item) => !allowed.includes(item as Id));" "  const unknown: string[] = [];"
plantswap "$R15" "a manifest from a newer writer is read" "$CMDTEST" "$UPDATE/manifest.pure.ts" "writerIsAhead(writer, binary)" "false"
plantswap "$R16" "CRLF is not folded before the digest" "$CMDTEST" "$UPDATE/digest.pure.ts" "text.replaceAll('\\r\\n', '\\n')" "text"
plantswap "$R5" "the conflict diff is not printed" "$CMDTEST" "$UPDATE/report.pure.ts" "'    +++ shipped', " ""
