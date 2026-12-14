#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u6c1-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

revert() {
  git reset -q
  git checkout -q HEAD -- .
}

UPDATE=packages/init/src/update
RUN="npx vitest run --project init $UPDATE"
DECIDE=$UPDATE/decide.pure.ts
RECORD=$UPDATE/record.pure.ts
DIGEST=$UPDATE/digest.pure.ts
MANIFEST=$UPDATE/manifest.pure.ts
WRITER=$UPDATE/writer.pure.ts

R1="1 a user edit reads as the tool's own text"
R2="2 the manifest records only text the tool wrote"
R3="3 the manifest is byte-stable"
R7="7 CRLF is not an edit"
R9="9 a kept part is written only when named"
R10="10 an edited retired tool file is not deleted silently"
R12="12 a repo ahead of the binary is refused"
R13="13 the hash port is the real sha256"

plantswap "$R1" "a differing digest reads as ours" "$RUN/decide.test.ts" "$DECIDE" "base.digest === digest(current) ? 'ours' : 'theirs'" "base.digest === digest(current) ? 'ours' : 'ours'"
plantswap "$R2" "a refused conflict records the shipped text" "$RUN/record.test.ts" "$RECORD" "  return base;
}" "  return written;
}"
plantswap "$R2" "a retired conflict drops the record" "$RUN/record.test.ts" "$RECORD" "decision.do === 'conflict' ? base : undefined" "undefined"
plantswap "$R3" "the manifest keys are not sorted" "$RUN/manifest.test.ts" "$MANIFEST" "      .sort(byCodeUnit)
" ""
plantswap "$R3" "the manifest keys sort by locale" "$RUN/manifest.test.ts" "$MANIFEST" ".sort(byCodeUnit)" ".sort((left, right) => left.localeCompare(right))"
plantswap "$R7" "the digest does not fold CRLF" "$RUN/digest.test.ts" "$DIGEST" "text.replaceAll('\\r\\n', '\\n')" "text"
plantswap "$R7" "the decision table sees a CRLF file as an edit" "$RUN/decide.test.ts" "$DIGEST" "text.replaceAll('\\r\\n', '\\n')" "text"
plantswap "$R9" "a bare --force writes a kept part" "$RUN/decide.test.ts" "$DECIDE" "force === 'named' ? writing(current) : LEAVE" "force !== 'off' ? writing(current) : LEAVE"
plantswap "$R10" "a retired tool file the user edited is deleted without --force" "$RUN/decide.test.ts" "$DECIDE" "return decideTool(observed, DELETE);" "return DELETE;"
plantswap "$R12" "the downgrade guard never fires" "$RUN/writer.test.ts" "$WRITER" "compareVersions(parseVersion(writer), parseVersion(binary)) > 0;" "false;"
plantswap "$R12" "an equal version counts as ahead" "$RUN/writer.test.ts" "$WRITER" "compareVersions(parseVersion(writer), parseVersion(binary)) > 0;" "compareVersions(parseVersion(writer), parseVersion(binary)) >= 0;"
plantswap "$R13" "the adapter hashes a truncated text" "npx vitest run --project host packages/host/src/lib/node-hash.test.ts" "packages/host/src/lib/node-hash.impure.ts" ".update(text, 'utf8')" ".update(text.slice(0, 50), 'utf8')"

BLOCK=$UPDATE/block.pure.ts
EXTRACT=$UPDATE/extract.pure.ts
INJECT=$UPDATE/inject.pure.ts
POINTER=$UPDATE/json-pointer.pure.ts
LAYOUT=$UPDATE/text-layout.pure.ts
LOCATOR=$UPDATE/locator.pure.ts

R15="15 shipped text is compared in extract's canonical form"
R16="16 block markers match whole lines, once each, in order"
R17="17 inject can delete a file"
R18="18 an in-file edit keeps the file's layout"
R19="19 a file part masks the parts nested in it"
R20="20 a repo ahead is reported before the manifest is read"
R21="21 part keys are unambiguous"
R22="22 the manifest rejects fields it does not know"
R23="23 a JSON pointer reads own properties only"

