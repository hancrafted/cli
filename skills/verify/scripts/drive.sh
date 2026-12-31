#!/usr/bin/env bash
set -euo pipefail

REPOSITORY=$(cd "$(dirname "${BASH_SOURCE[0]}")/../../.." && pwd -P)
ENTRY_POINT=$REPOSITORY/packages/cli/src/main.ts
EVIDENCE_ROOT=$REPOSITORY/.scratch/verify
SCRATCH_PREFIX=${TMPDIR:-/tmp}
SCRATCH_PREFIX=${SCRATCH_PREFIX%/}/hancrafted-verify-
MARKER=.hancrafted-verify-run

die() { printf 'drive.sh: %s\n' "$*" >&2; exit 2; }

usage() {
  cat <<'EOF'
drive.sh doctor                          read-only: is this checkout worth driving?
drive.sh new [label]                     create a run; prints its id
drive.sh seed <id> <folder>              copy an acceptance case's input or a shared project into the project
drive.sh exec <id> -- <command...>       run a setup command in the project, isolated (no evidence)
drive.sh run <id> [--in <dir>] [--stdin <file>] -- <hancrafted args...>
                                         run hancrafted in the project and record evidence
drive.sh path <id> project|home|evidence print a folder of the run
drive.sh list                            every run, and whether its scratch still exists
drive.sh cleanup <id>                    delete the scratch of the run; the evidence stays
Set DRIVE_BINARY=<absolute path> to drive a compiled binary instead of the source.
EOF
}

node_supported() {
  local major
  major=$(node -p 'process.versions.node.split(".")[0]' 2>/dev/null) || return 1
  [[ $major == 24 || $major -ge 26 ]]
}

require_node() {
  node_supported || die "node $(node --version 2>/dev/null || echo missing) at $(command -v node || echo '-') is outside engines (>=24 <25 || >=26); put a Node from .nvmrc first on PATH"
}

