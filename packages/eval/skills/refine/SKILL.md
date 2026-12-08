---
name: refine
description: Turns a rough idea or a tracker ticket into a developer-ready, reviewed spec.md that the Refiner owns decision by decision, through calibration, intent, explore and spec phases bound to vanilla skills and the project's ticket Template. Use when a product manager or tech lead refines a ticket or idea, runs /refine, or when a repo needs refine set up.
compatibility: git and bash for Sessions and User setup; Node.js 22.18 or later only for Project setup, which a Maintainer runs.
metadata:
  version: '0.2.0'
  state: stateful
---

# Refine

## Overview

You guide a **Refiner** from a Source to a published ticket in four Phases, each fed by one Brief. The Refiner owns every decision; you recommend, show your reasons and record what they decide. Each word has one meaning in [GLOSSARY.md](GLOSSARY.md): use it exactly.

## When to Use

- A Refiner wants a ticket key or an idea turned into a spec, or runs `/refine`.
- A Maintainer asks to set refine up in a repo.
- NOT for: plain grilling of a plan (use `/grilling`); stories or epics breakdown; writing to a tracker outside the Tracker contract.

## Context

Homes this skill reads or writes:

- `docs/agents/skill-home/refine/`: the skill home, committed: `README.md` (its contract), `workflow.yml` and `TEMPLATE-MAP.md`, and optionally `grilling-format.md`, the project's round format. Written by Project setup and the Maintainer.
- `docs/agents/skill-home/refine/local/`: the Refiner's own files, gitignored: the saved Calibration profile and `grilling-format.md`, which may only add rules. Nothing else there is read.
- `docs/agents/`: the domain home, read only: the Tracker contract `issue-tracker.md`, the glossary and templates. Project setup writes its `README.md` once when missing.

Session state is not a home: it lives in `.scratch/refine/<key>-<slug>/` (`<date>-<slug>` for an idea), written by you.

Context protocol (SKL-003), identical in every stateful skill:

1. Before reading or writing a home, read its `AGENTS.md`: it is the home's contract.
2. When `AGENTS.md` is missing, setup has not run: run the skill's setup, ask its questions once and write `AGENTS.md`.
3. When reading a context file, compare its `stale_after` with today; review or refresh a stale file before relying on it.
4. When `AGENTS.md`'s `generated.by` differs from this skill's version, migrate the home.

## Human gates

- Before Project setup writes or installs anything: the Maintainer confirms the listed writes once and each skill copy, since they land in the repo.
- Before the intent statement is final: the Refiner approves it, since every later Phase builds on it.
- Before Explore ends: the Refiner agrees nothing important is open, since Spec builds on it.
- Before a user-only bound skill runs: the Refiner types its command, since the agent cannot invoke it.
- Before setup continues without the Tracker contract or the `docs/refine/local/` gitignore entry: the Maintainer supplies it, since refine cannot work or stay private without it.
- Before the Template is used: the Refiner confirms the Template map entry, since it fixes the Must-haves.
- After the Review: the Refiner triages each finding (keep, fix, drop), since the spec is theirs.
- Before the ticket is written: the Refiner passes the approval gate the Tracker contract names, since publishing is outward-facing.
- Before the Calibration profile is saved as the default: the Refiner says yes, since it persists across Sessions.

## Starting

### 1. Resume or set up

Run `bash scripts/phase.sh <session>` for the Session folder (create it for a new Source). It prints `Phase:` and `Next:`; start there and tell the Refiner both. Before that:

- `docs/refine/README.md` missing: run Project setup ([references/setup.md](references/setup.md)); the Maintainer does this, so stop and say so when you are talking to a Refiner.
- `generated.by` differs from `metadata.version` above: run Home migration (same file).
- `docs/refine/local/` missing: run User setup (same file).
- Read `docs/refine/workflow.yml`, `docs/refine/grilling-format.md` when it exists, and `docs/refine/local/` (the Overrides, with the precedence below).

_Done when:_ `phase.sh` printed the Phase and the homes are set up and current.

### 2. Source

A ticket key: fetch it through the Tracker contract (`docs/agents/issue-tracker.md`). An idea: take it as the Refiner states it. Write `<session>/source.md`.

_Done when:_ `<session>/source.md` exists.

## Phases

Each Phase runs from its Brief and writes its file. Bind it as `workflow.yml` says: `reference:` runs that file in `references/`, `skills:` runs the skill that fits the Brief (say why when several do).

### 3. Calibration

Write `<session>/calibration.brief.md` (see Briefs), then follow [references/mental-model.md](references/mental-model.md).

