#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c5-fix5-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

UPDATE=packages/init/src/update
RUN="npx vitest run --project init"
CMDTEST="$RUN $UPDATE/update-command.test.ts"
only() { printf '%s -t "%s"' "$CMDTEST" "$1"; }
DETECTTEST="$RUN packages/init/src/detect/detect.test.ts"
INITTEST="$RUN packages/init/src/command/init-safety.test.ts -t 'not an object'"
FOLDERTEST="$RUN $UPDATE/skill-folder.test.ts"
PARITY='node scripts/locale-parity.ts'
SELFTEST='scratch=$(mktemp -d) && git clone -q . "$scratch" && cp .audit/lib/plant.sh "$scratch/.audit/lib/plant.sh" && cd "$scratch" && git -c user.name=p -c user.email=p@p commit -qam plant --allow-empty && bash .audit/lib/plant-selftest.sh >/dev/null 2>&1; code=$?; rm -rf "$scratch"; exit $code'
FREEZECHECK='scratch=$(mktemp -d) && git clone -q . "$scratch" && cp scripts/freeze-init-fixture.ts "$scratch/scripts/freeze-init-fixture.ts" && cd "$scratch" && git -c user.name=p -c user.email=p@p commit -qam plant --allow-empty && echo stray > packages/init/assets/plant-stray.txt && node scripts/freeze-init-fixture.ts current plant-probe 2>&1 | grep -q "into the binary"; code=$?; rm -rf "$scratch"; exit $code'
PURE="$UPDATE/skill-folder.pure.ts"

N="N1 a JSON root of null is conflict reshaped in update and refused by init, never a crash"
P="P2 a plant puts back untracked files whatever their names, and files it turned into folders"
L="L3 the binary collates the legacy hash as node does, -u- keywords and yue included"
F="F4 freeze refuses files outside git under the asset roots"
A="A5 ARCH-009 and ARCH-010 say what update does"

plantswap "$N" "detect reads any parsed root as the package" "$(only 'null')" packages/init/src/detect/facts.pure.ts "return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};" "return parsed as Record<string, unknown>;"
plantswap "$N" "detect reads any parsed root as the package, seen by detect" "$DETECTTEST" packages/init/src/detect/facts.pure.ts "return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : {};" "return parsed as Record<string, unknown>;"
plantswap "$N" "init merges scripts into any parsed root" "$INITTEST" packages/init/src/apply/package-json.pure.ts "  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {" "  if (parsed === 'never') {"

plantswap "$P" "untracked names are read newline-separated" "$SELFTEST" .audit/lib/plant.sh "plant_git ls-files -z -o --exclude-standard -- . ':!.audit/*.tsv' | LC_ALL=C sort -z" "plant_git ls-files -o --exclude-standard -- . ':!.audit/*.tsv' | LC_ALL=C sort -z"
plantswap "$P" "the fingerprint reads quoted names" "$SELFTEST" .audit/lib/plant.sh "    plant_git ls-files -z -o --exclude-standard | while IFS= read -r -d '' file; do" "    git ls-files -o --exclude-standard | while IFS= read -r file; do"
plantswap "$P" "a folder the plant made stays at the path" "$SELFTEST" .audit/lib/plant.sh '    rm -rf -- "$file"' '    rm -f -- "$file"'
retired "$P" "plant_git drops core.quotePath=false" "every list plant.sh reads comes from git -z, which never quotes a name, so the setting changes no output plant.sh parses; it is kept as the reviewer asked, and no check can see it"

plantswap "$L" "collationOf drops the -u- keywords" "$FOLDERTEST -t 'collationOf'" "$PURE" "extension: UNICODE_EXTENSION.test(rest) ? rest.toLowerCase() : ''" "extension: ''"
plantswap "$L" "collationOf drops the -u- keywords, seen by the binary" "$PARITY" "$PURE" "extension: UNICODE_EXTENSION.test(rest) ? rest.toLowerCase() : ''" "extension: ''"
plantswap "$L" "yue is passed to ICU as yue" "$FOLDERTEST -t 'collationOf'" "$PURE" "language === 'yue' ? cantoneseAsChinese(subtags, extension)" "language === 'never' ? cantoneseAsChinese(subtags, extension)"
plantswap "$L" "yue is passed to ICU as yue, seen by the binary" "$PARITY" "$PURE" "language === 'yue' ? cantoneseAsChinese(subtags, extension)" "language === 'never' ? cantoneseAsChinese(subtags, extension)"
plantswap "$L" "the kf keyword is overridden by the language default" "$FOLDERTEST -t 'collationOf'" "$PURE" "CASE_FIRST_KEYWORD.exec(extension)?.[1]" "CASE_FIRST_KEYWORD.exec('')?.[1]"
plantswap "$L" "Simplified Cantonese sorts by stroke" "$PARITY" "$PURE" "const keyword = simplified ? '-co-pinyin' : '-co-stroke';" "const keyword = '-co-stroke';"

plantswap "$F" "freeze builds with a file outside git under the asset roots" "$FREEZECHECK" scripts/freeze-init-fixture.ts "  if (stray.trim() !== '') {" "  if (stray.trim() === 'never') {"

retired "$A" "ARCH-009 §2.2 says every part of an unparsable file is refused again" "ARCH-009 has rules: false; the 22 refused of 33 parts is held by the reshaped cases in update-command.test.ts and measured in the U6c decision row, the sentence by review"
retired "$A" "ARCH-010 drops the locale-parity step or the false-conflict risk" "ARCH-010 has rules: false; the step is held by the build plan in harness.config.json and the plants above, the sentence by review"
