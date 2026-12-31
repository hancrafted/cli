#!/bin/sh
# Judges each *.txt in Git: the word FORBIDDEN is a violation. When the branch changed no *.txt since the ref, it judges
# nothing. An argument that it does not know ends it with 64, because it could narrow what archgate judges.
refuse() {
  echo "the stand-in for archgate does not know: $1" >&2
  exit 64
}
[ "$1" = check ] || refuse "$1"
shift
base=main
output=console
changed=
while [ $# -gt 0 ]; do
  case "$1" in
    --base) base=$2; shift 2 ;;
    --output) output=$2; shift 2 ;;
    *) refuse "$1" ;;
  esac
done
case "$output" in
  console | json) ;;
  *) refuse "--output $output" ;;
esac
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
