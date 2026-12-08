---
type: decision-record
title: Concerns route the questions
status: accepted
---

# Concerns route the questions

The Refiner approved this on 2026-12-08, in the refine Session for epic #150. It supersedes the role parts of `docs/decision-records/refine/0006-calibration-shapes-wording-role-routing-is-explicit.md` (the inferred role in item 1, and item 2). "Role" reads as a job title or an authorization role, and a tech lead's role list asked product questions the Refiner did not own. A Session's split is better named by what the Refiner owns in it: a **concern**, after ISO/IEC/IEEE 42010, an interest a stakeholder holds in a system. Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **C1 asks concerns.** "Which concerns do you own in this Session?" One or more of `product`, `engineering`, `verification`. Answers are shown as values ("Product + Engineering"), never as "both".
2. **Concern routing replaces Role routing.** `workflow.yml` key `concerns:` maps each concern to the topics the Refiner is asked; the agent decides and explains the rest. Several concerns route as the union of their topics.
   - `product`: problem, users, outcome, scope, acceptance criteria, out of scope.
   - `engineering`: contracts (data shapes, schemas, interfaces, APIs), seams, architecture, NFRs (security, performance). A question that changes dependency or import rules counts as engineering.
   - `verification`: breakdown into reviewable pieces, acceptance tests per criterion, test strategy (pyramid layers), proof per piece.
3. **Not asked by default.** Priority, time and deadline (planning, later); implementation detail, left to the implementing agent. The agent decides wording, section order and story IDs.
4. **A project's mapping wins.** A project keeps its own keys (rib keeps its roles); Home migration renames only refine's default `roles:` key to `concerns:`.
5. **Unchanged from 0006:** Calibration shapes wording, never decisions; every agent decision is listed with its reason and the Refiner can reclaim it.

## Considered options

- **Keep "role".** Rejected: collides with job roles and authorization.
- **"Purpose" or "focus".** Rejected: neither names an owned interest; "concern" is the architecture-description term.
- **Two concerns only.** Rejected: reviewability and proof (the trust pyramid of codebase, static analysis, verification, prose, human review) are owned apart from engineering.

## Consequences

- The Spec's Test Definition names a proof layer per acceptance criterion; a missing proof tool becomes a Story.
- rib's home keeps its role keys until its Maintainer changes them.
