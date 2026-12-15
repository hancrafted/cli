#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c5-fix2-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
CMDTEST="$RUN $UPDATE/update-command.test.ts"
only() { printf '%s -t "%s"' "$CMDTEST" "$1"; }
FOLDERTEST="$RUN $UPDATE/skill-folder.test.ts"
INSTALLTEST="$RUN $UPDATE/skill-install.test.ts"
EOLTEST="$RUN packages/init/src/integrations/skills.test.ts -t 'leaves a folder no lock entry names'"
SELFTEST='scratch=$(mktemp -d) && git clone -q . "$scratch" && cp .audit/lib/plant.sh "$scratch/.audit/lib/plant.sh" && cd "$scratch" && git -c user.name=p -c user.email=p@p commit -qam plant --allow-empty && bash .audit/lib/plant-selftest.sh >/dev/null 2>&1; code=$?; rm -rf "$scratch"; exit $code'
INSTALL="$UPDATE/skill-install.pure.ts"
FOLDERS="$UPDATE/skill-folders.impure.ts"
FAKE="$UPDATE/fake-skills.impure.ts"

A="A1 a real .claude/skills folder the install would delete is a conflict"
K="K2 a kept removal of a curated skill starts no install"
M="M3 the refusal names --force=<folder> for a skill folder"
P="P4 a plant revert removes the files the plant staged"
S="S5 SKILL.md is present when it exists with links followed"
T="T6 the fake installer does what skills@1.9.1 does"
N="N a real folder of a node_modules entry the sync would replace is a conflict"
V="V a version 1 lock is one migration conflict"
E="E the CRLF pass touches only the folders of restored lock entries"
H="H the folder hash matches skills@1.9.1"

plantswap "$A" "a real .claude/skills folder is never a conflict" "$(only 'refuses it when the install restores that skill')" "$INSTALL" "    ...restored.filter(([, { agentCopy }]) => agentCopy).map(([name]) => agentConflict(name))," ""
plantswap "$A" "a tracked skill counts as restored" "$(only 'leaves it alone when the install does not restore that skill')" "$INSTALL" "(synced || replaced.has(name) || state !== 'tracked')" "(synced || replaced.has(name) || state !== 'missing')"
plantswap "$A" "a replaced entry does not count as restored" "$(only 'refuses it when a changed entry reinstalls that skill')" "$INSTALL" "(synced || replaced.has(name) || state !== 'tracked')" "(synced || state !== 'tracked')"
plantswap "$A" "a replaced entry that pins the same hash counts as restored" "$INSTALLTEST" "$INSTALL" "pinnedHash(part.shipped.text) !== pinnedHash(current)" "pinnedHash(part.shipped.text) !== undefined"
plantswap "$A" "a link at .claude/skills counts as a copy" "$FOLDERTEST" "$FOLDERS" "  return kind !== undefined && kind !== 'symlink';" "  return kind !== undefined;"
plantswap "$A" "update warns that a .claude/skills path does not ship" "$(only 'takes it under --force=<folder>')" "$UPDATE/propose.impure.ts" "[...names.map(folderPath), ...names.map(agentPath)]" "names.map(folderPath)"
plantswap "$K" "a missing folder is due whether or not its entry is in the lock" "$(only 'runs no install once the removal is kept')" "$INSTALL" "(decision !== 'conflict' && inLock && states.get(name)?.state === 'missing')" "(decision !== 'conflict' && states.get(name)?.state === 'missing')"
plantswap "$K" "an entry with no current text counts as in the lock" "$(only 'runs no install once the removal is kept')" "$INSTALL" "(current !== undefined && decision.do !== 'delete')" "decision.do !== 'delete'"
plantswap "$M" "the refusal names a bare --force for folders" "$(only 'refuses it under a bare --force')" "$UPDATE/update-command.impure.ts" "proposal.folders.length > 0 ? REFUSED_FOLDERS : REFUSED" "REFUSED"
plantswap "$P" "plant.sh records no staged addition" "$SELFTEST" .audit/lib/plant.sh "<(plant_untracked); plant_staged_new; }" "<(plant_untracked); }"
plantswap "$P" "plant.sh counts a rename's new name as untracked only" "$SELFTEST" .audit/lib/plant.sh "--relative --no-renames --diff-filter=A" "--relative --diff-filter=A"
plantswap "$S" "SKILL.md is judged by the hashed files" "$(only 'refuses a folder whose SKILL.md is a link out of it')" "$FOLDERS" "  if (fs.kindOf(join(folder, 'SKILL.md') as AbsolutePath, true) === undefined) {" "  if (!(files ?? []).some(([path]) => path === 'SKILL.md')) {"
plantswap "$S" "SKILL.md is looked at without following links" "$FOLDERTEST" "$FOLDERS" "  if (fs.kindOf(join(folder, 'SKILL.md') as AbsolutePath, true) === undefined) {" "  if (fs.kindOf(join(folder, 'SKILL.md') as AbsolutePath, false) === undefined) {"
plantswap "$S" "a folder without SKILL.md that holds files reads as missing" "$(only 'lost its SKILL.md')" "$FOLDERS" "files === undefined || files.length === 0 ? 'missing' : 'modified'" "'missing'"
plantswap "$T" "the fake restore leaves .claude/skills alone, as the old fake did" "$(only 'takes it under --force=<folder>')" "$FAKE" "  installer.fs.write(join(canonical, 'SKILL.md') as AbsolutePath, fakeSkillText(name, entry));
  createSymlink(installer, canonical, agentOf(installer, name));" "  installer.fs.write(join(canonical, 'SKILL.md') as AbsolutePath, fakeSkillText(name, entry));"
