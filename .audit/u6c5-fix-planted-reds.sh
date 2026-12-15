#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c5-fix-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
CMDTEST="$RUN $UPDATE/update-command.test.ts"
only() { printf '%s -t "%s"' "$CMDTEST" "$1"; }
RECTEST="$RUN $UPDATE/init-records.test.ts"
FOLDERTEST="$RUN $UPDATE/skill-folder.test.ts"
INSTALLTEST="$RUN $UPDATE/skill-install.test.ts"
SELFTEST='scratch=$(mktemp -d) && git clone -q . "$scratch" && cp .audit/lib/plant.sh "$scratch/.audit/lib/plant.sh" && cd "$scratch" && git -c user.name=p -c user.email=p@p commit -qam plant --allow-empty && bash .audit/lib/plant-selftest.sh >/dev/null 2>&1; code=$?; rm -rf "$scratch"; exit $code'

F1="F1 an install never reverts an edited skill folder"
F1H="F1 the folder hash is the one skills@1.9.1 computes"
F1T="F1 the fake installer behaves like skills@1.9.1"
F2="F2 npm saves the shipped range whatever the user config"
F3="F3 nightly is not added back once the user deleted nightly.yml"
F4="F4 the labels are recorded only once gh created them"
F5="F5 a plant revert removes only the files the plant added"

