#!/bin/sh
set -eu

rev=${1:-HEAD}
root=$(git rev-parse --show-toplevel)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

harness=packages/evals/evals/harness
git -C "$root" cat-file -e "$rev:$harness" 2>/dev/null || harness=packages/eval/evals/harness
git -C "$root" archive "$rev" "$harness" | tar -x -C "$work"
cd "$work/$harness"

find . -type f \( -name '*.ts' -o -name '*.mjs' \) ! -name '*.test.ts' ! -path './fixtures/*' | sort >"$work/source"
find . -type f -name '*.test.ts' ! -path './fixtures/*' | sort >"$work/tests"

builtin='^(import|export)[^;]*from .(node:[a-z_/]+|fs|path|os|child_process|crypto|url|http|net|stream|util|events|process|readline|zlib|assert|timers)(/[a-z]+)?.;?$'

lines=$(xargs cat <"$work/source" | wc -l | tr -d ' ')
importing=$(xargs grep -lE "$builtin" <"$work/source" | wc -l | tr -d ' ')
cases=$(xargs grep -hcE '^[[:space:]]*(it|test)(\.each\(.*\))?(\.skipIf\(.*\))?\(' <"$work/tests" | paste -sd+ - | bc)

echo "rev: $(git -C "$root" rev-parse --short "$rev")"
echo "source files: $(wc -l <"$work/source" | tr -d ' ')"
echo "source lines: $lines"
echo "source files importing builtins: $importing"
echo "test files: $(wc -l <"$work/tests" | tr -d ' ')"
echo "test cases: $cases"
echo "files importing builtins:"
xargs grep -lE "$builtin" <"$work/source" | sed 's#^\./#  #'
