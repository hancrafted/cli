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
