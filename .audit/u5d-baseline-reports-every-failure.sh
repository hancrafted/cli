#!/bin/sh
set -u
audit=$(cd "$(dirname "$0")" && pwd)
root=$(cd "$audit/.." && pwd)
work=$(mktemp -d)
trap 'rm -rf "$work"' EXIT

cat >"$work/fail-first.sh" <<EOF
#!/bin/sh
if mkdir "$work/first" 2>/dev/null; then echo "planted failure" >&2; exit 3; fi
sleep 1
exec node "$root/packages/cli/src/main.ts" "\$@"
EOF
chmod +x "$work/fail-first.sh"

U5D_RUNS=2 sh "$root/scripts/fake-cli-baseline/fake-cli-baseline.sh" cli "$work/fail-first.sh" >"$work/out.log" 2>&1
code=$?
failures=0
if [ "$code" -eq 0 ]; then
  echo "FAIL: the baseline exited 0 although one of its runs failed"
  failures=1
fi
if ! grep -q '^run [12] of 2 failed (exit 3)$' "$work/out.log"; then
  echo "FAIL: the baseline did not report the failed run with its exit code"
  failures=1
fi
if ! grep -q '^SAME: ' "$work/out.log"; then
  echo "FAIL: the run that passed was not compared"
  failures=1
fi
if [ "$failures" -ne 0 ]; then
  cat "$work/out.log"
  exit 1
fi
echo "PASS: one failed run of two fails the baseline and is reported with its exit code"
