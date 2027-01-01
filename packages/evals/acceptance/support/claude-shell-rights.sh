#!/bin/bash
export LC_ALL=C
option=
for argument in "$@"; do
  case "$argument" in
    --*=*) option=${argument%%=*} value=${argument#*=} ;;
    -*) option=$argument value= ;;
    *) value=$argument ;;
  esac
  case "$option" in --allow* | --permission* | --dangerous* | --yolo) ;; *) continue ;; esac
  if [ -z "$value" ]; then echo "$option"; else echo "$value" | tr , '\n' | sed "s|^|$option |"; fi
done | grep -Ev '^--allowedTools (Agent|Edit|Glob|Grep|Read|Skill|Task|Write)$' | sort -u > "$0.rights"
echo '{"type":"result","is_error":false,"result":"good morning"}'
