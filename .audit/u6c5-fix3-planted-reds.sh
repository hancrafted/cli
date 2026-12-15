#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c5-fix3-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
CMDTEST="$RUN $UPDATE/update-command.test.ts"
only() { printf '%s -t "%s"' "$CMDTEST" "$1"; }
FOLDERTEST="$RUN $UPDATE/skill-folder.test.ts"
INSTALLTEST="$RUN $UPDATE/skill-install.test.ts"
EOLTEST="$RUN packages/init/src/apply/line-endings.test.ts"
MODETEST="npx vitest run --project host packages/host/src/lib/fs-mode.test.ts"
SELFTEST='scratch=$(mktemp -d) && git clone -q . "$scratch" && cp .audit/lib/plant.sh "$scratch/.audit/lib/plant.sh" && cd "$scratch" && git -c user.name=p -c user.email=p@p commit -qam plant --allow-empty && bash .audit/lib/plant-selftest.sh >/dev/null 2>&1; code=$?; rm -rf "$scratch"; exit $code'
DRIFTCHECK='d=$(mktemp -d) && mkdir -p "$d/.hancrafted" "$d/.agents/skills/ask-matt" && echo "{\"parts\":{}}" > "$d/.hancrafted/manifest.json" && echo "{\"devDependencies\":{}}" > "$d/package.json" && echo "{\"version\":2,\"skills\":{\"ask-matt\":{}}}" > "$d/skills-lock.json" && echo x > "$d/.agents/skills/ask-matt/SKILL.md" && node .audit/u6c5-dogfood-drift.mjs "$d" && grep -q older-ref "$d/skills-lock.json"'
PROOFCHECK='src=$(mktemp -d) && git -C "$src" init -q && git -C "$src" -c user.name=p -c user.email=p@p commit -q --allow-empty -m empty && DOGFOOD_SRC="$src" bash .audit/u6c5-dogfood-proof.sh "$(mktemp -d)" >/dev/null 2>&1; test $? -eq 1'
PURE="$UPDATE/skill-folder.pure.ts"
INSTALL="$UPDATE/skill-install.pure.ts"
FOLDERS="$UPDATE/skill-folders.impure.ts"
FAKE="$UPDATE/fake-skills.impure.ts"
EOL=packages/init/src/apply/line-endings.impure.ts

D="D1 a lock key lives in the folder sanitizeName(key) names"
P="P2 a plant revert keeps the untracked files that were there before"
R="R3 the dogfood drift step runs, and the proof stops when it fails"
E="E4 the CRLF pass walks only restored folders, skips unhashed paths and keeps the mode"
V="V5 a version 1 lock is read by the legacy hash"
L="L6 a .claude/skills link away from the skill folder is a conflict"

plantswap "$D" "the folder is the raw lock key" "$(only 'lock key is not its folder')" "$PURE" 'export const folderPath = (name: string): string => `${SKILLS_FOLDER}/${folderName(name)}`;' 'export const folderPath = (name: string): string => `${SKILLS_FOLDER}/${name}`;'
plantswap "$D" "the agent link is at the raw lock key" "$FOLDERTEST" "$PURE" 'export const agentPath = (name: string): string => `${AGENT_FOLDER}/${folderName(name)}`;' 'export const agentPath = (name: string): string => `${AGENT_FOLDER}/${name}`;'
plantswap "$D" "the folder keeps the case of the key" "$FOLDERTEST -t 'differs from its folder only in case'" "$PURE" "  name
    .toLowerCase()
    .replace" "  name
    .replace"
plantswap "$D" "the folder keeps a leading dot or hyphen" "$FOLDERTEST" "$PURE" "    .replace(/^[.-]+|[.-]+\$/g, '')
    .slice(0, 255)" "    .slice(0, 255)"
plantswap "$D" "the fake installs in the raw lock key" "$(only 'takes it under --force=<that folder>')" "$FAKE" "  join(cwd, CANONICAL_FOLDER, sanitizeName(name)) as AbsolutePath;" "  join(cwd, CANONICAL_FOLDER, name) as AbsolutePath;"
plantswap "$D" "a retired key prunes a folder a case variant still installs" "$INSTALLTEST" "$INSTALL" "  return deleted.filter((name) => !staying.has(folderPath(name)));" "  return deleted.filter((name) => staying.size >= 0 && name !== '');"

plantswap "$P" "plant.sh removes every staged addition again" "$SELFTEST" .audit/lib/plant.sh "  PLANT_ADDED=\$( { plant_untracked; plant_staged_new; } | LC_ALL=C sort -u | LC_ALL=C comm -23 - <(printf '%s\\n' \"\$untracked\"))" "  PLANT_ADDED=\$( { LC_ALL=C comm -13 <(printf '%s\\n' \"\$untracked\") <(plant_untracked); plant_staged_new; } | LC_ALL=C sort -u)"

