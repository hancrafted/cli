#!/usr/bin/env bash
set -eu

[ $# -eq 2 ] && [ -f "$1" ] && [ -f "$2" ] || { echo "Usage: bash scripts/coverage.sh <template> <spec.md>" >&2; exit 2; }
template=$1
spec=$2

in_comment=0
visible=

strip_comments() {
  local rest=$1
  visible=
  while [ -n "$rest" ]; do
    if [ "$in_comment" = 1 ]; then
      case $rest in
        *'-->'*) rest=${rest#*-->}; in_comment=0 ;;
        *) rest= ;;
      esac
    else
      case $rest in
        *'<!--'*) visible=$visible${rest%%<!--*}; rest=${rest#*<!--}; in_comment=1 ;;
        *) visible=$visible$rest; rest= ;;
      esac
    fi
  done
}

heading_title() {
  local text=$1
  text=${text#"${text%%[!#]*}"}
  text=${text#"${text%%[![:space:]]*}"}
  text=${text%"${text##*[![:space:]]}"}
  printf '%s' "$text"
}

must_have_titles() {
  in_comment=0
  while IFS= read -r raw || [ -n "$raw" ]; do
    raw=${raw%$'\r'}
    case $raw in
      '#'*'<!-- Must-have'*)
        strip_comments "$raw"
        in_comment=0
        heading_title "$visible"
        printf '\n'
        ;;
      *) strip_comments "$raw" ;;
    esac
  done < "$template"
}

is_filled() {
  local wanted=$1 inside=0 filled=1
  in_comment=0
  while IFS= read -r raw || [ -n "$raw" ]; do
    raw=${raw%$'\r'}
    was_in_comment=$in_comment
    strip_comments "$raw"
    case $visible in
      '#'*)
        if [ "$was_in_comment" = 0 ]; then
          [ "$inside" = 1 ] && break
          [ "$(heading_title "$visible")" = "$wanted" ] && inside=1
          continue
        fi
        ;;
    esac
    if [ "$inside" = 1 ]; then
      case $visible in
        *[![:space:]]*) filled=0; break ;;
      esac
    fi
  done < "$spec"
  return $filled
}

status=0
while IFS= read -r title; do
  [ -n "$title" ] || continue
  if ! is_filled "$title"; then
    echo "$title"
    status=1
  fi
done < <(must_have_titles)
exit $status
