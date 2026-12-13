---
type: record
workflow: grader-architecture
date: 2026-12-13
fortify: engaged
---

# grader-architecture

The Workflow that put every grader in `evals/` into one folder against one contract with a not-graded outcome (Epic #204; Stories #205 to #212; Integration PR #214). It ran intent first with one checkpoint review (range 3934de0..f89ce86), one final review (68cf897) and three fix tasks beyond the Stories. No monitor ran. CI on PR #214 at the time of writing: static checks and unit tests pending on the last push. The Operator's turns and tool failures are not here: `drive transcript` linked no session.

## Intent

- **Turns:** 1 turn: the read-back of the refine intent, approved as drafted (2026-12-13).
- **Moved:** none: the refine intent was approved as drafted, with case proof restored by Explore Q6.
- **Outcome:** confirmed 2026-12-13.
- **Drift:** none reported by any Subagent. The final review found no drift against the Intent; its out-of-scope creep (promptfoo provider and replay edits) was logged and accepted.
- **Bets:** the flake fix ("Fix the flake here", the to-review browser tests and setup-husky timeouts, issue #168), outside the Intent so the Integration branch could push: paid off, pushes passed after it (fix-flakes, merge 99bf095).

## parallel-live-runs-collide-on-fixed-port

- **Evidence:** Integration pushes 1 and 8 failed on run.slow.test.ts EADDRINUSE 127.0.0.1:4318 while Subagents' regrades (#206, #209) held the port; the pushes passed once those finished (decisions.md, Implement)
- **Correction:** (Orchestrator, mine) pushed the Integration branch while Subagents ran evals, so the pre-push slow lane lost port 4318 (fixed OTLP receiver at 127.0.0.1:4318); four further pushes failed on to-review/setup-husky load flakes until the Operator's bet fixed them. Cause: skill gives no guidance on port-sharing between pre-push and Subagent evals.

## slow-test-fails-under-parallel-subagent-load

- **Evidence:** Pushes 2 to 7 failed on setup-husky timeouts and to-review browser tests (page-skeleton, views afterAll browser.close; issue #168), each passing alone; the Operator's bet fixed them (fix-flakes, merge 99bf095: contrast waits for the colour scheme, named 60 s and 180 s timeouts) and push 9 passed (decisions.md)

## tickets-written-without-dispatch-lines

- **Correction:** (Orchestrator, mine) first ticket lines lacked Skills/Files/… though refine published the tickets; added before the Decision PR (drive dispatch check needs them).

## topic-folder-created-in-integration-worktree

- **Correction:** (Orchestrator, mine) put the topic folder in the Integration worktree; `drive status` reads it from the main checkout (`mainRootOf`), so status showed Mode/Intent missing until moved. Cause: skipped reading where status resolves .scratch.

## regrade-refused-without-live-flag

- **Correction:** (Orchestrator, mine) ran `npm run evals -- refine --regrade` without EVALS_LIVE=1; it refused (regrade still builds the provider). Later briefs carry the flag.

## adr-edit-dispatched-without-adr-author-and-top-tier

- **Correction:** Operator: "ask subagents to use /archgate:adr-author" (after the gate; added to #207, #212 Skills lines and brief rule 2).
- **Correction:** Operator: "and adr subagents should be opus" (#207, #212 and the ADR-editing fix tasks ran on opus instead of the implement tier).

## subagent-writes-tests-with-code-red-not-shown

- **Evidence:** #205's verdict tests were written with their code, red not shown first; accepted and logged (decisions.md, Implement)

## subagent-sessions-missing-from-workflow-log

- **Evidence:** drive transcript --topic grader-architecture --tools exited non-zero: no sessions linked, though 107 log lines and a dozen Subagents ran; cause not investigated, so the Operator's turns and tool failures are not in this record

## decision-conflicts-with-archgate-rule-found-at-review

- **Evidence:** Checkpoint review R1: AC-4/0003 d8 (grader-named describe, passes/fails nested blocks) against ARCH-003 suite-three-blocks once #212 widens scope; fixed by amending ARCH-003 §2.1 through adr-author (review-1.md)
- **Evidence:** Final review R2 and contradictions 1-2: *.live.test.ts self-skipped with runIf/skipIf to keep 0003 d8's EVALS_LIVE=1 opt-in, against ARCH-003 §1 no-skips and §4.3; fixed with a live lane by file name and npm run test:live, ARCH-003 §4.3 amended (review.md, fix-review-final merge ae08b16)

## new-code-breaks-rule-scoped-in-later-story

- **Evidence:** Checkpoint review R6: JSDoc added in replay.pure.ts and report.pure.ts, tests without AAA markers and describes outside the three blocks, all to be flagged when #212 added evals/ to GEN-006 and ARCH-003 (review-1.md); fixed in fix-review-1 (merge 23f2528)

## script-check-misses-case-its-contract-names

- **Evidence:** Final review R1: #212's NAMING_FILES eslint block replaced the no-restricted-syntax setting, so the README-promised ban on as Verdict was dead until a planted probe showed it; restored with a probe test (review.md, fix-review-final)
