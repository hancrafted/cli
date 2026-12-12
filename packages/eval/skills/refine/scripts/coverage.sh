#!/usr/bin/env bash
set -eu

[ $# -ge 2 ] && [ -f "$1" ] && [ -f "$2" ] || { echo "Usage: bash scripts/coverage.sh <template> <spec.md> [extra-section...]" >&2; exit 2; }
template=$1
spec=$2
shift 2
extras=("$@")
separator='|'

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

trim() {
  local text=$1
  text=${text#"${text%%[![:space:]]*}"}
  text=${text%"${text##*[![:space:]]}"}
  printf '%s' "$text"
}

is_content() {
  local text
  text=$(trim "$1")
  [ -n "$text" ] || return 1
  text=${text//[[:space:]]/}
  case $text in
    ???*)
      case $text in
        *[!-]*) ;;
        *) return 1 ;;
      esac
      case $text in
        *[!*]*) ;;
        *) return 1 ;;
      esac
      case $text in
        *[!_]*) ;;
        *) return 1 ;;
      esac
      ;;
  esac
  return 0
}

heading_title() {
  local text=$1
  text=${text#"${text%%[!#]*}"}
  trim "$text"
}

must_haves() {
  local current= pending=0 was_in_comment raw label rest
  in_comment=0
  while IFS= read -r raw || [ -n "$raw" ]; do
    raw=${raw%$'\r'}
    was_in_comment=$in_comment
    strip_comments "$raw"
    if [ "$was_in_comment" = 0 ]; then
      case $visible in
        '#'*) current=$(heading_title "$visible"); pending=1; continue ;;
      esac
    fi
    if [ "$pending" = 1 ] && [ -n "$(trim "$raw")" ]; then
      pending=0
      case $(trim "$raw") in
        '<!-- Must-have'*) echo "S$separator$current" ;;
      esac
    fi
    if [ "$was_in_comment" = 0 ]; then
      case $raw in
        '- **'*':**'*'<!-- Must-have'*)
          rest=${raw#- \*\*}
          label=${rest%%:\*\**}
          echo "I$separator$current$separator$label"
          ;;
      esac
    fi
  done < "$template"
}

section_is_filled() {
  local wanted=$1 inside=0 was_in_comment raw
  in_comment=0
  while IFS= read -r raw || [ -n "$raw" ]; do
    raw=${raw%$'\r'}
    was_in_comment=$in_comment
    strip_comments "$raw"
    if [ "$was_in_comment" = 0 ]; then
      case $visible in
        '#'*)
          [ "$inside" = 1 ] && return 1
          [ "$(heading_title "$visible")" = "$wanted" ] && inside=1
          continue
          ;;
      esac
    fi
    if [ "$inside" = 1 ]; then
      is_content "$visible" && return 0
    fi
  done < "$spec"
  return 1
}

item_is_filled() {
  local wanted=$1 label=$2 inside=0 found=0 was_in_comment raw rest
  in_comment=0
  while IFS= read -r raw || [ -n "$raw" ]; do
    raw=${raw%$'\r'}
    was_in_comment=$in_comment
    strip_comments "$raw"
    if [ "$was_in_comment" = 0 ]; then
      case $visible in
        '#'*)
          [ "$inside" = 1 ] && return 1
          [ "$(heading_title "$visible")" = "$wanted" ] && inside=1
          continue
          ;;
      esac
    fi
    [ "$inside" = 1 ] || continue
    if [ "$found" = 1 ]; then
      case $visible in
        [[:space:]]*[![:space:]]*) is_content "$visible" && return 0 ;;
      esac
      return 1
    fi
    case $visible in
      "- **$label:**"*)
        rest=${visible#"- **$label:**"}
        is_content "$rest" && return 0
        found=1
        ;;
    esac
  done < "$spec"
  return 1
}

status=0
while IFS= read -r entry; do
  kind=${entry%%"$separator"*}
  rest=${entry#*"$separator"}
  if [ "$kind" = S ]; then
    section_is_filled "$rest" && continue
    echo "$rest"
  else
    section=${rest%%"$separator"*}
    label=${rest#*"$separator"}
    item_is_filled "$section" "$label" && continue
    echo "$section > $label"
  fi
  status=1
done < <(must_haves)
for extra in ${extras[@]+"${extras[@]}"}; do
  section_is_filled "$extra" && continue
  echo "$extra"
  status=1
done
exit $status
