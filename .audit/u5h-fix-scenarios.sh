#!/usr/bin/env bash
AUDIT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$AUDIT_DIR/.." || exit 9
ROOT="$PWD"
BIN="$ROOT/dist/hancrafted"
CHECK="${CHECK:-$ROOT/scripts/adopter-eval.ts}"
SCRATCH="$(mktemp -d)"
REAL_CACHE="$(npm config get cache)"
REAL_NPM="$(realpath "$(command -v npm)")"
trap 'rm -rf "$SCRATCH"' EXIT

fail() { echo "SCENARIO FAIL: $*" >&2; [ -f "$SCRATCH/err" ] && tail -15 "$SCRATCH/err" >&2; exit 1; }
expect_exit() { [ "$1" -eq "$2" ] || fail "exit $1, expected $2"; }
expect_in() { grep -q -- "$2" "$SCRATCH/$1" || fail "$1 lacks: $2"; }
expect_not_in() { ! grep -q -- "$2" "$SCRATCH/$1" || fail "$1 holds: $2"; }
expect_no_stack() { expect_not_in err 'adopter-eval.ts:[0-9]'; expect_not_in err 'ModuleJob'; }

runcheck() { "$@" node "$CHECK" "${BINARY:-$BIN}" >"$SCRATCH/out" 2>"$SCRATCH/err"; }

gitconfig() {
  mkdir "$SCRATCH/home"
  printf '[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = /usr/bin/false\n[user]\n\tsigningkey = DEADBEEF\n' > "$SCRATCH/home/.gitconfig"
  runcheck env HOME="$SCRATCH/home" npm_config_cache="$REAL_CACHE"; expect_exit $? 0
  expect_in out 'ran eval in a fresh project'
}

hostile_path() {
  local global="$SCRATCH/global"
  mkdir "$global"
  ln -s "$(command -v node)" "$global/node"
  ln -s "$REAL_NPM" "$global/npm"
  printf '#!/bin/sh\nexit 0\n' > "$global/promptfoo"
  chmod +x "$global/promptfoo"
  runcheck env PATH="$global:/usr/bin:/bin" npm_config_cache="$REAL_CACHE"; expect_exit $? 0
  expect_not_in err 'No such file or directory'
  expect_in out 'ran eval in a fresh project'
}

cold_offline() {
  runcheck env npm_config_cache="$SCRATCH/cold" npm_config_registry=http://127.0.0.1:9 npm_config_fetch_retries=0; expect_exit $? 1
  expect_no_stack
  expect_in err 'warm npm cache'
  expect_in err 'npm ci --prefer-offline'
  expect_in out 'problem(s)'
  expect_not_in err 'eval without promptfoo'
}

cold_network() {
  runcheck env npm_config_cache="$SCRATCH/cold"; expect_exit $? 0
  expect_in out '--prefer-offline'
  expect_in out 'ran eval in a fresh project'
}

broken_binary() {
  printf '#!/bin/sh\necho boom-from-the-binary >&2\nexit 3\n' > "$SCRATCH/broken"
  chmod +x "$SCRATCH/broken"
  BINARY="$SCRATCH/broken" runcheck env npm_config_cache="$REAL_CACHE"; expect_exit $? 1
  expect_no_stack
  expect_in err 'boom-from-the-binary'
  expect_in out 'problem(s)'
}

silent_binary() {
  printf '#!/bin/sh\nexit 0\n' > "$SCRATCH/silent"
  chmod +x "$SCRATCH/silent"
  BINARY="$SCRATCH/silent" runcheck env npm_config_cache="$REAL_CACHE"; expect_exit $? 1
  expect_no_stack
  expect_in err 'ENOENT'
  expect_in out 'problem(s)'
}

interrupt() {
  local tmp="$SCRATCH/tmp" pid waited=0
  mkdir "$tmp"
  mkdir "$tmp/adopter-eval-stale"
  touch -t 202001010000 "$tmp/adopter-eval-stale"
  TMPDIR="$tmp" npm_config_cache="$REAL_CACHE" node "$CHECK" "$BIN" >"$SCRATCH/out" 2>"$SCRATCH/err" &
  pid=$!
  while [ "$(find "$tmp" -maxdepth 1 -name 'adopter-eval-*' ! -name adopter-eval-stale | wc -l)" -eq 0 ]; do
    sleep 0.2; waited=$((waited + 1)); [ "$waited" -lt 150 ] || fail "the check never made its folder"
  done
  sleep 2
  [ ! -e "$tmp/adopter-eval-stale" ] || fail "the stale folder survived the start of a run"
  kill -TERM "$pid"
  wait "$pid"; expect_exit $? 143
  [ -z "$(find "$tmp" -maxdepth 1 -name 'adopter-eval-*')" ] || fail "the run left $(ls "$tmp") after SIGTERM"
}

"$1"
