---
type: glossary
title: Refine
stale_after: 2027-02-07T00:00:00Z
---

# Refine

The words of `/refine`: a Refiner turns a Source into a ticket through four Phases, owning every decision while the skill teaches by showing its reasons. This glossary ships with the skill, so the words mean the same in every repo that installs it.

## Roles

**Refiner**: the person who runs a Session: answers the questions, owns every decision, triages the review and approves the publish. Usually a product manager or tech lead.
_Avoid_: user, operator, PM

**Maintainer**: the person who runs Project setup in a repo and owns its Workflow file, Template map and Overrides.
_Avoid_: admin, owner

## Process

**Session**: one run of `/refine` for one Source, kept in its Session folder `.scratch/refine/<key>-<slug>/` (`<date>-<slug>` for an idea). Its Phase is read from the files the folder holds.
_Avoid_: run, conversation, workflow

**Source**: what a Session starts from: a ticket key, fetched through the Tracker contract, or an idea as the Refiner stated it. Written to `source.md`.
_Avoid_: input, origin ticket

**Phase**: one of the four steps of a Session, in order: **Calibration**, **Intent**, **Explore**, **Spec**. Each is a port: the Workflow file binds it to skills or a reference.
_Avoid_: stage, step

**Calibration**: the Phase that asks how to talk with the Refiner (AI familiarity, disagreement, trust, reading habit, wording) and writes the Calibration profile. Shapes wording, never decisions.
_Avoid_: onboarding, profiling, mental model (the reference's file name, not the Phase)

**Intent**: the Phase that settles why the ticket exists, in the problem space, and ends with an approved intent statement.
_Avoid_: goal, requirements

**Explore**: the Phase that grills for depth and breadth within the intent, not bound to any Template.
_Avoid_: grilling (a skill Explore may run), discovery

**Spec**: the Phase that picks the Template through the Template map, grills until every Must-have is filled, runs the Review and publishes through the Tracker contract.
_Avoid_: close-out, publish phase

**Brief**: `<session>/<phase>.brief.md`, the one input a Phase reads: the intent, the Calibration profile, scope, Retrieval locations and the contract files that apply. A Phase depends only on its Brief.
_Avoid_: prompt, context pack, handoff

## Configuration

**Workflow file**: `docs/refine/workflow.yml`, committed: per Phase its `skills:` or `reference:` and an optional Override, plus Retrieval locations, Role routing, the base branch and the review rubric Override.
_Avoid_: config, binding, settings

**Override**: prose a Phase's Brief carries from the Workflow file, a prompt or one reference file, that may overrule refine's defaults. Precedence: vanilla skill < refine core < the Refiner's local files < Workflow file.
_Avoid_: setting, knob, mode

**Grilling format**: the round layout every Phase question uses: a focus line, numbered questions with options and examples, a recommendation, a Decided without asking list and a reply hint. The default is `references/grilling-format.md`; a project replaces it with `docs/refine/grilling-format.md`, and a Refiner's `docs/refine/local/grilling-format.md` may only add rules that do not conflict with it.
_Avoid_: round template, question style

**Teaching reference**: `references/teaching.md`, an Override shipped with refine: the recommendation framed as a guess ("Correct me"), with a last line naming the principle behind each question.
_Avoid_: teaching mode, tutorial

**Template**: a ticket body skeleton whose sections each carry basic guidance for the agent; a section marked `<!-- Must-have … -->` is never published empty. Refine ships `SPEC.md` and `BUG.md`.
_Avoid_: form, ticket type

**Must-have**: a Template section or a Template map field that the Spec Phase fills before the Review.
_Avoid_: required field, mandatory section

**Template map**: `docs/refine/TEMPLATE-MAP.md`, the project's context per use case: signals for choosing it, Template path, tracker issue type, parent rule, extra Must-haves and domain guidance per section.
_Avoid_: template config, mapping

**Retrieval location**: a place Explore may look, named in the Workflow file: a repo path or glob, or an MCP source with a "use for" line.
_Avoid_: source (a Source is what a Session starts from), knowledge base

**Role routing**: the Workflow file's map from a Refiner's role to the topics they are asked and the topics the agent decides and explains. The Refiner can reclaim any decided topic.
_Avoid_: profile, buckets

**Calibration profile**: `calibration.md`, the Calibration Phase's output, copied into every Brief; saved as the Refiner's default in `docs/refine/local/` only when they accept.
_Avoid_: persona, user profile

## Checks and gates

**Tracker contract**: the project's `docs/agents/issue-tracker.md`: how to fetch a Source and publish a ticket, including its approval gate. Refine depends on it and never on a tracker.
_Avoid_: Jira adapter, tracker integration

**Fact tag**: the mark on every looked-up fact: `checked: <path or source>` or `assumption`. A Refiner's correction is a **domain veto**, logged in `decisions.md`.
_Avoid_: citation, confidence

**Coverage check**: `scripts/coverage.sh`, which lists every Must-have the draft `spec.md` leaves empty.
_Avoid_: validation, linter

**Review**: a fresh-context subagent on the top model that checks `spec.md` against the intent, the Must-haves, the review rubric and the Fact tags before the approval gate; the Refiner triages each finding.
_Avoid_: QA, approval

**Project setup**: the Maintainer's one-time setup that writes `docs/refine/` and installs the bound skills; it may use Node.
_Avoid_: install, init

**User setup**: a Refiner's first-Session setup that creates the gitignored `docs/refine/local/`; bash only.
_Avoid_: onboarding

**Preflight**: `scripts/preflight.sh`, which fetches and checks out a read-only worktree of the base branch for Explore to read, so the Refiner never runs git.
_Avoid_: git sync, setup
