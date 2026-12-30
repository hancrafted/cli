---
type: glossary
title: Refine
description: The words of `/refine`, such as Refiner, Session and Brief. Read it before you run or change the skill.
stale_after: 2027-02-07T00:00:00Z
---

# Refine

The words of `/refine`: a Refiner turns a Source into a ticket through four Phases and an optional fifth, owning every decision while the skill teaches by showing its reasons. This glossary ships with the skill, so the words mean the same in every repo that installs it.

## Roles

**Refiner**: the person who runs a Session: answers the questions, owns every decision, triages the review and approves the publish. Usually a product manager or tech lead.
_Avoid_: user, operator, PM

**Maintainer**: the person who runs Project setup in a repo and owns its Workflow file, Template map and Overrides.
_Avoid_: admin, owner

## Process

**Session**: one run of `/refine` for one Source, kept in its Session folder `.scratch/refine/<key>-<slug>/` (`<date>-<slug>` for an idea). Its Phase is read from the files the folder holds.
_Avoid_: run, conversation

**Source**: what a Session starts from: a ticket key, fetched through the Tracker contract with its comments (author and time) and any Fold-ins, or an idea as the Refiner stated it; the text after the key is the Focus. Written to `source.md`.
_Avoid_: input, origin ticket

**Focus**: the Refiner's text after the ticket key, written as `## Focus` in `source.md`: the change this Session refines, such as new critical information.
_Avoid_: context, scope note

**Fold-in**: a ticket named in the Focus whose content joins the Source, fetched like the Source with its comments.
_Avoid_: merge, linked ticket

**Re-entry**: a Session whose Source is a ticket that already exists, often one in development. Spec asks whether to update it or create a new ticket; an update keeps, replaces or moves each current section and publishes through the Tracker contract's update.
_Avoid_: rework, re-refinement

**Previous refinement**: the section at the end of an updated ticket that holds, verbatim, the parts the Refiner moved out of the live description during Re-entry.
_Avoid_: history, archive

**Phase**: one of the four steps and an optional fifth of a Session, in order: **Calibration**, **Intent**, **Explore**, **Spec**, then optionally **Evolve**. Each is a port: the Workflow file binds it to skills or a reference.
_Avoid_: stage, step