plant "$R" "the drift step imports the private skillFiles again" "$DRIFTCHECK" "swap .audit/u6c5-dogfood-drift.mjs \"import { skillFolderHash } from '../packages/init/src/update/skill-folder.pure.ts';\" \"import { skillFolderHash } from '../packages/init/src/update/skill-folder.pure.ts';
import { skillFiles } from '../packages/init/src/update/skill-folders.impure.ts';\""
plantswap "$R" "the proof goes on after a failed drift step" "$PROOFCHECK" .audit/u6c5-dogfood-proof.sh "\"\$CLONE\" || { printf 'the drift step failed, so steps 6 to 9 would test nothing\\n'; exit 1; }" "\"\$CLONE\""

plantswap "$E" "the pass walks every lock entry" "$(only 'leaves a skill folder the install does not restore')" "$INSTALL" "    restored: restored.filter(([, { synced }]) => !synced).map(([name]) => name)," "    restored: [...states.keys()],"
plantswap "$E" "the pass walks .git and __pycache__" "$EOLTEST" "$EOL" "    if (kind === 'directory' && !EXCLUDED_FOLDERS.has(name)) normalizeBelow(fs, path);" "    if (kind === 'directory' && EXCLUDED_FOLDERS.size > 0) normalizeBelow(fs, path);"
plantswap "$E" "the pass rewrites metadata.json" "$EOLTEST" "$EOL" "    else if (kind === 'file' && !EXCLUDED_FILES.has(name)) convert(fs, path);" "    else if (kind === 'file' && EXCLUDED_FILES.size > 0) convert(fs, path);"
plantswap "$E" "init's pass walks the raw lock key" "$EOLTEST" "$EOL" "join(cwd, skillsFolder, folderName(name))" "join(cwd, skillsFolder, name)"
plantswap "$E" "node Fs.write drops the mode of the file it replaces" "$MODETEST" packages/host/src/lib/node-fs.impure.ts "      if (kept !== undefined) chmodSync(staging, kept);" ""
plantswap "$E" "memory Fs.write drops the mode of the file it replaces" "$MODETEST" packages/host/src/lib/memory-fs.impure.ts "  const kept = mode ?? (before?.kind === 'file' ? before.mode : undefined);" "  const kept = mode;"

plantswap "$V" "a version 1 folder always reads as tracked" "$(only 'version 1')" "$FOLDERS" "  return legacyFolderHash(files, sha256, collation) === hash ? 'tracked' : 'modified';" "  return 'tracked';"
plantswap "$V" "a version 1 lock is read as version 2" "$(only 'version 1')" "$INSTALL" "version1: lock.version === 1" "version1: false"
plantswap "$V" "the legacy hash sorts by bytes" "$FOLDERTEST -t 'legacy'" "$PURE" "left.localeCompare(right, collation.locale, order)" "(left < right ? -1 : 1)"
plantswap "$V" "the legacy hash walks node_modules" "$FOLDERTEST -t 'legacy'" "$FOLDERS" "new Set(['.git', 'node_modules'])" "new Set(['.git'])"
plantswap "$V" "the legacy hash skips what the new hash skips" "$FOLDERTEST -t 'legacy'" "$FOLDERS" "kind === 'directory' && !LEGACY_SKIPPED.has(name)" "kind === 'directory' && !LEGACY_SKIPPED.has(name) && !EXCLUDED_FOLDERS.has(name)"
plantswap "$V" "the fake reads a version 1 lock unmigrated" "$(only 'matches its legacy hash alone')" "$FAKE" "  if (lock.version === 2) return skills;" "  if (lock.version === 2 || lock.version === 1) return skills;"
plantswap "$V" "the fake records no hash for a folder it restores" "$(only 'migrates the lock and converges')" "$FAKE" "      return [name, { ...entry, computedHash: fakeSkillHash(name, entry, installer.hash) }];" "      return [name, entry];"

plantswap "$L" "a link anywhere at .claude/skills is ours" "$(only 'folder of their own')" "$FOLDERS" "  return real === undefined || real !== fs.realPath(canonical);" "  return real === undefined && real !== fs.realPath(canonical);"
plantswap "$L" "a dangling link at the skill folder is edited" "$FOLDERTEST" "$FOLDERS" "  if ((isAbsolute(target) ? target : join(dirname(agent), target)) === canonical) return false;" "  if ((isAbsolute(target) ? target : join(dirname(agent), target)) === agent) return false;"
plantswap "$L" "a real folder at .claude/skills is not edited" "$FOLDERTEST" "$FOLDERS" "  if (target === undefined) return true;" "  if (target === undefined) return false;"
