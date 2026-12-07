---
type: decision-record
title: Spec picks the Template and publishes through the Tracker contract
status: accepted
---

# Spec picks the Template and publishes through the Tracker contract

Explore can widen the scope from a story to an epic, so the Template is chosen after it. `/to-spec` is not used: it has a fixed template and its own publish; refine harvests its relevant parts (synthesise without interview, use the glossary's words, respect decision records). Terms: [Refine glossary](../../../skills/refine/GLOSSARY.md).

## Decisions

1. **Explore is unbound by any Template**: depth and breadth within the intent.
2. **Spec picks the Template** from the Template map's signals; the Refiner confirms it (story or epic). Spec then grills until every Must-have is filled; `scripts/coverage.sh` lists what is still empty.
3. **Template vs Template map.** A Template gives basic guidance per section, with `<!-- Must-have … -->` markers. The Template map holds the project context per use case: signals, Template path, issue type, parent rule, extra Must-haves, domain guidance.
4. **Shipped Templates.** `SPEC.md`: Problem Statement, Solution Description, User Stories, Acceptance Criteria, NFRs (Technical Details, with Security and Performance as sub-bullets), Implementation Decisions, Test Definition, Out of Scope, Open Questions. `BUG.md`: rib's bug headings made generic, without the Jira DoD.
5. **Review before the gate.** A fresh-context subagent on the top model checks `spec.md` against the intent, the Must-haves, `references/review-rubric.md` (plus a project rubric through the Workflow file) and the Fact tags; the Refiner triages each finding (keep, fix, drop).
6. **Publish through the Tracker contract** (`docs/agents/issue-tracker.md`) and its approval gate; refine has no gate of its own for the write.

## Considered options

- **`/to-spec` as the final approval.** Rejected by the Maintainer: its built-in template and publish conflict with the Template map.
- **Template at the start of Explore.** Rejected: a widened scope would be grilled against the wrong Template.

## Consequences

- One irreversible step, one gate, in one place (v1 had the same rules twice).
- A project with stories and epics needs only Template map entries.