**Calibration**: the Phase that asks the Workflow and the Refiner's Concerns, then how to talk with them (AI familiarity, reading style, disagreement, trust, analogies), and writes the Calibration profile. Shapes wording, never decisions.
_Avoid_: onboarding, profiling, mental model (the reference's file name, not the Phase)

**Intent**: the Phase that settles why the ticket exists, in the problem space, asks the Ticket type and ends with an approved six-line intent, each line opening with a bolded short headline; skipped when the Workflow says so.
_Avoid_: goal, requirements

**Relevant Intent**: the line under an Explore or Spec question that names the intent lines it serves by number and headline: `Relevant Intent: 1 Self-contained messages · 4 Calibration shows a summary`.
_Avoid_: serves intent, intent number

**Explore**: the Phase that grills for depth and breadth within the intent, not bound to any Template. It reads the glossary and decision records only when the Workflow file names them, and never proposes changes to them.
_Avoid_: grilling (a skill Explore may run), discovery

**Spec**: the Phase that takes the Template from the Workflow and the Ticket type, grills until every Must-have is filled and every intent line is covered, runs the Review and publishes through the Tracker contract.
_Avoid_: close-out, publish phase

**Evolve**: the optional Phase after Spec that proposes what the Session showed (corrections, skip requests, changed answers) as profile updates and learnings, each persisted only on the Refiner's yes; one skip line when there is nothing to record.
_Avoid_: retro, lessons learned

**Workflow**: the kind of work a Session refines, such as Bug, Feature or Change Request, picked in Calibration from the Template map. It sets signals, whether Intent runs and extra Must-haves.
_Avoid_: ticket type, use case

**Ticket type**: the tracker issue type a Session publishes, such as Story or Epic, asked in Intent from the Template map among the types that serve the Workflow. It sets the Template, issue type and parent rule.
_Avoid_: workflow, use case

**Move-on keyword**: "approved", the one word that moves to the next Phase, a write outside the Session folder or a publish.
_Avoid_: ok, yes, continue

**Brief**: `<session>/<phase>.brief.md`, the one input a Phase reads: the intent, the Calibration profile, scope, Retrieval locations and the contract files that apply. A Phase depends only on its Brief.
_Avoid_: prompt, context pack, handoff

## Configuration

**Workflow file**: `workflow.yml` in the skill home, committed: per Phase its `skills:` or `reference:` and an optional Override, plus the Model tiers, recommendations, Teaching parts, the artifact language, the grilling format, Retrieval locations, Concern routing, the base branch and the review rubric Override. Every path in it resolves relative to the skill home.
_Avoid_: config, binding, settings

**Override**: prose a Phase's Brief carries from the Workflow file, an inline prompt or one file under the skill home's `overrides/`, that may overrule refine's defaults. Precedence: vanilla skill < refine core < the Refiner's local files < Workflow file.
_Avoid_: setting, knob, mode

**Grilling format**: the round layout every Phase question uses: a focus line, numbered questions with options and examples, a recommendation, a Decided without asking list and a reply hint. The default is `references/grilling-format.md`; a project extends it with the file `grilling_format:` names (such as `overrides/grilling-format.md`), which wins only where they differ, and a Refiner's `local/grilling-format.md` may only add rules that do not conflict.
_Avoid_: round template, question style

**Teaching reference**: `references/teaching.md`, named parts the Workflow file's `teaching:` selects: `tips` (a `💡 /btw` line), `correct-me` (the recommendation framed as a guess) and `principles` (a "Why I ask" line).
_Avoid_: teaching mode, tutorial

**Template**: a ticket body skeleton whose sections each carry basic guidance for the agent; a section marked `<!-- Must-have … -->` is never published empty. Refine ships `SPEC.md` and `BUG.md`.
_Avoid_: form, ticket type

**Must-have**: a Template section or a Template map field that the Spec Phase fills before the Review.
_Avoid_: required field, mandatory section

**Template map**: `TEMPLATE-MAP.md` in the skill home, with two sections: Workflows (signals, Intent, extra Must-haves) and Ticket types (Template path, tracker issue type, parent rule, `Serves:` and domain guidance).
_Avoid_: template config, mapping

**Model tier**: `light`, `mid` or `top`, the strength a subagent task needs: exploration `light`, web research `mid`, the Review `top`. The Workflow file's `models:` maps each tier to a model, named on every dispatch.
_Avoid_: model size, effort

**Retrieval location**: a place Explore may look, named in the Workflow file: a repo path or glob, or an MCP source with a "use for" line.
_Avoid_: source (a Source is what a Session starts from), knowledge base

**Concern**: an interest the Refiner owns in a Session, after ISO/IEC/IEEE 42010: `product`, `engineering` or `verification`, one or more, asked in Calibration's C2.
_Avoid_: role, purpose, focus

**Concern routing**: the Workflow file's `concerns:` map from each Concern to the topics the Refiner is asked; the agent decides and explains the rest. Several Concerns route as the union. The Refiner can reclaim any decided topic.
_Avoid_: role routing, profile, buckets

**Calibration profile**: `calibration.md`, the Calibration Phase's output, copied into every Brief; saved as the Refiner's default in the skill home's `local/` only when they accept in Evolve. With a fresh saved default, Calibration asks only the Workflow and any missing question, and lists the saved answers.
_Avoid_: persona, user profile

## Checks and gates

**Tracker contract**: the project's `docs/agents/issue-tracker.md`: how to fetch a Source and publish a ticket, including its approval gate. Refine reads its entries by heading: Read an issue (with comment author and time), Update an issue, and an optional Linked branch. Refine depends on it and never on a tracker.
_Avoid_: Jira adapter, tracker integration

**Fact tag**: the mark on every looked-up fact: `checked: <path or source>` or `assumption`. A Refiner's correction is a **domain veto**, logged in `decisions.md`.
_Avoid_: citation, confidence

**Coverage check**: `scripts/coverage.sh`, which lists every Must-have the draft `spec.md` leaves empty.
_Avoid_: validation, linter

**Review**: a fresh-context subagent on the `top` Model tier that checks `spec.md` against the intent, the Must-haves, the review rubric and the Fact tags before the approval gate; the Refiner triages each finding.
_Avoid_: QA, approval

**Project setup**: the Maintainer's one-time setup that writes the skill home `docs/agents/skill-home/refine/` and installs the bound skills; it may use Node.
_Avoid_: install, init

**Home migration**: the Maintainer's step after a refine upgrade that moves or updates the skill home on their yes, never changing a value they wrote; run only as `/refine migrate`, never from a Session; `scripts/home.sh` says when it is due.
_Avoid_: upgrade, update

**User setup**: a Refiner's first-Session setup that creates, or moves from the old home, the gitignored `local/` in the skill home, in a linked git worktree that of the main checkout; bash only.
_Avoid_: onboarding

**Preflight**: `scripts/preflight.sh`, which fetches and checks out a read-only worktree for Explore to read, of the base branch or the Source's feature branch, so the Refiner never runs git.
_Avoid_: git sync, setup
