# Print the counts as CSV

<!-- Template guidance for the agent. Fill each section from the intent, the Explore findings and the Refiner's answers.
A section marked "Must-have" is never published empty: `scripts/coverage.sh` lists the ones still empty.
Tag every looked-up fact `checked: <path or source>` or `assumption`. Write in the project's glossary words.
Remove these comments only when publishing. The Template map's domain guidance per section adds to them. -->

## Problem Statement

<!-- Must-have. The problem the ticket solves, from the user's perspective, in the problem space. Who has it, when, and what it costs them.
Not the reason this spec is being written, and no solution in it. Source: the approved intent statement. -->

Users who paste word counts into spreadsheets retype them by hand from the plain text output, and the retyped numbers carry mistakes into their reports.

## Solution Description

<!-- Must-have. What the solution does, from the user's perspective: the target state. Where it replaces something, describe the new behaviour, not the old.
Say what the user sees and does, not how it is built. Source: the intent and Explore. -->

`wc-lite --csv` prints the counts as CSV: a header row `file,lines,words,chars`, then one row per input in argument order, holding the same counts plain text prints for that input. The counter's command is `wc-lite` (`checked: docs/architecture.md`). Without `--csv` the counter prints what it printed before.

## User Stories

<!-- Must-have. Cover every aspect of the solution. IDs are stable: never renumber; a removed story keeps its ID, retired.
- **US-1**: As a <actor>, I want <capability>, so that <benefit>. -->

- **US-1**: As a spreadsheet user, I want `wc-lite --csv` to print a header row and one row per input, so that I can paste the counts without retyping them.
- **US-2**: As an existing user, I want `wc-lite` without `--csv` to print what it printed before, so that what I get without `--csv` stays the same.
- **US-3**: As a team lead, I want wc-lite to email a weekly summary of the counts, so that I can track how much the team writes.

## Acceptance Criteria

<!-- Must-have. Checkable statements, each naming the user story it verifies; Given/When/Then where it helps. IDs are stable like story IDs.
- **AC-1** (US-1): Given <context>, when <action>, then <observable outcome>. -->

- **AC-1** (US-1): Given files `a.txt` and `b.txt`, when I run `wc-lite --csv a.txt b.txt`, then stdout is the row `file,lines,words,chars` followed by one row per file, in argument order.
- **AC-2** (US-1): Given any input, when I run `wc-lite --csv` and `wc-lite` on it, then the lines, words and chars in its CSV row equal the three plain text counts.
- **AC-3** (US-2): Given any input, when I run `wc-lite` without `--csv`, then stdout is byte for byte what it was before this change.
- **AC-4** (US-3): Given a configured address, when a week has passed, then the address receives one email listing each file's counts.

## NFRs (Technical Details)

<!-- Must-have. Qualities the solution must meet, with numbers where there are any: availability, compatibility, data migration, accessibility, other.
Security and Performance are always answered; write "None identified." when nothing applies, never leave one blank. -->

- **Security:** <!-- Must-have. Who may see or change what; data sensitivity; secrets; audit. --> None identified: the option prints only counts of files the user names, to the user's own stdout. Decided by the Refiner (`checked: explore.md`).
- **Performance:** <!-- Must-have. Latency, volume, load, with numbers where known. --> None identified: a CSV row costs the same counting as a plain text line. Decided by the Refiner (`checked: explore.md`).

## Implementation Decisions

<!-- Optional for a small ticket; fill it when the Refiner or the code forced a decision.
- Modules to build or change, and their interfaces
- Data shapes, schema changes, API contracts
- Architectural decisions, and deviations from existing behaviour (old, new, why)
No file paths or code snippets: they go stale. Tag each fact checked or assumption. -->

- `formatCounts(counts)` renders the plain text line today (`checked: docs/architecture.md`); the CSV row gets its own formatter beside it, so the plain text path stays as it is.

## Test Definition

<!-- Must-have. What a good test is here: external behaviour, not implementation details.
- The seams, and which modules are tested at each
- Coverage: which seam covers which acceptance criterion and NFR
- Prior art: similar tests in the codebase
- When verification is owned: a proof layer per acceptance criterion (trust pyramid: codebase, static analysis, verification, prose, human review). A missing proof tool becomes a Story that uses `/create-verification-skill` or `/create-formal-verification-skill` (pstack). -->

- Seam: the CLI, called as a process with files and flags; it covers AC-1, AC-2 and AC-3.
- AC-2 runs each test input through `wc-lite --csv` and `wc-lite` and compares the counts.
- Prior art: none found in the Session; the CLI seam is new (`assumption`).

## Out of Scope

<!-- Must-have. What this spec deliberately does not cover, each with a pointer to where it is handled, if anywhere. "None identified." when nothing was ruled out. -->

- JSON and other output forms: intent line 6.
- Changes to the counting rules: intent line 6.

## Open Questions

<!-- Must-have. Numbered questions someone can answer, each marked blocking or non-blocking, and the behaviour it affects.
1. **Blocking**: <question>
"None identified." when there are none (no numbered items). -->

None identified.