plantswap "$R15" "decide digests the raw shipped text" "$RUN/second-run.test.ts" "$DECIDE" "digest(canonical(part.locator, shipped))" "digest(shipped)"
plantswap "$R15" "record digests the raw shipped text" "$RUN/second-run.test.ts" "$RECORD" "digest(canonical(locator, shipped.text))" "digest(shipped.text)"
plantswap "$R16" "a marker matches by prefix" "$RUN/extract-inject.test.ts" "$BLOCK" "if (line.trim() === wanted) found" "if (line.trim().startsWith(wanted)) found"
plantswap "$R16" "a duplicate block reads the first" "$RUN/extract-inject.test.ts" "$BLOCK" "if (found.length > 1) {" "if (false) {"
plantswap "$R16" "a begin with no end reads as missing" "$RUN/extract-inject.test.ts" "$BLOCK" "  if (opening === undefined || closing === undefined || closing.start < opening.end) {" "  if (opening === undefined || closing === undefined) return undefined;
  if (closing.start < opening.end) {"
plantswap "$R16" "an end above its begin is read" "$RUN/extract-inject.test.ts" "$BLOCK" " || closing.start < opening.end) {" ") {"
plantswap "$R17" "removing a file's only block leaves an empty file" "$RUN/extract-inject.test.ts" "$INJECT" "if (!before && !after) return undefined;" "if (!before && !after) return '';"
plantswap "$R17" "removing a file part writes an empty file" "$RUN/extract-inject.test.ts" "$INJECT" "if (locator.kind === 'file' || locator.kind === 'link') return text;" "if (locator.kind === 'file' || locator.kind === 'link') return text ?? '';"
plantswap "$R18" "a CRLF file is written with LF" "$RUN/extract-inject.test.ts" "$LAYOUT" "lineEnding === '\\n' ? body : body.replaceAll('\\n', lineEnding)" "body"
plantswap "$R18" "a byte order mark is not split off" "$RUN/extract-inject.test.ts" "$LAYOUT" "text.startsWith(BYTE_ORDER_MARK)" "false"
plantswap "$R18" "an unchanged JSON value is reprinted" "$RUN/extract-inject.test.ts" "$INJECT" "  if (JSON.stringify(before) === JSON.stringify(value)) return undefined;
" ""
plantswap "$R18" "JSON is reprinted at two spaces" "$RUN/extract-inject.test.ts" "$POINTER" "const indent = indentOf(body, document);" "const indent = '  ';"
plantswap "$R19" "a file part reads its nested parts" "$RUN/second-run.test.ts" "$EXTRACT" "if (locator.kind === 'file') return withoutNested(locator, fileText);" "if (locator.kind === 'file') return fileText;"
plantswap "$R20" "the manifest is read before its writer" "$RUN/manifest.test.ts" "$MANIFEST" "  refuseAhead(raw, binary);
" ""
plantswap "$R12" "build metadata makes a version unreadable" "$RUN/writer.test.ts" "$WRITER" "(?:\\+[0-9A-Za-z.-]+)?\$/;" "\$/;"
plantswap "$R21" "part key components are not escaped" "$RUN/locator.test.ts" "$LOCATOR" "text.replaceAll('%', '%25').replaceAll('#', '%23').replaceAll('=', '%3D')" "text"
plantswap "$R22" "a part entry takes unknown fields" "$RUN/manifest.test.ts" "$MANIFEST" "  rejectUnknown(raw, ['policy', 'digest', 'tree'], \`\${key}: \`);
" ""
plantswap "$R23" "a JSON pointer reads an inherited property" "$RUN/extract-inject.test.ts" "$POINTER" "!Object.hasOwn(at, segment)" "!(segment in at)"
