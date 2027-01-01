# hancrafted verification map

This folder is the maintained source for verifying what a user of the `hancrafted` CLI can do. Read this index before you drive the CLI, then use the matching feature file as the recipe.

## Baseline preconditions

- A Node that satisfies `engines` (24, or 26 and later) is first on PATH, and `skills/verify/scripts/drive.sh doctor` exits 0.
- Every recipe starts from a new run: `id=$(skills/verify/scripts/drive.sh new <feature>)`, with an empty `project/` and an isolated HOME.
- `D=skills/verify/scripts/drive.sh` in the recipes, called from the root of the checkout.
- Seed data comes from the Acceptance suites: `packages/<name>/acceptance/projects/<project>/` and the `input/` of a case, through `$D seed`.

## Driving conventions

- Run every `hancrafted` command through `$D run "$id" -- <arguments>`. Setup goes through `$D exec`, which records nothing.
- Arguments are literal: keep flags, paths and quotes as written.
- `markdown` answers in JSON on stdout. Assert with `jq` on the step's `stdout.txt`, not with a grep on its layout.
- A command that writes needs a git project that is clean when the recipe says so: commit setup with `$D exec "$id" -- sh -c 'git add -A && git commit -qm setup'`.
- Clean up with `$D cleanup "$id"`. The evidence in `.scratch/verify/<id>/` stays.

## Proof and skip reporting

- CLI proof is the step folder: `command.txt`, `stdout.txt`, `stderr.txt`, `exit.txt` and `changes.txt`.
- A write is proven by `changes.txt` and a second, read-only command, such as `update --check` after `update` or `adr sync --check` after `adr sync`.
- A command that must write nothing is proven by an empty `changes.txt`.
- Name the feature file and the entry point with every step you cite.
- Report a journey you could not run with the command you tried and the precondition that was missing. Never report it as verified through another entry point.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph that says what a user gets. Then come exactly four H2 sections, in this order:

1. `Sub-features`: short IDs, one line each.
2. `How to get to it (user POV)`: every command line a user types to reach it.
3. `Driving it with drive.sh`: `Preconditions:` first, then labelled bullets that pair a user action with an exact command and the observable result.
4. `Gotchas`: traps that waste or invalidate a run.

Keep implementation details out of the map: name commands, flags, files the user sees and the proof.

## Features

- [Markdown checks](./markdown.md) covers `check`, `check --each`, `index` and `query` on a docs folder.
- [Init](./init.md) covers `init --dry-run`, `init --integrations`, `init render` and the refusal on a project that already has files.
- [Update](./update.md) covers `update --check`, `update` after a config change and the refusal on a dirty tree.
- [ADR packs](./adr.md) covers `adr packs list`, `adr sync` and `adr sync --check`.
- [Verify plans](./verify-command.md) covers `verify <plan> --dry-run`, a passing plan and a failing check, with the suite's stand-in tools.

Not mapped yet:

- `slot`: `$D run "$id" -- slot` prints `slot pool: off` and reads its settings from `home/.config/hancrafted/config.json`. It needs a recipe for `slot init`.
- `eval`: it starts a real agent and promptfoo. Its live runs follow `evals/README.md`, not this map.