run_folder() {
  local id=${1:-}
  [[ -n $id && $id != */* && $id != .* ]] || die "give a run id from 'drive.sh new'"
  [[ -d $EVIDENCE_ROOT/$id ]] || die "no run $id under $EVIDENCE_ROOT"
  RUN_ID=$id
  SCRATCH=$SCRATCH_PREFIX$id
  EVIDENCE=$EVIDENCE_ROOT/$id
  PROJECT=$SCRATCH/project
  HOME_FOLDER=$SCRATCH/home
}

require_scratch() {
  [[ -f $SCRATCH/$MARKER ]] || die "the scratch of run $RUN_ID is gone (cleaned up?); start a new run"
}

isolated() {
  local passed=() name
  for name in PATH TMPDIR TEMP TMP SHELL USER LOGNAME TERM LANG LC_ALL; do
    [[ -n ${!name:-} ]] && passed+=("$name=${!name}")
  done
  env -i "${passed[@]}" \
    HOME="$HOME_FOLDER" USERPROFILE="$HOME_FOLDER" \
    XDG_CONFIG_HOME="$HOME_FOLDER/.config" XDG_CACHE_HOME="$HOME_FOLDER/.cache" \
    HANCRAFTED_STATE_DIRECTORY="$HOME_FOLDER/state" \
    GIT_CONFIG_GLOBAL="$HOME_FOLDER/.gitconfig" GIT_CONFIG_NOSYSTEM=1 \
    "$@"
}

snapshot() {
  local folder=$1 list
  list=$(mktemp)
  (
    cd "$folder"
    find . \( -name .git -o -name node_modules -o -name _cacache -o -name "$MARKER" \) -prune -o -type f -print | LC_ALL=C sort > "$list"
    if [[ -s $list ]]; then
      git hash-object --no-filters --stdin-paths < "$list" | paste -d ' ' - "$list"
    fi
    find . \( -name .git -o -name node_modules -o -name _cacache \) -prune -o -type l -print | LC_ALL=C sort | while IFS= read -r link; do
      printf 'link:%s %s\n' "$(readlink "$link")" "$link"
    done
  )
  rm -f "$list"
}

git_state() {
  [[ -d $1/.git ]] || { echo 'no git repository'; return; }
  isolated git -C "$1" rev-parse --abbrev-ref HEAD 2>/dev/null | sed 's/^/branch: /' || true
  isolated git -C "$1" log --oneline -n 5 2>/dev/null | sed 's/^/commit: /' || true
  isolated git -C "$1" status --porcelain=v1 --untracked-files=all 2>/dev/null | sed 's/^/status: /' || true
  isolated git -C "$1" config --local --list 2>/dev/null | sed 's/^/config: /' || true
}

changes() {
  LC_ALL=C join -1 2 -2 2 -a 1 -a 2 -e '-' -o 0,1.1,2.1 \
    <(LC_ALL=C sort -k2 "$1") <(LC_ALL=C sort -k2 "$2") |
    awk '$2 == "-" { print "created  " $1; next }
         $3 == "-" { print "deleted  " $1; next }
         $2 != $3  { print "changed  " $1 }'
}

doctor() {
  local status=0 binary=${DRIVE_BINARY:-} source_version open=0 folder
  check() { if eval "$2" >/dev/null 2>&1; then echo "ok    $1"; else echo "FAIL  $1${3:+ — $3}"; status=1; fi; }
  echo "repository: $REPOSITORY ($(git -C "$REPOSITORY" rev-parse --abbrev-ref HEAD) @ $(git -C "$REPOSITORY" rev-parse --short HEAD))"
  echo "node:       $(command -v node || echo missing) $(node --version 2>/dev/null || true)"
  check 'checkout has the CLI entry point' "[[ -f '$ENTRY_POINT' ]]"
  check 'node satisfies engines (>=24 <25 || >=26)' node_supported 'put a Node from .nvmrc first on PATH'
  check 'node_modules installed' "[[ -d '$REPOSITORY/node_modules/yaml' ]]" 'run npm ci'
  check 'git on PATH' 'command -v git'
  source_version=$(sed -n "s/.*HANCRAFTED_VERSION = '\\([^']*\\)'.*/\\1/p" "$REPOSITORY/packages/cli/src/lib/version.pure.ts")
  echo "source version: $source_version"
  if node_supported; then
    check 'source CLI answers --version with the source version' "[[ \$(cd '$REPOSITORY' && node '$ENTRY_POINT' --version) == '$source_version' ]]"
  fi
  if [[ -n $binary ]]; then
    check "DRIVE_BINARY is an executable file ($binary)" "[[ -f '$binary' && -x '$binary' ]]"
    check 'DRIVE_BINARY answers --version with the source version' "[[ \$('$binary' --version) == '$source_version' ]]"
    check 'DRIVE_BINARY is newer than every source file' "[[ -z \$(find '$REPOSITORY/packages' -path '*/src/*' -newer '$binary' -print -quit) ]]" 'run npm run build:bin'
  fi
  for folder in "$SCRATCH_PREFIX"*; do [[ -f $folder/$MARKER ]] && open=$((open + 1)); done
  echo "runs with scratch left: $open (drive.sh list)"
  return $status
}

new_run() {
  local label=${1:-run} id
  [[ $label =~ ^[a-z0-9-]+$ ]] || die 'a label is lowercase letters, digits and hyphens'
  id=$(date +%Y%m%d-%H%M%S)-$label-$$
  mkdir -p "$EVIDENCE_ROOT/$id"
  run_folder "$id"
  mkdir -p "$PROJECT" "$HOME_FOLDER/state"
  printf '[gc]\n\tauto = 0\n[maintenance]\n\tauto = false\n[user]\n\tname = Verify\n\temail = verify@example.com\n[init]\n\tdefaultBranch = main\n' > "$HOME_FOLDER/.gitconfig"
  printf '%s\n' "$EVIDENCE" > "$SCRATCH/$MARKER"
  {
    echo "run: $id"
    echo "repository: $REPOSITORY @ $(git -C "$REPOSITORY" rev-parse --short HEAD) ($(git -C "$REPOSITORY" rev-parse --abbrev-ref HEAD))"
    echo "uncommitted files: $(git -C "$REPOSITORY" status --porcelain | wc -l | tr -d ' ')"
    echo "scratch: $SCRATCH"
    echo "node: $(node --version 2>/dev/null || echo missing)"
    echo "driven: ${DRIVE_BINARY:-source $ENTRY_POINT}"
    echo "started: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
  } > "$EVIDENCE/run.txt"
  echo "$id"
}

exec_in_run() {
  run_folder "${1:-}"; shift
  require_scratch
  [[ ${1:-} == -- ]] && shift
  [[ $# -gt 0 ]] || die 'exec needs a command after --'
  (cd "$PROJECT" && isolated "$@")
}

drive() {
  run_folder "${1:-}"; shift
  require_scratch
  local inside=. stdin=/dev/null
  while [[ $# -gt 0 && $1 != -- ]]; do
    case $1 in
      --in) inside=$2; shift 2 ;;
      --stdin) stdin=$(cd "$(dirname "$2")" && pwd -P)/$(basename "$2"); shift 2 ;;
      *) die "unknown option $1" ;;
    esac
  done
  [[ ${1:-} == -- ]] && shift
  [[ $# -gt 0 ]] || die 'run needs hancrafted arguments after --'
  local command=(node "$ENTRY_POINT")
  if [[ -n ${DRIVE_BINARY:-} ]]; then command=("$DRIVE_BINARY"); else require_node; fi

  local number slug step exit_code=0
  number=$(printf '%02d' $(( $(find "$EVIDENCE" -mindepth 1 -maxdepth 1 -type d | wc -l) + 1 )))
  slug=$(printf '%s-' "$@" | tr -c 'a-z0-9-' '-' | tr -s '-' | cut -c1-40 | sed 's/^-*//; s/-*$//')
  step=$EVIDENCE/$number-${slug:-step}
  mkdir -p "$step"

  { printf '%q ' "${command[@]}" "$@"; printf '\ncwd: %s\n' "$PROJECT/$inside"; } > "$step/command.txt"
  snapshot "$SCRATCH" > "$step/files-before.txt"
  git_state "$PROJECT" > "$step/git-before.txt"

  (cd "$PROJECT/$inside" && isolated "${command[@]}" "$@") < "$stdin" > "$step/stdout.txt" 2> "$step/stderr.txt" || exit_code=$?
  echo "$exit_code" > "$step/exit.txt"

  snapshot "$SCRATCH" > "$step/files-after.txt"
  git_state "$PROJECT" > "$step/git-after.txt"
  {
    changes "$step/files-before.txt" "$step/files-after.txt"
    diff "$step/git-before.txt" "$step/git-after.txt" | sed -n 's/^\([<>]\) /git      \1 /p'
  } > "$step/changes.txt"

  echo "exit $exit_code; $(wc -l < "$step/changes.txt" | tr -d ' ') change(s); stdout $(wc -l < "$step/stdout.txt" | tr -d ' ') line(s); stderr $(wc -l < "$step/stderr.txt" | tr -d ' ') line(s)"
  echo "evidence: $step"
  return "$exit_code"
}

read -r -d '' SEED_PROGRAM <<'EOF' || true
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, resolve, sep } from 'node:path';
import { parse } from 'yaml';
import { apply } from './tooling/acceptance/layers.ts';
const [project, given] = process.argv.slice(1);
const folder = resolve(given);
const yamlOf = (file) => (existsSync(file) ? parse(readFileSync(file, 'utf8')) ?? {} : {});
const suiteOf = (path) => {
  const at = path.lastIndexOf(`${sep}acceptance${sep}`);
  if (at < 0) throw new Error(`${path} is not inside an acceptance folder`);
  return path.slice(0, at + '/acceptance'.length);
};
const sharedProject = (suite, name) => {
  if (name === 'this repository') throw new Error('the project "this repository" is a copy of the checkout: use drive.sh exec <id> -- git clone --quiet <repository> . instead');
  const shared = join(suite, 'projects', name);
  if (!existsSync(shared)) throw new Error(`no shared project ${shared}`);
  return { ...yamlOf(join(shared, 'project.yaml')), folder: join(shared, 'files') };
};
if (existsSync(join(folder, 'case.yaml'))) {
  const testCase = yamlOf(join(folder, 'case.yaml'));
  if (testCase.git !== false && !existsSync(join(project, '.git')))
    spawnSync('git', ['init', '--quiet', '--initial-branch=main'], { cwd: project, stdio: 'inherit' });
  const { projects = [], ...layer } = testCase.input ?? {};
  for (const name of projects) apply(project, sharedProject(suiteOf(folder), name));
  apply(project, { ...layer, folder: join(folder, 'input') });
  console.log(`seeded case: ${testCase.title}`);
  console.log(`case runs:   ${testCase.run}${testCase.in ? ` (in ${testCase.in})` : ''}`);
  console.log(`case exits:  ${testCase.exit}`);
  if (testCase.env) console.log(`case env:    ${JSON.stringify(testCase.env)} (not applied by drive.sh)`);
  if (testCase.setup) console.log(`case setup:  ${testCase.setup} (NOT applied: it is code in ${suiteOf(folder)}/support/setups.ts; do its steps with drive.sh exec)`);
} else if (existsSync(join(folder, 'files')) || existsSync(join(folder, 'project.yaml'))) {
  apply(project, { ...yamlOf(join(folder, 'project.yaml')), folder: join(folder, 'files') });
  console.log(`seeded shared project: ${folder}`);
} else {
  throw new Error(`${folder} is neither a case (case.yaml) nor a shared project (files/, project.yaml)`);
}
EOF

seed() {
  run_folder "${1:-}"
  require_scratch
  local given=${2:-}
  [[ -n $given ]] || die 'seed needs a case folder or a shared project folder'
  require_node
  (cd "$REPOSITORY" && isolated node --input-type=module -e "$SEED_PROGRAM" "$PROJECT" "$given")
}

print_path() {
  run_folder "${1:-}"
  case ${2:-} in
    project) echo "$PROJECT" ;;
    home) echo "$HOME_FOLDER" ;;
    evidence) echo "$EVIDENCE" ;;
    *) die 'path takes project, home or evidence' ;;
  esac
}

