#!/usr/bin/env bash
# U3f: the three files at the root of packages/markdown/src join the markdown `cli` Package.
# Safe to rerun: a tree that has moved is left alone. Run from anywhere in the checkout; it stages the renames.
cd "$(git rev-parse --show-toplevel)" || exit 9
SRC=packages/markdown/src
PKG=$SRC/packages/cli
[ -f "$SRC/index.ts" ] || { echo "already moved"; exit 0; }

replace_counted() {
  python3 -c '
import sys
path, old, new, count = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
text = open(path).read()
if text.count(old) != count:
    sys.exit(f"{path}: expected {count} of {old!r}, found {text.count(old)}")
open(path, "w").write(text.replace(old, new))
' "$@"
}

git mv "$SRC/index.ts" "$PKG/index.ts"
git mv "$SRC/index.test.ts" "$PKG/tests/markdown-command.test.ts"
git mv "$SRC/conformance.test.ts" "$PKG/tests/conformance.test.ts"

replace_counted "$PKG/index.ts" "'./packages/cli/lib/" "'./lib/" 3
replace_counted "$PKG/tests/markdown-command.test.ts" "from './index.ts'" "from '../index.ts'" 1
replace_counted "$PKG/tests/markdown-command.test.ts" "'../fixtures/conformance/frontmatter'" "'../../../../fixtures/conformance/frontmatter'" 1
replace_counted "$PKG/tests/conformance.test.ts" "'../fixtures/conformance'" "'../../../../fixtures/conformance'" 1
replace_counted "$PKG/tests/conformance.test.ts" "new URL('./packages', import.meta.url)" "new URL('../..', import.meta.url)" 1

replace_counted packages/markdown/package.json '"./src/index.ts"' '"./src/packages/cli/index.ts"' 1
replace_counted harness.config.json '"adrExemptions": {
    "HMOD-001": ["packages/markdown/src/*.ts"]
  },' '"adrExemptions": {},' 1

npx oxfmt "$PKG/index.ts" "$PKG/tests/markdown-command.test.ts" "$PKG/tests/conformance.test.ts" harness.config.json packages/markdown/package.json >/dev/null
git add -A "$SRC" packages/markdown/package.json harness.config.json
git status --short
