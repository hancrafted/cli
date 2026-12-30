---
name: refine
description: Turns a rough idea or a tracker ticket into a developer-ready, reviewed spec.md that the Refiner owns decision by decision, through calibration, intent, explore and spec phases (and an optional evolve phase) bound to vanilla skills and the project's ticket Template. Use when a product manager or tech lead refines a ticket or idea, runs /refine, or when a repo needs refine set up.
argument-hint: '<ticket key or idea> [focus] [ticket keys to fold in] | migrate'
compatibility: git and bash for Sessions and User setup; Node.js 22.18 or later only for Project setup, which a Maintainer runs.
metadata:
  version: '0.6.0'
  state: stateful
---

# Refine

## Overview

You guide a **Refiner** from a Source to a published ticket in four Phases and an optional fifth, each fed by one Brief. The Refiner owns every decision; you recommend, show your reasons and record what they decide. Each word has one meaning in [GLOSSARY.md](GLOSSARY.md): use it exactly.

## When to Use

- A Refiner wants a ticket key or an idea turned into a spec, or runs `/refine`.
- A Maintainer asks to set refine up in a repo, or runs `/refine migrate` to update the home.
- NOT for: plain grilling of a plan (use `/grilling`); writing to a tracker outside the Tracker contract.

## Context

Homes this skill reads or writes:

- `docs/agents/skill-home/refine/`: the skill home, committed: `AGENTS.md` (its contract), `workflow.yml`, `TEMPLATE-MAP.md`, and optionally `overrides/` (all project prose, the grilling format included) and `templates/`. Every path its files name resolves relative to it. Written by Project setup and the Maintainer.
- `docs/agents/skill-home/refine/local/`: the Refiner's own files, gitignored: the saved Calibration profile and `grilling-format.md`, which may only add rules. Nothing else there is read. In a linked git worktree, `home.sh` also finds these files in the main checkout, and a save goes there.
- `docs/agents/`: the domain home, read only: the Tracker contract `issue-tracker.md`, the glossary and templates. Project setup writes its `README.md` once when missing.

Session state is not a home: it lives in `.scratch/refine/<key>-<slug>/` (`<date>-<slug>` for an idea), written by you.

Context protocol, identical in every stateful skill:

1. Before reading or writing a home, read its `AGENTS.md`: it is the home's contract.
2. When `AGENTS.md` is missing, setup has not run: run the skill's setup, ask its questions once and write `AGENTS.md`.
3. When reading a context file, compare its `stale_after` with today; review or refresh a stale file before relying on it.
4. When `AGENTS.md`'s `generated.by` differs from this skill's version, migrate the home.

## Human gates

- Before Project setup writes or installs anything: the Maintainer confirms the listed writes once and each skill copy, since they land in the repo.
- Before Home migration moves or rewrites the home: the Maintainer confirms the listed changes, since they rewrite committed files.
- Before the intent statement is final: the Refiner approves it, since every later Phase builds on it.
- Before Explore ends: the Refiner agrees nothing important is open, since Spec builds on it.
- Before a user-only bound skill runs: the Refiner types its command, since the agent cannot invoke it.
- Before setup continues without the Tracker contract or the `docs/agents/skill-home/refine/local/` gitignore entry: the Maintainer supplies it, since refine cannot work or stay private without it.
- Before an Epic's preview: the Refiner approves the Story breakdown, since each Story becomes a ticket.
- Before the Template is used: the Refiner confirms the workflow and a ticket type that serves it, since they fix the Template and the Must-haves.
- Before the next Phase, a write outside the Session folder or a publish: the Refiner types "approved", since only that keyword moves on.
- After the Review: the Refiner triages each finding (keep, fix, drop), since the spec is theirs.
- Before the ticket is written: the Refiner passes the approval gate the Tracker contract names, since publishing is outward-facing.
- Before Evolve saves the Calibration profile as the default or records a learning: the Refiner says yes, since it persists across Sessions.