list_runs() {
  local folder id
  for folder in "$EVIDENCE_ROOT"/*/; do
    [[ -d $folder ]] || continue
    id=$(basename "$folder")
    if [[ -f $SCRATCH_PREFIX$id/$MARKER ]]; then echo "$id  scratch present"; else echo "$id  evidence only"; fi
  done
}

cleanup() {
  run_folder "${1:-}"
  if [[ ! -e $SCRATCH ]]; then echo "nothing to clean for $RUN_ID; evidence: $EVIDENCE"; return; fi
  [[ -f $SCRATCH/$MARKER && $(cat "$SCRATCH/$MARKER") == "$EVIDENCE" ]] || die "$SCRATCH has no marker of this run; not deleting it"
  chmod -R u+w "$SCRATCH" 2>/dev/null || true
  rm -rf "$SCRATCH"
  echo "finished: $(date -u +%Y-%m-%dT%H:%M:%SZ)" >> "$EVIDENCE/run.txt"
  echo "removed $SCRATCH; evidence kept in $EVIDENCE"
}

case ${1:-help} in
  doctor) doctor ;;
  new) shift; new_run "$@" ;;
  exec) shift; exec_in_run "$@" ;;
  seed) shift; seed "$@" ;;
  run) shift; drive "$@" ;;
  path) shift; print_path "$@" ;;
  list) list_runs ;;
  cleanup) shift; cleanup "$@" ;;
  help | -h | --help) usage ;;
  *) usage >&2; exit 2 ;;
esac