plantswap "$F1" "a user-owned folder is not reached by the install" "$(only 'refuses a user-owned skill the install would put back')" "$UPDATE/skill-install.pure.ts" "  return [...states].filter(" "  return [...states].filter(([name]) => skills.some((skill) => skill.name === name)).filter("
plantswap "$F1" "a modified folder is never a conflict" "$(only 'refuses a curated skill the install would put back while it restores another')" "$UPDATE/skill-install.pure.ts" "  if (state !== 'modified') return [];" "  if (state !== 'modified' || synced !== undefined) return [];"
plantswap "$F1" "a pruned folder is not checked when no install is due" "$(only 'refuses a retired skill whose folder the user edited')" "$UPDATE/skill-install.pure.ts" "  const emptied = [...states].filter(([name]) => pruned.includes(name));" "  const emptied = [...states].filter(() => pruned.length < 0);"
plantswap "$F1" "a bare --force takes an edited folder" "$(only 'refuses it under a bare --force')" "$UPDATE/skill-install.pure.ts" "replacedBy !== 'migration' && force.kind === 'named' && force.paths.includes(path)" "replacedBy !== 'migration' && (force.kind === 'all' || (force.kind === 'named' && force.paths.includes(path)))"
plantswap "$F1" "--force=<folder> does not take the folder" "$(only 'takes an edited folder back under --force=<folder>')" "$UPDATE/skill-install.pure.ts" "replacedBy !== 'migration' && force.kind === 'named' && force.paths.includes(path)" "false"
plantswap "$F1" "a missing shipped folder does not make the install due" "$(only 'reinstalls a missing shipped skill folder')" "$UPDATE/skill-install.pure.ts" "(decision !== 'conflict' && inLock && states.get(name)?.state === 'missing')" "false"
plantswap "$F1" "the install runs with --force" "$(only 'rewrites a changed entry, reinstalls it without --force')" "$UPDATE/effects.impure.ts" "        { kind: 'runCommand', ...INSTALL_COMMAND }," "        { kind: 'runCommand', ...INSTALL_COMMAND, args: [...INSTALL_COMMAND.args, '--force'] },"
retired "$F1" "a node_modules entry the installer skips is reached" "node_modules entries are observed on purpose since U6c-5 fix 2 (runSync replaces their real folders); u6c5-fix2 plants N1 and N2 cover them"
plantswap "$F1" "an entry the lock lacks has no shipped hash, so its folder reads as modified" "$(only 'refuses a folder the user made at the name of a skill update now ships')" "$UPDATE/skill-install.pure.ts" "skills: new Map([...shipped, ...current].map(lockedOf))" "skills: new Map(current.map(lockedOf))"
plantswap "$F1" "the manifest records a skill tree again" "$(only 'records no tree for a skill in the manifest')" "$UPDATE/manifest.pure.ts" "      .map((key) => [key, ordered(manifest.parts[key as PartKey])])," "      .map((key) => [key, { ...ordered(manifest.parts[key as PartKey]), ...(key.startsWith('skill:') ? { tree: 'sha256:0' } : {}) }]),"
plantswap "$F1" "a folder without SKILL.md reads as present" "$FOLDERTEST" "$UPDATE/skill-folders.impure.ts" "  if (fs.kindOf(join(folder, 'SKILL.md') as AbsolutePath, true) === undefined) {" "  if (files === undefined) {"
plantswap "$F1H" "CRLF is never folded" "$FOLDERTEST" "$UPDATE/skill-folder.pure.ts" "  if (bytes.includes(0) || !hasCrlf(bytes)) return bytes;" "  return bytes;"
plantswap "$F1H" "CRLF is folded in a file holding a NUL byte" "$FOLDERTEST" "$UPDATE/skill-folder.pure.ts" "  if (bytes.includes(0) || !hasCrlf(bytes)) return bytes;" "  if (!hasCrlf(bytes)) return bytes;"
plantswap "$F1H" "the byte length is left out of the hash" "$FOLDERTEST" "$UPDATE/skill-folder.pure.ts" "[path, NUL, ENCODER.encode(String(body.length)), NUL, body]" "[path, NUL, body]"
plantswap "$F1H" "files are hashed in listing order" "$FOLDERTEST" "$UPDATE/skill-folder.pure.ts" "  const sorted = encoded.toSorted(([left], [right]) => compareBytes(left, right));" "  const sorted = encoded;"
plantswap "$F1H" "a binary file is hashed as decoded text" "$FOLDERTEST" "$UPDATE/skill-folder.pure.ts" "folded(bytes)] as const);" "folded(ENCODER.encode(new TextDecoder().decode(bytes)))] as const);"
plantswap "$F1H" "metadata.json is hashed" "$FOLDERTEST" "$UPDATE/skill-folders.impure.ts" "new Set(['metadata.json'])" "new Set<string>()"
plantswap "$F1H" ".git and __pycache__ are hashed" "$FOLDERTEST" "$UPDATE/skill-folders.impure.ts" "new Set(['.git', '__pycache__', '__pypackages__'])" "new Set<string>()"
plantswap "$F1H" "a link that leaves the folder is hashed" "$FOLDERTEST" "$UPDATE/skill-folders.impure.ts" "target !== undefined && inside(root, target) ?" "target !== undefined ?"
plantswap "$F1T" "the fake installer leaves a modified folder alone, as the old fake did" "$(only 'takes an edited folder back under --force=<folder>')" $UPDATE/fake-skills.impure.ts "tracked(installer, canonicalOf(installer, name), entry)) linkInstalled" "installer.fs.kindOf(canonicalOf(installer, name), true) !== undefined) linkInstalled"
plantswap "$F2" "npm runs without the save flags" "$(only 'npm config saves exact versions')" packages/init/src/apply/apply-commands.impure.ts "const SAVE_RANGES = ['--save-exact=false', '--save-prefix=~'];" "const SAVE_RANGES: string[] = [];"
plantswap "$F2" "the fake npm ignores the flags on the command" "$(only 'npm config saves exact versions')" packages/init/src/testing.ts "  const config = { ...userConfig, ...configLines(readText(fs, join(cwd, '.npmrc'))), ...flagsOf(args) };" "  const config = { ...configLines(readText(fs, join(cwd, '.npmrc'))), ...userConfig };"
plantswap "$F3" "nightly.yml need not exist for the migration" "$(only 'does not add nightly back when the user deleted')" "$UPDATE/setup.impure.ts" "  if (readText(ports.fs, at(cwd, NIGHTLY_FILE)) === undefined) return false;" ""
plantswap "$F4" "the labels are recorded as created when gh failed" "$(only 'tracker labels')" "$UPDATE/labels.pure.ts" "  wanted === undefined || created ? wanted : { pending: wanted };" "  wanted;"
plantswap "$F4" "a later update does not retry the labels" "$(only 'retries on a later update')" "$UPDATE/update-command.impure.ts" "  else if (proposal.labelsStatus === 'retry') await retryLabels(proposal, session);" ""
plantswap "$F4" "--check counts labels gh has not created as drift" "$(only 'warns under --check')" "$UPDATE/propose.impure.ts" "labelsDue: tracker.labelsStatus === 'due'" "labelsDue: tracker.labelsStatus !== 'settled'"
plantswap "$F4" "a failed retry writes the manifest" "$(only 'keeps retrying while gh fails and writes nothing')" "$UPDATE/write-all.impure.ts" "  if (text !== serializeManifest(proposal.manifest)) writeManifestFile(text, context);" "  writeManifestFile(text, context);"
plantswap "$F4" "--check does not warn about labels gh has not created" "$(only 'warns under --check')" "$UPDATE/update-command.impure.ts" "  if (check && proposal.labelsStatus === 'retry') io.out(\`\${LABELS_PENDING}\\n\`);" ""
plantswap "$F4" "init records the labels as created when gh failed" "$RECTEST" packages/init/src/command/init-command.impure.ts "{ labelsCreated: report.notices.length === 0 }" "{ labelsCreated: true }"
plantswap "$F4" "the manifest reader rejects pending labels" "$RUN $UPDATE/manifest.test.ts" "$UPDATE/manifest.pure.ts" "  if (!isRaw(raw.labels)) return digestField(raw, 'labels', 'labels');" "  return digestField(raw, 'labels', 'labels');"
plantswap "$F5" "the revert cleans every untracked file again" "$SELFTEST" .audit/lib/plant.sh "  plant_remove_added
}" "  git clean -qfd -- . ':!.audit/*.tsv' >/dev/null
}"
plantswap "$F5" "untracked files count as tree changes again" "$SELFTEST" .audit/lib/plant.sh "plant_tree_changes() { git status --porcelain --untracked-files=no -- . ':!.audit/*.tsv'; }" "plant_tree_changes() { git status --porcelain -- . ':!.audit/*.tsv'; }"
plantswap "$F5" "a file the plant added is left behind" "$SELFTEST" .audit/lib/plant.sh "    rm -f -- \"\$file\"" "    :"
