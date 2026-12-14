#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c5-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
CMDTEST="$RUN $UPDATE/update-command.test.ts"
only() { printf '%s -t "%s"' "$CMDTEST" "$1"; }
RECTEST="$RUN $UPDATE/init-records.test.ts"
DEVTEST="$RUN $UPDATE/devdeps.test.ts"

R1="1 dev dependency specs"
R2="2 dev dependencies are installed by npm, once, after the files"
R3="3 skill trees and the skills install"
R4="4 retired skills and dev dependencies"
R5="5 the labels digest"
R6="6 init records trees, labels and dev dependencies"
R7="7 saved choices from before the nightly split"
R8="8 review fixes (3b to 3d)"

plantswap "$R1" "an exact spec is read as npm's pick, not as a tool range" "$DEVTEST" "$UPDATE/devdeps.pure.ts" "  if (EXACT.test(range)) return { name, version: \`~\${range}\`, owned: true };" "  if (EXACT.test(range)) return { name, version: range, owned: false };"
plantswap "$R1" "a loose spec is a tool part, so update replaces what the user picked" "$(only 'loose dev dependency')" "$UPDATE/devdeps.pure.ts" "  return { name, version: range === '' ? 'latest' : range, owned: false };" "  return { name, version: range === '' ? 'latest' : range, owned: true };"
plantswap "$R1" "the install spec drops the version" "$(only 'installs the shipped range of a tool dev dependency')" "$UPDATE/devdeps.pure.ts" "  return \`\${dependencyName(part)}@\${version}\`;" "  return dependencyName(part);"
plantswap "$R2" "a dev dependency change is injected into package.json instead of installed" "$(only 'runs npm after the files')" "$UPDATE/edits.pure.ts" " && !isDevDependency(candidate.part))" ")"
plantswap "$R2" "the manifest is written before the effects" "$(only 'runs npm after the files')" "$UPDATE/write-all.impure.ts" "  const ran = await runEffects(effectsToRun(proposal), { context, labels: proposal.labels });
  writeManifestFile(manifestAfter(proposal, ran), context);" "  writeManifestFile(serializeManifest(proposal.manifest), context);
  const ran = await runEffects(effectsToRun(proposal), { context, labels: proposal.labels });"
plantswap "$R2" "--check runs the effects" "$(only 'lists the effect under --check')" "$UPDATE/update-command.impure.ts" "  if (args.check) return drifted(counts) ? 1 : 0;" "  if (args.check) {
    if (counts.effects > 0) await writeAll(proposal, session);
    return drifted(counts) ? 1 : 0;
  }"