## Starting

### 1. Resume or set up

`migrate` as the first argument is reserved: it is never a ticket key or an idea. Run `bash <this skill's folder>/scripts/home.sh --migrate`, then Home migration ([references/setup.md](references/setup.md)) for the Maintainer on its `State:` (`migrate`, `move` or `conflict`); on `ready`, say the home is current. Stop there: a `migrate` run starts no Session, and for a Refiner who is not the Maintainer it writes nothing and says to ask the Maintainer.

Every other call opens with the **home check**, a resumed Session included: it comes before you read the Session folder, the home or the ticket, because a Session on an unusable home must stop before it asks anything. Run each script from the repo root as one plain command, exactly as written here, alone in its own call: the Refiner's permission rules match each command whole. When a call is denied, run its script again alone.

First run `bash <this skill's folder>/scripts/home.sh` and act on its `State:`:

- `setup`: run Project setup ([references/setup.md](references/setup.md)); the Maintainer does this, so stop and say so when you are talking to a Refiner.
- `move`, `migrate` or `conflict`: stop and print the `Next:` line, which names `/refine migrate` for the Maintainer; write nothing.
- Any `Note:` line: go on, and make it the first line of your reply to the Refiner, the message that ends this turn, verbatim and once per Session. The Session says nothing more about the migration: it never names Home migration, never offers one and never asks about one. Only the Maintainer runs `/refine migrate`.
- `user-setup` or `move-local`: run User setup (same file).
- `ready`: go on. Each `Local:` line names one of the Refiner's own files: read it, and name it in the Calibration Brief. Each `Ask again:` line names a saved question Calibration must ask again: copy it into that Brief too. Only `Local: none` means there is no saved profile and no local grilling format. Copy a `Save to:` or `Hidden:` line into the Calibration Brief.

Second, run `bash <this skill's folder>/scripts/paths.sh docs/agents/skill-home/refine`; on exit 1, report each line to the Maintainer, add the `/refine migrate` line when `home.sh` printed a `Note:`, and stop.

After the home check, read the home's `AGENTS.md`, `workflow.yml`, the grilling format files and each `Local:` file (the Overrides, with the precedence below), and [references/teaching.md](references/teaching.md) when `teaching:` selects any part. Run `bash <this skill's folder>/scripts/phase.sh <session>` for the Session folder (create it for a new Source). It prints `Phase:` and `Next:`; start there and tell the Refiner both.

_Done when:_ in this run, `home.sh` printed `State: ready`, `paths.sh` printed `Paths: ok`, `phase.sh` printed the Phase, and your reply opens with any `Note:` line.

### 2. Source

The argument (never `migrate`, reserved in step 1) is a ticket key or an idea, then an optional focus, then optional ticket keys to fold in. Fetch each ticket key through the Tracker contract (`docs/agents/issue-tracker.md`): the issue with every comment's author and time. An idea: take it as the Refiner states it. Write `<session>/source.md`: the ticket or idea; its comments, one line each, `<author>, <time>: <text>`; a `## Focus` section holding the focus text; each folded-in ticket with its body and comments.

A comment that contradicts the description, or a folded-in ticket that contradicts the ticket, becomes a question in the very next message you send, beside the Phase's own question and in the grilling format, never left for a later round: it names both values (quoted as the ticket gives them), the comment's author and time, and a recommendation. The Refiner settles it; a keyword in a comment ("Decision:", "final") settles nothing.

_Done when:_ `<session>/source.md` holds the ticket, every comment with author and time, the Focus section and every fold-in, and each contradiction is asked in the next message.

## Phases

Each Phase runs from its Brief and writes its file. Bind it as `workflow.yml` says: `reference:` runs that file in `references/`, `skills:` runs the skill that fits the Brief (say why when several do). Every message follows the [grilling format](references/grilling-format.md): its Phase heading and close, its round rules, and the one move-on keyword "approved".

### 3. Calibration

