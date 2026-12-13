---
type: record
workflow: harness-deepening
date: 2026-12-13
fortify: skipped
skip-reason: 'Skip'
---

# harness-deepening

The Workflow that deepened `evals/harness` into three modules with typed contracts (Epic #216; Stories #217 to #220; Integration PR #223). It ran intent first with two review checkpoints (#217; #218 and #219) and a final review (3fd7679), each followed by a fix task. No monitor ran. `drive transcript --topic harness-deepening --tools` exited non-zero (no session linked in drive.log.jsonl), so the Operator's turns and tool failures are not here; this record uses decisions.md and the review reports. CI on PR #223 at the time of writing: static checks and unit tests pending.

## Intent

- **Turns:** 1 turn: the read-back of the refine intent, approved as drafted (2026-12-13).
- **Moved:** none: the pitch did not move.
- **Outcome:** confirmed 2026-12-13.
- **Drift:** found by reviews, all real and fixed: #217 review, F4 (a) to (c) undeclared edge changes and F1 reader seam short of the contract (fixed in cfbab80); #218/#219 review, F2 a behaviour gap from #217 (fixed in 6089ecb); final review, the success line held for source files only until F1 and F2 (fixed in 024bae7).

## review-subagent-cannot-write-topic-folder-from-worktree

- **Evidence:** Every reviewer of the Workflow (review-217, review-218-219, the final review) found a worktree guard blocking ~/Developer/skills/.scratch/harness-deepening/ and wrote to the session worktree's .scratch/; the Orchestrator copied each report over (decisions.md Corrections; review.md header)
- **Correction:** (Orchestrator, departure) Reviewers in this session could not write to `~/Developer/skills/.scratch/harness-deepening/` (worktree guard) and wrote to the session worktree's `.scratch/`; the Orchestrator copied each report over. Cause: the Orchestrator session runs in `.claude/worktrees/refine-eval-hardening-2a707b`.

## review-brief-verdict-suffix-rejected-by-quotes

- **Evidence:** review-217.md failed drive review quotes because of a note inside the location parens of a Contradictions entry; sent back to the reviewer and fixed on the second pass (decisions.md Corrections)
- **Correction:** (Orchestrator, departure) review-217.md failed `drive review quotes` (a note inside the location parens); sent back to the reviewer, fixed on the second pass.

## fix-lands-half-done-and-leftover-handed-on

- **Evidence:** The #217 fix kept a regression: readJson parsed spans eagerly, so --regrade threw on malformed traces; the Orchestrator rejected the trade-off and carried the fix into #218's brief, inside the reader. The final review of #218/#219 then found cli.ts still destructured spans before storeReport (review-218-219 F2, behaviour gap from #217), fixed in the wave 2 fix (6089ecb)
- **Correction:** (Orchestrator, departure) The #217 fix's eager-spans regression was carried into #218's brief instead of a separate fix round, because #218 owned the trace reading.

## last-story-review-folded-into-final-review

- **Evidence:** #220 review checkpoint folded into the final review (review.md, Reviewed: 3fd7679); the final review then found AC-6 partial (F1, six test files reading process.env) and a global-environment write in judge-provider.slow.test.ts (F2), fixed in 024bae7 (decisions.md)
- **Correction:** (Orchestrator, departure) #220's review checkpoint was folded into the final review, since #220 was the last Story.

## scan-test-skips-files-the-criterion-names

- **Evidence:** environment-reads.test.ts:26 dropped every .test. file while AC-6 says a file under evals/harness; six test files read process.env and no test failed (review.md F1). Same shape earlier: the AC-1 scan missed optional chaining and bracket access (review-217 F3) and the AC-4 scan missed concatenated file names (review-218-219 F3)
- **Correction:** (Orchestrator, departure) The final reviewer's F1 fix proposed widening AC-6's allowlist; the Orchestrator chose a fix inside the spec instead of raising a spec-change interrupt.

## slow-test-fails-under-parallel-subagent-load

- **Evidence:** First Integration push failed: run.slow.test.ts hook timeout (10 s) under the reviewer's parallel load; passed alone 8/8 in 35 s and on retry (decisions.md Implement)
- **Correction:** (Orchestrator, failed step) First Integration push failed: `run.slow.test.ts` hook timeout under parallel reviewer load; retried green. #218 and #219 slow lanes clashed on fixed OTLP port 4318 (open fortify ticket #195).

## parallel-live-runs-collide-on-fixed-port

- **Evidence:** #218 and #219 slow lanes, run in parallel in wave 2, clashed on fixed OTLP port 4318; #219's slow lane failed twice while #218 ran and passed once the port was free; the final review could not run test:slow for the same reason (decisions.md Implement; review.md AC-7). Ticket #195 stays open; its port fix was out of scope for this Epic

## subagent-writes-tests-with-code-red-not-shown

- **Evidence:** The #217 fix Subagent changed the code first; its tests cover each finding but no red run was shown (decisions.md, Review checkpoint #217). Logged, not reverted
- **Correction:** (Orchestrator, failed step) #217-fix Subagent wrote code before tests (no red run), against the tdd Skills line.
