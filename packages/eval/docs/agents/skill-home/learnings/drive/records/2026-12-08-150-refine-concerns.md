---
type: record
workflow: 150-refine-concerns
date: 2026-12-08
fortify: skipped
skip-reason: 'Skip (recommended): clean run; the four new failure modes stay proposed until a later run repeats them.'
---

# 150-refine-concerns

The Workflow that reworked the `refine` skill (spec #150, Decision PR #157, Integration PR #158, tickets #151-#156): `/grilling` as the default Explore skill, headlined intent references, a saved profile that shrinks Calibration, concerns instead of roles, an optional Evolve Phase; refine 0.4.0. It ran intent first. Two reviews (checkpoint after #153, final); no Operator corrections during the run, five of the Orchestrator's own.

## Intent

- **Turns:** 1 turn: one read-back; the pitch came approved from the refine Session.
- **Moved:** little: the pitch is unchanged apart from adding Appetite and the Tradeoff order.
- **Outcome:** confirmed 2026-12-08.
- **Drift:** the final review (9d9c08a) found the Success line partly unmet: a fresh profile still asked C4-C8, and a pre-0.4.0 profile numbered Concerns C1 (R2, R4); real, fixed in the final fix task (a4a29b3). Subagent reports #151-#156: none.

## brief-names-report-file-worktree-done-does-not-read

- **Evidence:** #151 and #152 wrote both report names before the brief was corrected after #152 (decisions.md Corrections)
- **Correction:** (Orchestrator, mine) The shared brief named the report file `<task>.report.md`; `worktree done` reads `<issue>-<task>.report.md` (the Task branch suffix). #151 and #152 wrote both names; brief corrected after #152. Cause: I wrote the brief from the dispatch template without checking what `worktree done` reads.

## review-brief-verdict-suffix-rejected-by-quotes

- **Evidence:** The checkpoint review (review-t3.md) had suffixes after the Contradictions bullets; the final review brief forbade them and passed first time
- **Correction:** (Orchestrator, mine) The checkpoint review brief allowed verdict suffixes after the Contradictions bullets; `drive review quotes` rejected them as malformed. I stripped the suffixes; the final review brief forbade trailing commentary and passed first time.

## domain-term-added-without-grill-or-research

- **Evidence:** The Decision PR (#157) carried decision record 0011 and the term Relevant Intent beyond the two records approved in chat; disclosed in the PR body, approved at the gate merge (decisions.md Decisions and Corrections)
- **Correction:** (Orchestrator, mine) The Decision PR carried a third decision record (0011) and the term Relevant Intent beyond the two records the Operator approved in chat; disclosed in the PR body, approved at the gate merge.

## slow-test-fails-under-parallel-subagent-load

- **Evidence:** to-review page-skeleton contrast (1.06:1 on 'Fit', dark) and views.slow.test.ts failed on three pushes; each passed alone (decisions.md Decisions and Corrections)
- **Correction:** (Orchestrator, mine) Pre-push slow tests in to-review (page-skeleton contrast, views) failed three times while Subagents ran installs and verification in parallel; each passed alone or on an idle machine. Pushes were retried after Subagents finished. Cause: pre-push slow lane under parallel CPU load.

## fix-lands-half-done-and-leftover-handed-on

- **Evidence:** F5 (headline punctuation): intent.md:19 contradicted its own example at fd33d85; handed to #156 (decisions.md Review checkpoint after #153)
- **Correction:** (Orchestrator, mine) The F5 fix (headline punctuation) landed half-done; its leftover was handed to #156 rather than re-dispatched as its own fix.

## skill-reference-contradicts-itself

- **Evidence:** Final review of 9d9c08a: spec.md:11 read the workflow from C2 (R1), mental-model step 3 asked C4-C8 against its own fresh-profile rule (R2), home TEMPLATE-MAP.md:9 said C2 (R3); all fixed on a4a29b3 (review.md, decisions.md Final review). Caught by the review's Contradictions quotes, as that check intends
- **Regressed:** The fix is a review-time check (drive review quotes); it caught these contradictions in review, but did not stop the ticket text that introduced them, so a renumbering (C1/C2 swap) left stale numbers in three places
