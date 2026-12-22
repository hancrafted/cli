#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
. "$AUDIT_DIR/lib/plant.sh"
PLANT_FORMAT=vitest
OUT=.audit/u7g-planted-reds.tsv
printf 'rule\tplant\tcheck\tclean_exit\tplanted_exit\tresult\tfailed\tfirst\tassertion\n' > "$OUT"

[ "$(uname -s)" = Darwin ] || { echo "the signature plants need macOS" >&2; exit 9; }
UNIT="npx vitest run scripts/sign-binary.test.ts"
RELEASE="npx vitest run packages/init/src/integrations/release-workflow.test.ts"
SMOKE="npm run -s build:bin >/dev/null 2>&1; node scripts/binary-smoke.ts"
BUILD="npm run -s build:bin >/dev/null 2>&1"
S=scripts/sign-binary.ts
W=.github/workflows/release.yml

R1="U7g build:bin leaves a valid signature on macOS"
plantswap "$R1" "build:bin no longer signs" "$SMOKE" package.json " && node scripts/sign-binary.ts dist/hancrafted" ""
plantswap "$R1" "the sign step does not replace the bad signature" "$UNIT" "$S" "['codesign', '--force', '--sign', '-', binary], " ""
plantswap "$R1" "build:bin goes on when the signature does not verify" "$UNIT" "$S" "if (result.status === 0) continue;" "continue;"
plantswap "$R1" "codesign cannot sign, and build:bin must fail" "$BUILD" "$S" "'--sign', '-'" "'--sign', 'no-such-identity'"
plantswap "$R1" "the sign script runs codesign on Linux" "$UNIT" "$S" "if (platform !== SIGNING_PLATFORM) return [];
  return [['codesign', '--force'" "return [['codesign', '--force'"

R3="U7g signing does not hide a build that wrote nothing"
plantswap "$R3" "signing gives an old binary a new time" "$UNIT" "$S" "utimesSync(binary, built.atime, built.mtime)" "void built.mtime"
plantswap "$R3" "signing fails on a missing binary, so verify cannot build again" "$UNIT" "$S" "if (built === undefined) return [];" "if (built === undefined) return [\"missing\"];"

R2="U7g the release job verifies the darwin asset before its sum"
plantswap "$R2" "the release job does not verify" "$RELEASE" "$W" "codesign --verify --strict dist/hancrafted-darwin-arm64" "true"
