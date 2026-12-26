---
name: hancrafted-setup
description: Sets up or updates a repository with the hancrafted binary and settles what the binary refuses or leaves to judgment, such as which integrations to declare, whether to keep or force each conflict, harness.config.json keys to add by hand, and the hand fixes a run leaves. Use when running hancrafted init, update or update --adopt in a repo, when one of them exits 1 or 2, or when harness.config.json needs a new key such as ciBinary.
metadata:
  version: '0.1.0'
---

# Hancrafted setup

## Overview

The binary decides every part it can and refuses the rest with a line and a diff. You preview, decide each refused line by the tables in `references/`, run once with the answers, and finish with `hancrafted update --check` exiting 0 on a committed tree.

## When to Use

- A repo gets the harness: an empty folder, a repo with a toolchain of its own, or one whose `harness.config.json` was written by hand.
- A repo hancrafted set up meets a newer binary, or `update --check` exits 1.
- `harness.config.json` needs a key the binary does not write: `ciBinary`, `extraVerifySteps`, `zoneGlobs`, `integrations`.
- NOT for: removing ESLint, Prettier or a 0.1.x harness, or bringing ADRs into the HADR shape (the `harness-update` skill); changing the hancrafted binary itself; a paid eval run.

## Human gates

- Replacing a file, script, workflow or hook the project wrote, when its content has no supported home: the operator decides; keep it until then.
- Moving a project file aside or forcing the shipped one when the diff drops any line the project wrote: the operator decides, or a note the operator wrote settles it, even when the shipped file looks like it covers it.
- Dropping an edit inside an installed skill folder (`--force=.agents/skills/<name>`): the edit is lost.
- `agent-docs` on a repo with a GitHub remote, or a printed `gh label create`: labels are a public write.
- `"type": "commonjs"` with JavaScript files in the repo: converting the project is the operator's call.
- An `adrExemptions` glob: an accepted shortcut needs the operator's yes.
- The slot profile (`hancrafted slot init`): it applies to every repository of the operator, so the operator names it.
- `eval-manual` secrets, a push, or anything that spends paid model runs.

## Route

### 1. Pick the route

From the repo root:

- `.hancrafted/manifest.json` exists: the update route, steps 5 to 7.
- `harness.config.json` exists without a manifest: the adopt route, steps 8 and 9.
- Neither: the init route, steps 2 to 4.

