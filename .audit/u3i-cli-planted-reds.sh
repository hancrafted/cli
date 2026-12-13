#!/usr/bin/env bash
cd "$(dirname "$0")/.." || exit 9
OUT=.audit/u3i-cli-planted-reds.tsv
[ -n "${APPEND:-}" ] || printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\n' > "$OUT"
revert() {
  git checkout -q -- packages scripts harness.config.json
  git clean -qfd packages >/dev/null
}
plant() {
  local rule="$1" what="$2" check="$3" doit="$4"
  [ -z "${ONLY_PLANT:-}" ] || [[ "$what" == *"$ONLY_PLANT"* ]] || return 0
  bash -c "$check" >/dev/null 2>&1; local clean=$?
  bash -c "$doit"
  local log; log=$(bash -c "$check" 2>&1); local planted=$?
  revert
  local v=RED; [ "$clean" -ne 0 ] && v=DIRTY-BASELINE; [ "$planted" -eq 0 ] && v=STAYED-GREEN
  local failed; failed=$(printf '%s' "$log" | grep -o 'FAIL in [a-z, -]*' | head -1)
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$rule" "$what" "$check" "$clean" "$planted" "$v${failed:+ ($failed)}" | tee -a "$OUT"
}
swap() {
  python3 -c '
import sys
path, old, new = sys.argv[1:4]
text = open(path).read()
if old not in text:
    sys.exit("plant target missing: " + old)
open(path, "w").write(text.replace(old, new, 1))
' "$1" "$2" "$3"
}
export -f swap
plantswap() { export PLANT_FILE="$4" PLANT_OLD="$5" PLANT_NEW="$6"; plant "$1" "$2" "$3" 'swap "$PLANT_FILE" "$PLANT_OLD" "$PLANT_NEW"'; }

C=packages/cli/src/lib
M=packages/markdown/src/packages/cli/lib
DISPATCH='npx vitest run --project cli src/lib/dispatch.test.ts'
VERSION='npx vitest run --project cli src/lib/version.test.ts'
UNREADABLE='npx vitest run --project markdown src/packages/cli/lib/run/unreadable-file.test.ts'
TERMINATION='npx vitest run --project markdown src/packages/cli/lib/run/termination.test.ts'
SMOKE='node packages/cli/src/main.ts verify build'

R1='U3i hancrafted --version, -V and version print the version and exit 0'
plantswap "$R1" 'version is no longer a routed token' "$DISPATCH" $C/dispatch.pure.ts "  if (VERSION_TOKENS.includes(name)) return { kind: 'version' };" ""
plantswap "$R1" '-V is no longer a version spelling' "$DISPATCH" $C/dispatch.pure.ts "['version', '--version', '-V']" "['version', '--version']"
plantswap "$R1" 'the version answer prefixes a v' "$VERSION" $C/execute.impure.ts 'io.out(`${HANCRAFTED_VERSION}\n`);' 'io.out(`v${HANCRAFTED_VERSION}\n`);'
plantswap "$R1" 'the version answer exits 2' "$VERSION" $C/execute.impure.ts "    io.out(\`\${HANCRAFTED_VERSION}\n\`);
    return 0;" "    io.out(\`\${HANCRAFTED_VERSION}\n\`);
    return 2;"

R2='U3i the root help lists the version command and flag'
plantswap "$R2" 'the commands list drops version' "$DISPATCH" $C/dispatch.pure.ts "const listed = [...commands, { name: 'version', summary: VERSION_SUMMARY }];" "const listed = [...commands];"
plantswap "$R2" 'the options list drops --version' "$VERSION" $C/dispatch.pure.ts "  { name: '-V, --version', summary: VERSION_SUMMARY }," ""

R3='U3i markdown names itself hancrafted markdown, never mh'
plantswap "$R3" 'the usage program name is mh again' "$VERSION" $M/argv/usage.pure.ts "export const PROGRAM = 'hancrafted markdown';" "export const PROGRAM = 'mh';"
plantswap "$R3" 'the usage refusal line says mh' "$TERMINATION" $M/argv/usage.pure.ts '${USAGE}\n${PROGRAM}: ${reason}' '${USAGE}\nmh: ${reason}'
plantswap "$R3" 'the unreadable-file refusal says mh' "$UNREADABLE" $M/run/unreadable-file.pure.ts '`${PROGRAM}: cannot read' '`mh: cannot read'
plantswap "$R3" 'the help body says mh check' "$VERSION" $M/argv/usage.pure.ts '\`${PROGRAM} check <path> [<path> ...]\`' '\`mh check <path> [<path> ...]\`'

R4='U3i binary-smoke covers --version and markdown --help'
plantswap "$R4" 'the built binary names mh (smoke fails on the rebuilt binary)' "$SMOKE" $M/argv/usage.pure.ts "export const PROGRAM = 'hancrafted markdown';" "export const PROGRAM = 'mh';"
plantswap "$R4" 'the smoke expects another usage lead' "$SMOKE" scripts/binary-smoke.ts "const MARKDOWN_USAGE_LEAD = 'usage: hancrafted markdown';" "const MARKDOWN_USAGE_LEAD = 'usage: mh';"
plantswap "$R4" 'the smoke expects another version shape' "$SMOKE" scripts/binary-smoke.ts "const SEMVER_LINE = /^\d+\.\d+\.\d+\n$/;" "const SEMVER_LINE = /^v\d+\.\d+\.\d+\n$/;"
plantswap "$R4" 'the built binary lacks the version command (smoke fails on the rebuilt binary)' "$SMOKE" $C/dispatch.pure.ts "['version', '--version', '-V']" "['--version', '-V']"
