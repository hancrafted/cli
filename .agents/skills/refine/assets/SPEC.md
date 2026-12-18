# <Title: the outcome, in plain words>

<!-- Template guidance for the agent. Fill each section from the intent, the Explore findings and the Refiner's answers.
A section marked "Must-have" is never published empty: `scripts/coverage.sh` lists the ones still empty.
Tag every looked-up fact `checked: <path or source>` or `assumption`. Write in the project's glossary words.
Remove these comments only when publishing. The Template map's domain guidance per section adds to them. -->

## Problem Statement

<!-- Must-have. The problem the ticket solves, from the user's perspective, in the problem space. Who has it, when, and what it costs them.
Not the reason this spec is being written, and no solution in it. Source: the approved intent statement. -->

## Solution Description

<!-- Must-have. What the solution does, from the user's perspective: the target state. Where it replaces something, describe the new behaviour, not the old.
Say what the user sees and does, not how it is built. Source: the intent and Explore. -->

## User Stories

<!-- Must-have. Cover every aspect of the solution. IDs are stable: never renumber; a removed story keeps its ID, retired.
- **US-1**: As a <actor>, I want <capability>, so that <benefit>. -->

## Acceptance Criteria

<!-- Must-have. Checkable statements, each naming the user story it verifies; Given/When/Then where it helps. IDs are stable like story IDs.
- **AC-1** (US-1): Given <context>, when <action>, then <observable outcome>. -->

## NFRs (Technical Details)

<!-- Must-have. Qualities the solution must meet, with numbers where there are any: availability, compatibility, data migration, accessibility, other.
Leave an item blank in the draft when the Session has no answer. Ask about it before Review. Use "None identified." only when the Session establishes that no requirement applies. -->

- **Security:** <!-- Must-have. Who may see or change what; data sensitivity; secrets; audit. -->
- **Performance:** <!-- Must-have. Latency, volume, load, with numbers where known. -->

## Implementation Decisions

<!-- Optional for a small ticket; fill it when the Refiner or the code forced a decision.
- Modules to build or change, and their interfaces
- Data shapes, schema changes, API contracts
- Architectural decisions, and deviations from existing behaviour (old, new, why)
No file paths or code snippets: they go stale. Tag each fact checked or assumption. -->

## Test Definition

<!-- Must-have. What a good test is here: external behaviour, not implementation details.
- The seams, and which modules are tested at each
- Coverage: which seam covers which acceptance criterion and NFR
- Prior art: similar tests in the codebase
- When verification is owned: a proof layer per acceptance criterion (trust pyramid: codebase, static analysis, verification, prose, human review). A missing proof tool becomes a Story that uses `/create-verification-skill` or `/create-formal-verification-skill` (pstack). -->

## Out of Scope

<!-- Must-have. What this spec deliberately does not cover, each with a pointer to where it is handled, if anywhere. "None identified." when nothing was ruled out. -->

## Open Questions

<!-- Must-have. Numbered questions someone can answer, each marked blocking or non-blocking, and the behaviour it affects.
1. **Blocking**: <question>
"None identified." when there are none (no numbered items). -->

## Previous refinement

<!-- Optional, the last section. Only an update fills it: the verbatim text of each section the Refiner moved out of the ticket's description, each under its own `###` section title. Remove the section when nothing moved. A project's Template may render it collapsed. -->
