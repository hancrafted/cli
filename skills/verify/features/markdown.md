# Markdown checks

`hancrafted markdown` checks the markdown files of a project against one config, writes the index of each folder the config names, and tells an author what the config asks of a path before the file exists.

## Sub-features

- `md-check-pass` counts the governed files and exits 0 when none breaks a rule.
- `md-check-violation` names the file, the rule and the missing field, and exits 1.
- `md-check-each` runs once per subfolder that holds its own config.
- `md-index` writes `index.md` into every folder under `indexes:`, and `check` fails while an index is missing or stale.
- `md-query` answers what the config asks of a path that does not exist yet, and never exits 1.
- `md-config-rejected` refuses a config it cannot read, with exit 2 and a fault code.

## How to get to it (user POV)

- `hancrafted markdown check` or `hancrafted markdown` in the root of the project.
- `hancrafted markdown check <path> --root <dir> --config <file>`.
- `hancrafted markdown check --each <dir>`.
- `hancrafted markdown index`.
- `hancrafted markdown query <path>`.

## Driving it with drive.sh

Preconditions:

- A new run, `id=$($D new markdown)`.

- **Check passes.** Seed `$D seed "$id" packages/markdown/acceptance/projects/notes-rule`, then add a note: `$D exec "$id" -- sh -c 'mkdir -p docs && printf -- "---\ntype: note\n---\n# A\n" > docs/a.md'`. Run `$D run "$id" -- markdown check`. Exit 0, and `jq -c .result.summary stdout.txt` is `{"governedFiles":1,"invalidFiles":0,"totalViolations":0}`.
- **Check finds a violation.** Add `$D exec "$id" -- sh -c 'printf "# B\n" > docs/b.md'` and run `$D run "$id" -- markdown check`. Exit 1, `invalidFiles` is 1, and `.result.files[0]` names `docs/b.md`, rule `notes` and `FRONTMATTER__MISSING_REQUIRED_FIELD` for `type`. `changes.txt` is empty.
- **Each subfolder.** In a new run, seed `packages/markdown/acceptance/projects/good-and-bad-parts` and run `$D run "$id" -- markdown check --each parts`. Exit 1; stdout has `"command": "each"` and one entry in `runs` for `parts/bad` and one for `parts/good`, each with its own `exit`.
- **Index.** In a new run, seed `packages/markdown/acceptance/projects/indexed` and run `$D run "$id" -- markdown check`. Exit 1 with `invalidIndexes` 2. Run `$D run "$id" -- markdown index`. Exit 0, `.result.written` is `["docs/index.md","docs/sub/index.md"]`, and `changes.txt` lists exactly those two files as created. Run `markdown check` again: exit 0.
- **Query.** Run `$D run "$id" -- markdown query docs/new.md` in the `notes-rule` run. Exit 0 and a JSON answer for `docs/new.md`; `changes.txt` is empty.
- **Rejected config.** Write a rule without `intent`: `$D exec "$id" -- sh -c 'printf "frontmatter:\n  rules:\n    - ruleId: doc\n      folders: [docs/]\n" > markdown-harness.config.yaml'`. Run `$D run "$id" -- markdown check`. Exit 2 and `.result.error` is `CONFIG_REJECTED` with fault `CONFIG_MISSING_RULE_INTENT`.

## Gotchas

- Every rule needs an `intent`. A config written by hand without one is rejected with exit 2, which looks like a crash when you only read the exit code.
- `good-and-bad-parts` has no config at its root: a plain `markdown check` there is rejected. It is meant for `--each parts`.
- `notes-rule` ships only the config; the notes come from the input of each case or from `exec`.
- `--config` resolves from the current folder, never from `--root`. Use `$D run --in <dir>` to change the current folder.
- `index` is the only subcommand that writes. A `changes.txt` that is not empty after `check`, `query`, `audit` or `assess` is a bug.
