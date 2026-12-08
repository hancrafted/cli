---
name: claude-project-context
description: Syncs the git-ignored folders of repo documents that the user uploads to a Claude Desktop project, and proposes documents to add to the project's upload list. Use when the user asks to sync or refresh the Claude Desktop project context, asks what to upload there, runs /claude-project-context, or runs it with --setup.
compatibility: git, and Node.js 22.18 or later for the sync CLI in scripts/ (it runs TypeScript directly). The consuming repo provides the `yaml` npm package; the scripts import it at runtime.
metadata:
  version: '2.0.0'
  state: stateful
---

# Claude project context

## Overview

Voice sessions in Claude Desktop know only the documents uploaded to the Desktop project. This skill keeps a folder of those documents in step with the repo: the project's committed list decides what goes in, and each run proposes documents worth adding.

## When to Use

- The user asks to sync or refresh the Claude Desktop project context, or what to upload there.
- `/claude-project-context`, or `/claude-project-context --setup`.
- NOT for: uploading to Claude Desktop (the user does that by hand); proposing removals from the list.

## Context

Homes this skill reads or writes:

- `docs/agents/skill-home/claude-project-context/`: the skill home, written only by this skill: the committed `config.yml`, the setup answers, and the version record in its `AGENTS.md`. The `AGENTS.md` is the contract (contents, format, naming, freshness). `config.yml` is a settings file and carries no `stale_after`, as drive's `project.yml` does not.

Context protocol (SKL-003), identical in every stateful skill:

1. Before reading or writing a home, read its `AGENTS.md`: it is the home's contract.
2. When `AGENTS.md` is missing, setup has not run: run the skill's setup, ask its questions once and write `AGENTS.md`.
3. When reading a context file, compare its `stale_after` with today; review or refresh a stale file before relying on it.
4. When `AGENTS.md`'s `generated.by` differs from this skill's version, migrate the home.

## Human gates

- Before writing the config: the user confirms or deselects the starter list.
- Before adding proposals to the config: the user confirms which ones.
- Before `--apply`: the dry run shows what a rewrite changes, and the user agrees.

## Files

- `docs/agents/skill-home/claude-project-context/AGENTS.md`: committed, the home's contract, written by setup. `generated.by` records the skill version.
- `docs/agents/skill-home/claude-project-context/config.yml`: committed, YAML, two keys. `files` lists the paths and globs to upload. `candidates` lists the globs a proposal may come from.
- `docs/agents/skill-home/claude-project-context/main/` and `docs/agents/skill-home/claude-project-context/<branch-slug>/` (`feat/x` becomes `feat-x/`): git-ignored upload folders. They live in the main checkout whichever worktree runs the script. Each holds a `.synced` stamp. `main/` comes from `main`'s last commit and the branch folder from the branch's last commit, so uncommitted edits, config edits included, count after a commit.
- Upload names: a file under `skills/<name>/` uploads as `<name>-<basename>` (`drive-SKILL.md`); any other file keeps its basename. Two files with one upload name fail the run.

Run the CLI as `node scripts/sync.ts` from this skill's folder, in the repo being synced.

## Setup

Run this when the user passes `--setup`, or when a plain run prints `no committed docs/agents/skill-home/claude-project-context/config.yml`. When a plain run prints `! docs/agents/skill-home/claude-project-context/AGENTS.md was written by ...; run --migrate`, or `the home is at the old path docs/claude-project-context/`, run `node scripts/sync.ts --migrate` and commit the result: that is the home migration. It moves an old `docs/claude-project-context/` home, its `config.yml` and upload folders included, to the new path with `git mv`, renames its `README.md` to `AGENTS.md`, swaps the `.gitignore` line and rewrites `AGENTS.md`; it keeps the config as the Maintainer wrote it and is safe to rerun. It stops, naming both, when the new home already exists: merge by hand, then rerun.

### 1. Propose the starter list

Run `node scripts/sync.ts --setup`. It writes nothing and prints a starter list: the files at HEAD that match the default `candidates`, plus every Markdown file of each skill under `skills/` that a session or commit touched in the last 7 days. Show the list to the user and recommend which entries a voice session plans with; a one-off handoff or research note stays out.

_Done when:_ the user has confirmed or trimmed the list.

### 2. Write the config

Run `node scripts/sync.ts --setup --write <file>...` with the confirmed paths. It writes `config.yml` with the default `candidates`, the home `AGENTS.md` and the `.gitignore` line `docs/agents/skill-home/claude-project-context/*/`. Commit all three with `/commit`, then continue with Sync.

_Done when:_ `git status` shows the three files committed.

## Sync

### 3. Dry run

Run `node scripts/sync.ts`. It writes nothing. For each folder it prints the upload files that are `changed`, `added` or `removed`, then the files it proposes adding. Proposals are files that match `candidates` and that Claude Code sessions edited or commits touched since the folder's last sync (7 days back without a stamp). On a branch, `main/` counts session edits from every worktree and the branch folder counts only this worktree's. A skill under `skills/` is proposed, with every Markdown file in its folder, only when a session or commit touched a file in it. Skills in `.agents/skills` and `.claude/skills` are never proposed; reading or running a skill proposes nothing.

_Done when:_ you hold the report for every folder, and any `! orphaned` line is noted for the user to delete by hand.

### 4. Recommend

Show the report folder by folder. Weigh each proposal: a doc a voice session plans with (an agent guide, a feature doc, a skill the user runs) is worth listing; a one-off note is not. Say which you recommend and why.

_Done when:_ the user has confirmed which proposals to add, or none.

### 5. Record the accepted proposals

Add each accepted path to `files` in `config.yml` and commit with `/commit`. On a branch, the additions reach `main/` once the branch merges.

_Done when:_ `git status` shows `config.yml` committed.

### 6. Apply and hand over

Run `node scripts/sync.ts --apply`. It rewrites each folder from its ref's last commit and stamps the sync time. Finish by naming each `upload folder:` path it prints, so the user can open it in Finder, delete the Desktop project's files and upload the folder whole.

_Done when:_ every folder printed `✔ N files written` and you named the folder to upload.

## Verification

- [ ] `node scripts/sync.ts` run again prints `up to date` for each folder, with no `changed`, `added` or `removed` line.
- [ ] `git status` shows no uncommitted `docs/agents/skill-home/claude-project-context/config.yml`, `AGENTS.md` or `.gitignore`.
- [ ] Every non-zero exit (`matches no file`, `both upload as`) was fixed in `config.yml` and rerun.

### 7. Learn

When the run had a human correction or a failed step and `/learnings` is available, ask "Record learnings from this run?" and on yes run `/learnings` for skill `claude-project-context`. A clean run asks nothing.

_Done when:_ the question was asked and answered, or the run was clean and the step skipped.
