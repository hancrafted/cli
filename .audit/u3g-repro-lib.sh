#!/usr/bin/env bash
BIN="${BIN:-$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)/dist/hancrafted}"
export npm_config_registry=http://127.0.0.1:9/ npm_config_fetch_retries=0 npm_config_audit=false npm_config_fund=false
export GIT_AUTHOR_NAME=t GIT_AUTHOR_EMAIL=t@example.com GIT_COMMITTER_NAME=t GIT_COMMITTER_EMAIL=t@example.com
snapshot() {
  (cd "$1" && find . -path ./.git -prune -o -print | LC_ALL=C sort | while read -r path; do
    if [ -L "$path" ]; then echo "link $path"; elif [ -f "$path" ]; then shasum "$path"; else echo "dir $path"; fi
  done
  [ -d .git ] && shasum .git/config && git status --porcelain --ignored --untracked-files=all)
}
