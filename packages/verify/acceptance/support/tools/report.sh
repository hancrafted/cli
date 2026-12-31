record() {
  echo "$1" >> "$(git rev-parse --path-format=absolute --git-common-dir)/checks-that-ran.txt"
}

files_that_changed_since() {
  changed=$({ git diff --name-only "$1"; git ls-files --others --exclude-standard; } | sort -u | paste -s -d ' ' -)
  echo "${changed:-no file}"
}

fail_when_a_file_breaks() {
  broken=$(grep -rl --exclude-dir=node_modules --exclude-dir=.git "BREAKS $1" .) || return 0
  echo "$broken BREAKS $1"
  echo "$1 gave up" >&2
  exit 1
}