Every write run needs a clean tree: commit or stash first. To rehearse on a repo you may not change, work in a scratch clone and apply the clone fixes in [references/hand-fixes.md](references/hand-fixes.md#rehearsing-in-a-scratch-clone).

_Done when:_ the route is named and `git status --porcelain` prints nothing.

## Init route

### 2. Choose the integrations

Read [references/integrations.md](references/integrations.md). Start from every id and strike each whose "Leave it out when" holds in this repo.

_Done when:_ you hold an `--integrations=<ids>` list and one reason per id left out.

### 3. Preview until nothing stands

Run `hancrafted init --check --integrations=<ids>`. Decide every `conflict` block, `note:` line and refusal with [references/conflicts.md](references/conflicts.md#on-init). A kept path goes into one `--keep=<path>,<path>` list; a file whose every line the shipped one holds is moved aside with `git mv` and committed, and one whose diff drops a project line waits for the operator. Rerun the check with the list after each change.

_Done when:_ `hancrafted init --check --integrations=<ids> [--keep=<paths>]` exits 0 and every kept path has a reason.

### 4. Run init and its skipped commands

Run `hancrafted init --yes --integrations=<ids> [--keep=<paths>]` with the flags of the last check. With a keep, run each `skipped:` line the repo wants ([references/hand-fixes.md](references/hand-fixes.md)). Read `package.json` dev dependencies and `skills-lock.json` against `hancrafted init render <dir>`, then settle `harness.config.json` (step 10). Commit everything init wrote, `.hancrafted/manifest.json` included, with the keeps and left-out ids in the body.

_Done when:_ init exited 0, every skipped line ran or has a reason, and the tree is committed.

## Update route

### 5. Read the check

Run `hancrafted update --check`. Exit 0 means in sync; an `offer`, `kept` or `note: hooks are not installed in <folder>` line may still print. Exit 1: sort every line into create, replace or delete (the binary does these), offer, conflict and warning. Exit 2: `harness.config.json` is missing or one of its choices is unreadable; fix it with [references/config-fields.md](references/config-fields.md) and check again.

_Done when:_ every conflict and offer path is listed with its line.

### 6. Decide each conflict and offer

Decide each by [references/conflicts.md](references/conflicts.md#how-to-decide-a-conflict): take the shipped text, move the change to its supported home and then take it, or keep it. Put every path to take in one `--force=<path>,<path>` list and every path to keep in one `--keep=<path>,<path>` list; no path in both, and no bare `--force` beside a list.

_Done when:_ each conflict and offer path is in one list or moved to its home, each with a one-line reason.

### 7. Apply and commit

On a clean tree run `hancrafted update --force=<list> --keep=<list>`. Exit 1 means a conflict still stands: return to step 6. Exit 3 means npm, the skills installer, git or the disk failed and the tree was put back: fix the cause and rerun. Act on every line the run printed with [references/hand-fixes.md](references/hand-fixes.md). Commit everything update wrote, the manifest included, with each force and keep and its reason in the body.

_Done when:_ update exited 0, its printed lines are acted on, and the tree is committed.

## Adopt route

### 8. Read the bare adopt report

On a clean tree you can discard, run `hancrafted update --adopt` with no other flag. Judge each id of `inferred integrations:` with [references/integrations.md](references/integrations.md), write the whole list you keep into `integrations` in `harness.config.json`, commit, and run the bare adopt again. Collect every `; answer with --` note ([references/conflicts.md](references/conflicts.md#on-adopt)).

_Done when:_ `harness.config.json` declares `integrations` and the count of notes you collected equals the report's `A to answer`.

### 9. Answer and record

Decide each note: `--keep=<path>` for the project's own work, `--force=<path>` where the shipped text covers it. Pin a dev dependency that ships with no version before the run. Run `hancrafted update --adopt --keep=<list> --force=<list>`, or `hancrafted update --adopt --force` with `0 to answer`. Read `git diff package.json package-lock.json`, then commit; every later update is a plain one.

_Done when:_ the adopt write run exited 0, `.hancrafted/manifest.json` is committed, and `hancrafted update --check` exits 0.

## Config fields

### 10. Settle harness.config.json

After any route, and whenever the binary is newer than `hancraftedVersion`, compare `harness.config.json` with the one `hancrafted init render <dir>` writes, and set each missing or repo-specific key by [references/config-fields.md](references/config-fields.md). Run `hancrafted update` after a change to `integrations`, `ciBinary` or `zoneGlobs`, and commit both.

With `slots` on, run `hancrafted slot`. When it says the settings file is not found, ask the operator who uses the machine: `shared` keeps a quarter of the cores free for a human, `agents` uses all but one. Set the answer with `hancrafted slot init --profile=<name>`. Leave an existing file as it is unless the operator asks for a change.

_Done when:_ every key the render holds is present or absent with a reason, and `hancrafted update --check` exits 0.

## Red Flags

- A write run before its `--check`, or before the bare `--adopt` report.
- Two `--force=` flags, or a bare `--force` used to clear an `edited` conflict whose diff you did not read.
- A hand edit to `.fallowrc.json` or another tool file to make a conflict go away.
- `npx skills experimental_install` run by hand under a version 1 `skills-lock.json`.
- `--no-verify` or `HUSKY=0` on the real repo.
- A key cited from no row of `references/`: stop and read the row.

## Verification

- [ ] `hancrafted update --check` exits 0 on a clean tree.
- [ ] A second `hancrafted update` changes nothing: `git status --porcelain` prints nothing after it.
- [ ] `hancrafted verify push`, or the repo's own gate, exits 0.
- [ ] With `markdown-harness`: `hancrafted markdown check --each skills` exits 0, or exits the same on the commit before the setup.
- [ ] Every kept path, forced path and left-out integration has its reason in a commit body.

### 11. Learn

When a line matched no row of `references/`, report it with its exact text, the command and the exit code, so the next version of this skill covers it. Run /learnings when it is available; otherwise skip.

_Done when:_ every unmatched line is reported, or none occurred.