plantswap "$R2" "--check ignores a due effect" "$(only 'exits 1 under --check when only an effect is due')" "$UPDATE/update-command.impure.ts" "const drifted = ({ changes, effects, conflicts }: Counts): boolean => changes > 0 || effects > 0 || conflicts > 0;" "const drifted = ({ changes, conflicts }: Counts): boolean => changes > 0 || conflicts > 0;"
plantswap "$R2" "a failed effect leaves the files written" "$(only 'puts the project back and exits 3 when npm fails')" "$UPDATE/write-all.impure.ts" "      throw await undo(error, { signal: interruptedBy, command: 'update' }, restore);" "      throw error;"
plantswap "$R3" "the skills install runs even when every folder matches" "$(only 'leaves an edited skill folder alone when no install is due')" "$UPDATE/skill-install.pure.ts" "  const install = installDue(skills, states);" "  const install = true;"
retired "$R3" "a changed entry is reinstalled without --force" "U6c-5 fix F1: the install never passes --force (a changed entry carries a new computedHash, so the installer restores that folder alone); u6c5-fix plant 'the install runs with --force' guards the opposite"
plantswap "$R3" "a skill folder the user edited is reinstalled over" "$(only 'a skill folder the user edited, when an install is due')" "$UPDATE/skill-install.pure.ts" "    .filter((name) => states.get(name) === 'modified')" "    .filter(() => false)"
retired "$R3" "an edit of another skill is adopted when only a missing folder is reinstalled" "U6c-5 fix F1: no tree is recorded or adopted; that edit is now refused (update-command test 'refuses a curated skill the install would put back while it restores another')"
retired "$R3" "the installed tree of a skill is never recorded after the install" "U6c-5 fix F1: the manifest records no skill tree; the base is the lock entry's computedHash"
plantswap "$R3" "a missing skill folder does not trigger the install" "$(only 'reinstalls a missing shipped skill folder')" "$UPDATE/skill-install.pure.ts" "(decision !== 'conflict' && states.get(name) === 'missing')" "false"
plantswap "$R3" "--keep cannot name the skill lock" "$(only 'keeps the edited entry under --keep')" "$UPDATE/reconcile.pure.ts" "  const kept = part.policy === 'tool' && keep.includes(pathOf(part.locator));" "  const kept = part.policy === 'tool' && part.locator.kind !== 'skill' && keep.includes(pathOf(part.locator));"
plantswap "$R3" "the folder hash depends on the listing order" "$RUN $UPDATE/skill-folder.test.ts" "$UPDATE/skill-folder.pure.ts" "  const sorted = encoded.toSorted(([left], [right]) => compareBytes(left, right));" "  const sorted = encoded;"
retired "$R3" "the tree digest keeps CRLF" "the tree digest folds CRLF through the shared digester, so the second fold in treeDigest was dead and is deleted; tree.test.ts still asserts CRLF is not an edit"
plantswap "$R4" "a retired skill folder is not removed" "$(only 'removes a retired skill entry')" "$UPDATE/effects.impure.ts" "      for (const name of effect.names) prune(context, name);" "      for (const name of []) prune(context, name);"
plantswap "$R4" "a retired skill record is not rebuilt from the manifest" "$RUN $UPDATE/retired.test.ts" "$UPDATE/retired.pure.ts" "  if (kind === 'skill') return { kind, name: unescaped(place) };" ""
plantswap "$R4" "a retired dev dependency is uninstalled from package.json" "$(only 'reports a dev dependency the binary no longer ships')" "$UPDATE/reconcile.pure.ts" "  if (!isShipped(part) && isDevDependency(part)) return { part, decision: LEAVE, current, recorded: undefined };" ""
plantswap "$R4" "a retired dev dependency is not reported" "$(only 'reports a dev dependency the binary no longer ships')" "$UPDATE/report.pure.ts" "no longer shipped:" "no longer needed:"
plantswap "$R5" "the labels are ensured on every run" "$(only 'tracker labels')" "$UPDATE/labels.pure.ts" "  if (wanted === undefined || recorded === wanted) return 'settled';" "  if (wanted === undefined) return 'settled';"
plantswap "$R5" "a changed label set is never ensured" "$(only 'tracker labels')" "$UPDATE/propose.impure.ts" "labelsDue: tracker.labelsStatus === 'due'" "labelsDue: false"
plantswap "$R5" "the labels digest is not written to the manifest" "$(only 'tracker labels')" "$UPDATE/next-manifest.pure.ts" "...(labels === undefined ? {} : { labels }) };" "};"
plantswap "$R5" "the manifest reader rejects the labels field" "$RUN $UPDATE/manifest.test.ts" "$UPDATE/manifest.pure.ts" "['schema', 'writer', 'parts', 'labels']" "['schema', 'writer', 'parts']"
retired "$R6" "init does not record the skill trees" "U6c-5 fix F1: init records no skill tree; init-records asserts a skill record holds digest and policy only"
plantswap "$R6" "init does not record the labels digest" "$RECTEST" "$UPDATE/initial.pure.ts" "...(labels === undefined ? {} : { labels }) };" "};"
plantswap "$R6" "dev dependencies are not parts" "$RECTEST" "$UPDATE/parts.pure.ts" "...devDependencyParts(actions), " ""
plantswap "$R7" "the saved choices are not migrated" "$(only 'setup choices from before the nightly split')" "$UPDATE/migrate.pure.ts" "  if (!nightlyWritten) return { declared, lines: [] };" "  return { declared, lines: [] };"
plantswap "$R7" "nightly is added though the tool never wrote nightly.yml" "$(only 'setup choices from before the nightly split')" "$UPDATE/migrate.pure.ts" "  if (!nightlyWritten) return { declared, lines: [] };" ""
plantswap "$R7" "the migrated choice is not written back" "$(only 'setup choices from before the nightly split')" "$UPDATE/setup.impure.ts" "const rewrite = migration.lines.length > 0 ? [CHOICE_KEY] : [];" "const rewrite: PartKey[] = [];"
plantswap "$R7" "nightly goes at the end of the saved list" "$(only 'setup choices from before the nightly split')" "$UPDATE/migrate.pure.ts" "[...integrations.slice(0, at), 'nightly', ...integrations.slice(at)]" "[...integrations, 'nightly']"
plantswap "$R8" "a manifest with no union records reads none from the init commit" "$(only 'reads union lines from the init commit')" "$UPDATE/setup.impure.ts" "  if (Object.values(manifest.parts).some(isUnionRecord)) return manifest;" "  return manifest;"
plantswap "$R8" "a block record with no comment style takes html for every path" "$RUN $UPDATE/retired.test.ts" "$UPDATE/retired.pure.ts" "return path.endsWith('.md') ? 'html' : 'hash';" "return 'html';"
plantswap "$R8" "a stop that lands with a write failure drops the write cause" "$(only 'signal that lands with a write failure')" packages/init/src/command/failure.impure.ts "    const cause = error instanceof Stopped ? '' : \`; \${messageOf(error)}\`;" "    const cause = '';"
plantswap "$R4" "the agent link of a retired skill is left dangling" "$(only 'removes a retired skill entry')" "$UPDATE/effects.impure.ts" "  if (ports.fs.kindOf(link, false) === 'symlink') ports.fs.remove(link);" ""
