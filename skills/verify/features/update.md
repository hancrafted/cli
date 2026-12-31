# Update

`hancrafted update` brings a project that `init` set up to the plan of this binary and the setup choices in `harness.config.json`. It creates what a new choice adds, replaces what it still owns, refuses what the user edited, and with `--check` only reports.

## Sub-features

- `update-in-sync` says `update: already at <version>` and changes nothing.
- `update-check` lists the changes it would make and exits 1, writing nothing.
- `update-adds-integration` creates the parts of an integration added to `integrations` and records them in `.hancrafted/manifest.json`.
- `update-dirty-tree` refuses to write on a git tree with uncommitted changes.
- `update-conflict` shows a part the user edited with its diff and refuses it without `--force`.

## How to get to it (user POV)

- `hancrafted update --check`.
- `hancrafted update`.
- `hancrafted update --force[=<path>]` and `--keep=<path>`.
- `hancrafted update --adopt`.

## Driving it with drive.sh

Preconditions:

- A run where `init --integrations=markdown-harness` succeeded (see [Init](./init.md)) and the result is committed: `$D exec "$id" -- sh -c 'git add -A && git commit -qm harness'`.

- **In sync.** Run `$D run "$id" -- update --check`. Exit 0, stdout `update: already at <version>`, empty `changes.txt`.
- **Dirty tree.** Add `agent-docs` without committing: `$D exec "$id" -- node -e 'const f="harness.config.json",fs=require("fs");const c=JSON.parse(fs.readFileSync(f));c.integrations.push("agent-docs");fs.writeFileSync(f,JSON.stringify(c,null,2)+"\n")'`. Run `$D run "$id" -- update`. Exit 1, the plan is printed, `stderr.txt` holds one line about the tree, and `changes.txt` is empty.
- **Check after a config change.** Commit: `$D exec "$id" -- git commit -qam "add agent-docs"`. Run `$D run "$id" -- update --check`. Exit 1, stdout lists `create file:docs/agents/…`, `create block:AGENTS.md#`, `create file:CLAUDE.md`, `effect labels ensure (gh)` and ends `update: 7 change(s), 1 effect(s), 0 conflict(s)`. `changes.txt` is empty.
- **Apply.** Run `$D run "$id" -- update`. Exit 0; `changes.txt` creates `AGENTS.md`, `CLAUDE.md` and four files in `docs/agents/`, and changes `.hancrafted/manifest.json`. Second view: `$D run "$id" -- update --check` exits 0.

## Gotchas

- At the same version, a seed you edited is not a conflict, so `update` answers `already at <version>`. A real conflict journey needs an older manifest: replay a case from `packages/init/acceptance/cases/update/` with `$D seed`, and do its `setup:` by hand.
- `agent-docs` makes `update` run `gh label create`. The run's HOME has no `gh` login and no `GH_TOKEN` passes through, so the labels fail and `update --check` warns `the tracker labels are not created yet`. That warning is expected in a scratch run, not a bug.
- `update` with an effect (`npm`, `gh`) reaches the network.
- Exit codes: 0 in sync or applied, 1 drift under `--check` or a refusal, 2 usage or an unreadable repo, 3 environment failure.