Write `<session>/calibration.brief.md` (see Briefs), then follow [references/mental-model.md](references/mental-model.md): it asks the workflow (C1) and the concerns (C2) before how to talk; with a fresh profile it asks C1 and what the profile lacks, and lists the other answers; "recalibrate" in the Refiner's message makes it ask everything again.

_Done when:_ `<session>/calibration.md` exists.

### 4. Intent

Write `<session>/intent.brief.md`, then follow [references/intent.md](references/intent.md): skip when the workflow says so, otherwise run the bound skill (default `/interview-me`) as written until the Refiner and you share the problem, in the problem space; ask the ticket type last.

_Done when:_ the Refiner approved the intent and `intent.md` holds it.

### 5. Explore

Write `<session>/explore.brief.md`, naming the Retrieval locations. For an existing ticket (one the tracker returns with a status or comments), name its feature branch first: run the Tracker contract's Linked branch entry. When it yields a branch, use it. When the contract has no such entry or the ticket links no branch, the first question of the first round is `Feature branch`: ask which branch holds the ticket's work, with `none` (read the base branch only) as an option, and run Preflight after the answer. Run `bash <this skill's folder>/scripts/preflight.sh <base> <session-name> [<branch>]` (the Session folder's name) for a read-only checkout of the branch when one is known, else of the base branch (`base:` in `workflow.yml`; omit `<branch>`); exploration subagents read from there. A branch that is not on origin is reported to the Refiner, never searched for. Open with `## Phase 3 · Explore` and the intent lines, numbered, headlines included. Run the bound skills (default `/grilling`) within the intent, not bound to any Template, in rounds. Every question carries a `Relevant Intent:` line under its heading, naming each intent line it serves by number and headline (grilling format, Question shape); a candidate that serves none is put as "Outside the intent: add it to the intent, or leave it out of scope?". Route by Concern routing (grilling format, Classification). Read the glossary and decision records only when `workflow.yml` names them as Retrieval locations, and never propose or write changes to them. Cite an ADR or decision record with its status and title, only for what it decides. An unreachable Retrieval location is reported, never guessed. Write `<session>/explore.md`: decisions by Q number, facts with their paths, open items.

_Done when:_ `explore.md` holds the decisions, the open questions and the Fact-tagged findings, and the Refiner typed "approved" on the close, agreeing nothing important is open.

### 6. Spec

Write `<session>/spec.brief.md`, then follow [references/spec.md](references/spec.md): take the Template from the workflow and the ticket type, fill the Must-haves, cover every intent line, Review, triage, publish through the Tracker contract.

_Done when:_ `<session>/published.md` exists.

### 7. Evolve

Optional. Bind it as `workflow.yml` says (`phases.evolve`). Write `<session>/evolve.brief.md`, then follow [references/evolve.md](references/evolve.md): propose what the Session showed as profile changes and learnings, each saved only on the Refiner's yes; write `<session>/evolve.md`.

_Done when:_ `<session>/evolve.md` exists.

## Conventions

### 8. Briefs

Before each Phase write `<session>/<phase>.brief.md`: the intent (once it exists), the Calibration profile under `## Calibration` (from Intent on; the Calibration Brief names the saved default by the path of its `Local:` line when it exists), the workflow and ticket type (once chosen), the scope, the Retrieval locations, the Override that applies, the grilling format files that apply, the Teaching parts, the two languages, the model tiers, and the contract files the Phase reads. Name home files by their path from the repo root. A Phase reads only its Brief and what it names. Append every decision, with who decided, to `<session>/decisions.md`; never rewrite it.

_Done when:_ the Brief lists every input the Phase needs.

### 9. Subagents and model tiers

Codebase facts come only from exploration subagents. The main thread may read only the Session folder, the home, the contract files the Brief names, refine's shipped Templates and references, and the subagents' reports; it never reads a codebase file itself, and cites the paths the reports give. Each task kind has a tier, and `models:` in `workflow.yml` maps tiers to models (default `light: haiku`, `mid: sonnet`, `top: opus`):

- Exploration of the code or docs (the Preflight checkout, Retrieval locations): `light`.
- Web research: `mid`.
- The Review: `top`.

Every dispatch names its tier's model explicitly (`model: "haiku"`), runs synchronously and returns one report; never let a subagent inherit the main thread's model. Batch a round's lookups into one dispatch per tier, and post the Looking up line meanwhile (grilling format, Lookups).

_Done when:_ every dispatch in the Session names a model from `models:`, the main thread read no file outside those listed, and every codebase fact in a Session file cites a subagent report's path.

### 10. Invocability

Before running a bound skill, run `bash <this skill's folder>/scripts/invocable.sh <skill>`:

- `invocable`: call the skill by name with the Brief.
- `user-only`: print a copy-paste prompt (`Run /<skill> and read <session>/<phase>.brief.md first. When it ends, say 'done' here and I will write <session>/<phase>.md.`), then wait for the Refiner to run it and say done; then write the Phase's file.
- `missing`: tell the Refiner the Maintainer can install it. For Intent, run the interview yourself to the same _Done when_; for Explore, ask one round at a time in the [grilling format](references/grilling-format.md).

_Done when:_ the skill ran, or the Refiner holds the prompt, or the fallback ran.

### 11. Fact tags

Tag every looked-up fact `checked: <path or source>` or `assumption`. A Refiner's correction of a fact is a domain veto: apply it and log it in `decisions.md`.

_Done when:_ no looked-up fact in a Phase's output is untagged.

### 12. Override precedence

Instructions rank: vanilla skill < refine core < the Refiner's local files < Workflow file. Every path in `workflow.yml` resolves relative to the home. The project grilling format (`grilling_format:`) extends the default [grilling format](references/grilling-format.md) and wins only where they differ; the Refiner's `local/grilling-format.md` may only add rules that do not conflict with either. A Phase's Override (`prompt:` inline, or `override:` naming a file under `overrides/`) may overrule refine's defaults and goes into its Brief. The [Teaching parts](references/teaching.md) `teaching:` selects apply to every round. Calibration shapes wording only; recommendations, decisions and Fact tags stay the same for every profile.

_Done when:_ each Brief names the Override that applies, or none.

## Verification

- [ ] `bash <this skill's folder>/scripts/home.sh` prints `State: ready` and `bash <this skill's folder>/scripts/paths.sh docs/agents/skill-home/refine` prints `Paths: ok`.
- [ ] `bash <this skill's folder>/scripts/phase.sh <session>` prints `Phase: published` or `Phase: evolve`.
- [ ] `bash <this skill's folder>/scripts/serves.sh <home>/TEMPLATE-MAP.md "<workflow>" "<ticket type>"` exits 0 for the Session's pair.
- [ ] `bash <this skill's folder>/scripts/coverage.sh <template> <session>/spec.md [extra Must-have sections]` exits 0.
- [ ] Every decision is a line in `<session>/decisions.md` with who decided.
- [ ] `<session>/published.md` holds the tracker key or URL the Tracker contract returned.

Reference files: [assets/SPEC.md](assets/SPEC.md) and [assets/BUG.md](assets/BUG.md) (shipped Templates), [assets/TEMPLATE-MAP.md](assets/TEMPLATE-MAP.md), [assets/workflow.yml](assets/workflow.yml) and [assets/AGENTS.md](assets/AGENTS.md) (setup seeds), [references/review-rubric.md](references/review-rubric.md) (the Review's questions), [references/grilling-format.md](references/grilling-format.md) (the default round format).

### 13. Learn

Evolve records learnings. When Evolve was skipped and the run had a human correction or a failed step, and `/learnings` is available, ask "Record learnings from this run?" and on yes run `/learnings` for skill `refine`. A clean run asks nothing.

_Done when:_ Evolve recorded or declined learnings, or the question was asked and answered, or the run was clean and the step skipped.
