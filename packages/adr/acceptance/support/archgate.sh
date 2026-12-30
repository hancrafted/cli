#!/bin/sh
[ "$1" = check ] || exit 0
shift
base=main
output=console
changed=
while [ $# -gt 0 ]; do
  case "$1" in
    --base) base=$2; shift 2 ;;
    --output) output=$2; shift 2 ;;
    *) shift ;;
  esac
done
if git rev-parse --verify --quiet "$base^{commit}" >/dev/null; then
  changed=$(git diff --name-only "$base")
fi
judged=$(git ls-files -- '*.txt')
case "$changed" in
  '' | *.txt*) ;;
  *) judged= ;;
esac
broken=
for file in $judged; do
  if grep -q FORBIDDEN "$file"; then broken="$broken $file"; fi
done
if [ "$output" = json ]; then
  if [ -z "$broken" ]; then echo '{"pass":true}'; else echo '{"pass":false}'; fi
else
  echo "judged: $(echo $judged)"
  echo "violations:$broken"
fi
[ -z "$broken" ]