_Done when:_ `<session>/calibration.md` exists.

### 4. Intent

Write `<session>/intent.brief.md`, then run the bound skill (default `/interview-me`) until the Refiner and you share the problem, in the problem space. Ask one question per message, each in the [grilling format](references/grilling-format.md). Write `<session>/intent.md`: an intent statement of at most five sentences.

_Done when:_ the Refiner approved the statement and `intent.md` holds it.

### 5. Explore

Write `<session>/explore.brief.md`, naming the Retrieval locations. Run `bash scripts/preflight.sh <base> <session-name>` (the Session folder's name) for a read-only checkout of the base branch (`base:` in `workflow.yml`) and read from there. Run the bound skills (default `/grilling`, or `/grill-with-docs` when the project has a glossary or decision records) within the intent, not bound to any Template. Ask in rounds in the [grilling format](references/grilling-format.md). Route by Role routing: ask the topics listed under the Refiner's role; decide the others, list each with its reason, and let the Refiner reclaim any. An unreachable Retrieval location is reported, never guessed. Write `<session>/explore.md`.

_Done when:_ `explore.md` holds the decisions, the open questions and the Fact-tagged findings, and the Refiner agreed nothing important is open.

### 6. Spec

Write `<session>/spec.brief.md`, then follow [references/spec.md](references/spec.md): pick the Template, fill the Must-haves, Review, triage, publish through the Tracker contract.

_Done when:_ `<session>/published.md` exists and the Refiner answered the save-calibration question.

## Conventions

### 7. Briefs

Before each Phase write `<session>/<phase>.brief.md`: the intent (once it exists), the Calibration profile under `## Calibration` (from Intent on; the Calibration Brief names the saved default `docs/refine/local/calibration.md` when it exists), the scope, the Retrieval locations, the Override that applies, the grilling format that applies (the project's `docs/refine/grilling-format.md` when it exists, else [references/grilling-format.md](references/grilling-format.md)), and the contract files the Phase reads. A Phase reads only its Brief and what it names. Append every decision, with who decided, to `<session>/decisions.md`; never rewrite it.

_Done when:_ the Brief lists every input the Phase needs.

### 8. Invocability

Before running a bound skill, run `bash scripts/invocable.sh <skill>`:

- `invocable`: call the skill by name with the Brief.
- `user-only`: print a copy-paste prompt (`Run /<skill> and read <session>/<phase>.brief.md first. When it ends, say 'done' here and I will write <session>/<phase>.md.`), then wait for the Refiner to run it and say done; then write the Phase's file.
- `missing`: tell the Refiner the Maintainer can install it. For Intent, run the interview yourself to the same _Done when_; for Explore, ask one round at a time in the [grilling format](references/grilling-format.md).

_Done when:_ the skill ran, or the Refiner holds the prompt, or the fallback ran.

### 9. Fact tags

Tag every looked-up fact `checked: <path or source>` or `assumption`. A Refiner's correction of a fact is a domain veto: apply it and log it in `decisions.md`.

_Done when:_ no looked-up fact in a Phase's output is untagged.

### 10. Override precedence

Instructions rank: vanilla skill < refine core < the Refiner's local files < Workflow file. The project's `docs/refine/grilling-format.md` replaces the default [grilling format](references/grilling-format.md); the Refiner's `docs/refine/local/grilling-format.md` may only add rules that do not conflict with it. A Phase's Override (`prompt:` or `override:` in `workflow.yml`, such as [the Teaching reference](references/teaching.md)) may overrule refine's defaults and goes into its Brief. Calibration shapes wording only; recommendations, decisions and Fact tags stay the same for every profile.

_Done when:_ each Brief names the Override that applies, or none.

## Verification

- [ ] `bash scripts/phase.sh <session>` prints `Phase: published`.
- [ ] `bash scripts/coverage.sh <template> <session>/spec.md [extra Must-have sections]` exits 0.
- [ ] Every decision is a line in `<session>/decisions.md` with who decided.
- [ ] `<session>/published.md` holds the tracker key or URL the Tracker contract returned.

Reference files: [assets/SPEC.md](assets/SPEC.md) and [assets/BUG.md](assets/BUG.md) (shipped Templates), [assets/TEMPLATE-MAP.md](assets/TEMPLATE-MAP.md), [assets/workflow.yml](assets/workflow.yml) and [assets/README.md](assets/README.md) (setup seeds), [references/review-rubric.md](references/review-rubric.md) (the Review's questions), [references/grilling-format.md](references/grilling-format.md) (the default round format).

### 11. Learn

After a correction or a failed step, run /learnings when it is available; otherwise skip.