plantswap "$T" "the fake restores a tracked folder" "$(only 'leaves it alone when the install does not restore that skill')" "$FAKE" "if (!force && tracked(installer, canonicalOf(installer, name), entry)) linkInstalled" "if (force && tracked(installer, canonicalOf(installer, name), entry)) linkInstalled"
plantswap "$T" "the fake prunes a node_modules entry whose package is there" "$(only 'runs the install when the folder is a link into node_modules')" "$FAKE" "if (installer.fs.kindOf(source, true) === 'directory') {" "if (installer.fs.kindOf(source, true) === 'file') {"
plantswap "$N" "a synced link is judged by its hash" "$(only 'runs the install when the folder is a link into node_modules')" "$FOLDERS" "  if (locked.synced && fs.kindOf(folder, false) === 'symlink') return 'tracked';" ""
plantswap "$N" "node_modules entries are not observed" "$(only 'refuses an edited real folder the sync would replace')" "$INSTALL" "  const current = Object.entries(stored).map(([name, entry]) => ({ ...entry, name }));" "  const current = Object.entries(stored).map(([name, entry]) => ({ ...entry, name })).filter(({ sourceType }) => sourceType !== 'node_modules');"
plantswap "$V" "a version 1 lock is read as version 2" "$(only 'version 1')" "$INSTALL" "version1: lock.version === 1" "version1: false"
plantswap "$V" "--force=skills-lock.json takes the migration" "$INSTALLTEST" "$INSTALL" "  replacedBy !== 'migration' && force.kind === 'named'" "  force.kind === 'named'"
plantswap "$V" "every unmigrated folder is its own conflict" "$INSTALLTEST" "$INSTALL" "  if (state === 'unmigrated') return [{ path: LOCK_FILE, replacedBy: 'migration' }];" "  if (state === 'unmigrated') return [{ path: folderPath(name), replacedBy: 'migration' }];"
plantswap "$E" "the CRLF pass walks every folder below .agents/skills" "$EOLTEST" packages/init/src/apply/line-endings.impure.ts "  for (const name of restoredNames(fs, cwd)) {" "  for (const name of (fs.list(join(cwd, skillsFolder) as AbsolutePath) ?? []).map((entry) => entry.name)) {"
plantswap "$E" "a file that is not UTF-8 is decoded leniently" "$EOLTEST" packages/init/src/apply/line-endings.impure.ts "{ fatal: true, ignoreBOM: true }" "{ fatal: false, ignoreBOM: true }"
plantswap "$H" "a folder named metadata.json is hashed" "$FOLDERTEST -t 'skips a folder named metadata.json'" "$FOLDERS" "EXCLUDED_FILES.has(name) ? undefined : kindOf(context, path, listed)" "kindOf(context, path, listed)"
plantswap "$H" "a backslash in a file name is hashed as written" "$FOLDERTEST -t 'backslash'" "$UPDATE/skill-folder.pure.ts" "ENCODER.encode(path.split('\\\\').join('/'))" "ENCODER.encode(path)"
