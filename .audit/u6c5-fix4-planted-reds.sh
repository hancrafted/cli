#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c5-fix4-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
CMDTEST="$RUN $UPDATE/update-command.test.ts"
only() { printf '%s -t "%s"' "$CMDTEST" "$1"; }
FOLDERTEST="$RUN $UPDATE/skill-folder.test.ts"
INSTALLTEST="$RUN $UPDATE/skill-install.test.ts"
SHAPETEST="$RUN $UPDATE/manifest-shape.test.ts"
SELFTEST='scratch=$(mktemp -d) && git clone -q . "$scratch" && cp .audit/lib/plant.sh "$scratch/.audit/lib/plant.sh" && cd "$scratch" && git -c user.name=p -c user.email=p@p commit -qam plant --allow-empty && bash .audit/lib/plant-selftest.sh >/dev/null 2>&1; code=$?; rm -rf "$scratch"; exit $code'
FREEZECHECK='printf "\\n" >> .audit/u6c6-adr-summary.md; node scripts/freeze-init-fixture.ts current plant-probe 2>&1 | grep -q "commit or stash the tracked changes first"; code=$?; git checkout -q -- .audit/u6c6-adr-summary.md; rm -f packages/init/fixtures/inits/plant-probe.json; exit $code'
BRIEFING='npx archgate check 2>/dev/null | tail -1 | grep -q "\"briefingWarnings\":\[\]"'
PURE="$UPDATE/skill-folder.pure.ts"
INSTALL="$UPDATE/skill-install.pure.ts"
FOLDERS="$UPDATE/skill-folders.impure.ts"
PROPOSE="$UPDATE/propose.impure.ts"
RESHAPED="$UPDATE/reshaped.pure.ts"
ADRS=.archgate/adrs

W="W1 a folder is restored by the lock update writes and judged edited by the current one"
L="L2 the legacy hash sorts in the locale node gives the installer"
P="P3 a plant puts back the untracked files it or its check changed"
J="J4 a JSON root of another type or invalid JSON is conflict reshaped in every mode"
M="M5 the manifest shape pins the digest function"
F="F6 freeze builds from a clean HEAD"
A="A7 ARCH-007, ARCH-009, ARCH-010 and ARCH-011 stay true and briefed"

plantswap "$W" "the install restores by the current lock" "$(only 'real folder the user keeps at .claude/skills')" "$INSTALL" "(synced || written !== 'tracked')" "(synced || state !== 'tracked')"
plantswap "$W" "the written lock is the current text" "$(only 'real folder the user keeps at .claude/skills')" "$PROPOSE" "  return files.has(LOCK_FILE) ? files.get(LOCK_FILE) : lockText;" "  return files.size >= 0 ? lockText : undefined;"
plantswap "$W" "the written lock is read as version 2" "$(only 'real folder the user keeps at .claude/skills')" "$FOLDERS" "{ ...locked, version1: written.version1 }" "{ ...locked, version1: false }"
plantswap "$W" "every replaced entry counts as restored again" "$(only 'a CRLF file in a folder a bare --force does not restore')" "$INSTALL" "(synced || written !== 'tracked')" "(synced || written !== 'tracked' || skills.some((skill) => skill.name === name && REPLACING.has(skill.decision)))"

plantswap "$L" "the legacy hash sorts in root order" "$FOLDERTEST -t 'legacyFolderHash'" "$PURE" "left.localeCompare(right, collation.locale, order)" "left.localeCompare(right, 'und')"
plantswap "$L" "update reads no locale variable" "$(only 'Swedish')" "$PROPOSE" "collationOf(ports.machine.variables)" "collationOf({})"
plantswap "$L" "LANG wins over LC_ALL" "$FOLDERTEST -t 'collationOf'" "$PURE" "const LOCALE_VARIABLES = ['LC_ALL', 'LC_MESSAGES', 'LANG'];" "const LOCALE_VARIABLES = ['LANG', 'LC_ALL', 'LC_MESSAGES'];"
plantswap "$L" "Danish loses upper case first" "$FOLDERTEST" "$PURE" "UPPER_FIRST_LANGUAGES.has(language) ? 'upper' : 'false'" "UPPER_FIRST_LANGUAGES.size < 0 ? 'upper' : 'false'"

plantswap "$P" "plant.sh puts nothing back" "$SELFTEST" .audit/lib/plant.sh "  plant_revert
  plant_put_back_untracked" "  plant_revert"

plantswap "$J" "invalid JSON is not reshaped" "$(only 'conflict reshaped in every mode')" "$RESHAPED" "  if (parsed === 'invalid') return { path, pointer: '', value: '', wanted: 'json' };" "  if (parsed === 'invalid') return undefined;"
plantswap "$J" "a root of another type is not reshaped" "$(only 'conflict reshaped in every mode')" "$RESHAPED" "  if (!isObject(parsed.root)) return { path, pointer: '', value: JSON.stringify(parsed.root), wanted: 'object' };" "  if (!isObject(parsed.root)) return undefined;"
plantswap "$J" "skill entries are not checked" "$(only 'skills-lock.json that is not valid JSON')" "$RESHAPED" "locator.kind === 'json' || locator.kind === 'jsonItem' || locator.kind === 'skill';" "locator.kind === 'json' || locator.kind === 'jsonItem';"
plantswap "$J" "the refusal no longer says to edit it back first" "$(only 'allow-list turned into a string')" "$UPDATE/update-command.impure.ts" " Edit it back first; --keep=<path> holds every tool part of the whole file from then on." " Hold the file with --keep=<path>."

plantswap "$M" "the digester stops folding CRLF" "$SHAPETEST" "$UPDATE/digest.pure.ts" "hash.sha256(text.replaceAll('\\r\\n', '\\n'))" "hash.sha256(text)"
plantswap "$M" "the probe digests nothing" "$SHAPETEST" "$UPDATE/manifest-shape.pure.ts" "    digests: PROBE_LOCATORS.map((locator) => digest(canonical(locator, PROBE_TEXTS[locator.kind]))),
" ""

plantswap "$F" "freeze runs whatever dist holds" "$FREEZECHECK" scripts/freeze-init-fixture.ts "  if (changed.trim() !== '') {" "  if (changed.trim() === 'never') {"

plantswap "$A" "ARCH-010 Decision over the briefing cap" "$BRIEFING" "$ADRS/ARCH-010-update-installed-state.md" "4. A retired entry leaves the lock, and its folder and link are pruned." "4. A retired entry leaves the lock, and its folder and link are pruned. It is pruned whole, with its folder and its link, and the lock loses the entry, so a later install neither restores it nor reads it, and a user who wants it back installs it again by hand from its source and records it in the lock under a key of their own."
retired "$A" "ARCH-010 says a version 1 lock is an unmigrated conflict again" "no rule reads ARCH-010 (rules: false); the sentence is held by review and by the version 1 cases in update-command.test.ts, which test the code, not the text"
retired "$A" "ARCH-007 names the audit id T9 again" "HADR-001 §2 bars project-specific prose by review only; no archgate rule reads audit ids in ADR text"
retired "$A" "ARCH-009 drops the cost of --keep on a reshaped file" "ARCH-009 has rules: false; Consequences are read by review"
